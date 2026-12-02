import type { Difficulty, FileRef, Question, QuestionCategory, RepoFacts, RepoSnapshot } from '../types';
import { DRILL_MAX_QUESTIONS, DRILL_SEED_SALT } from '../config';
import { PACKAGE_MANAGER_FILES } from '../analyzers/framework';
import { isTestOrFixturePath } from '../github/selectKeyFiles';
import { DEP_PURPOSES } from './depPurposes';
import { CATEGORY_ORDER, GENERIC_POOLS } from './pools';
import { createRng, hashString, shuffle } from './rng';

export interface GenerateOptions {
  /** Defaults to hashString(`${DRILL_SEED_SALT}:${owner}/${repo}@${sha}`). */
  seed?: number;
  /** Defaults to DRILL_MAX_QUESTIONS. */
  max?: number;
}

/**
 * Deterministically generate multiple-choice questions from facts. NO LLM, NO network.
 *
 * Generators (each yields 0..n candidates; ids `${category}:${key}`):
 *  - entry-point (easy): "Which file is the entry point of this app?" correct = highest-confidence entry point path.
 *        distractors: other repo source paths from snapshot.files (prefer same extension), then GENERIC_POOLS.
 *  - framework (easy): "Which framework is this project built on?" correct = framework.primary.name.
 *  - build-tool (medium): "Which build tool bundles this project?" correct = framework.buildTool.name.
 *  - package-manager (easy): "Which package manager does this repo use?" correct = packageManagers[0].
 *  - dependency-purpose (medium, up to 3): "Which dependency is used for <DEP_PURPOSES[name]>?" for runtime deps in DEP_PURPOSES.
 *  - env-vars (medium, up to 2): "Which environment variable does <file> read?" correct = var name; distractors = other repo vars
 *        NOT read in that file, then GENERIC_POOLS. Alternative form when only 1 var: "Which variable must be set to run the app?"
 *  - external-api (hard, up to 2): "Which file calls <host>?" correct = first ref path; distractors = other source files.
 *        Or (if only 1 file) "Which external service does <file> call?" correct = host.
 *  - secrets-source (hard): only if a looksSecret env var exists: "Where does the app get <NAME>?" correct =
 *        'From environment variables'; distractors = the other GENERIC_POOLS['secrets-source'] entries (first 3 after
 *        shuffling with rng). explanation names the file that reads it.
 *  - run-command (easy): "How do you start this project locally?" correct = runCommands[0].command (prefer dev, then start).
 *  - license (easy): "What license is this project under?" correct = licenseInfo.spdxId ?? 'No license'.
 *
 * Candidate SELECTION is deterministic and seed-independent (sort inputs by path/name before picking "up to n"),
 * so question ids never depend on the seed; the rng only picks/shuffles distractors and option order.
 * Assembly: rng = createRng(seed). Every question MUST have 4 distinct options (case-insensitive); drop a candidate if
 * it cannot reach 4. Shuffle options with rng; record correctIndex. Order: interleave categories by CATEGORY_ORDER,
 * at most `max` questions, max 3 per category. explanation cites evidence: "Found in <path> (line N)."
 * Same input + seed => identical output (deep-equal).
 */
export function generateQuestions(facts: RepoFacts, snapshot: RepoSnapshot, opts: GenerateOptions = {}): Question[] {
  const seed = opts.seed ?? hashString(`${DRILL_SEED_SALT}:${snapshot.repo.owner}/${snapshot.repo.repo}@${snapshot.sha}`);
  const max = Math.max(0, opts.max ?? DRILL_MAX_QUESTIONS);
  const rng = createRng(seed);

  let candidates: Candidate[] = [];
  const safe = (fn: () => Candidate[]): void => {
    try {
      candidates = candidates.concat(fn());
    } catch {
      /* a failing generator must not break the drill */
    }
  };
  const env: Env = buildEnv(snapshot);
  safe(() => entryPointCandidates(facts, env));
  safe(() => frameworkCandidates(facts));
  safe(() => buildToolCandidates(facts));
  safe(() => packageManagerCandidates(facts, env));
  safe(() => dependencyCandidates(facts));
  safe(() => envVarCandidates(facts));
  safe(() => externalApiCandidates(facts, env));
  safe(() => secretsSourceCandidates(facts));
  safe(() => runCommandCandidates(facts, env));
  safe(() => licenseCandidates(facts, env));

  // Assemble every candidate (rng consumed in a fixed order), dropping those that cannot reach 4 options.
  const perCategory = new Map<QuestionCategory, Question[]>();
  for (const c of candidates) {
    const q = assemble(c, rng);
    if (!q) continue;
    const list = perCategory.get(c.category) ?? [];
    if (list.length < MAX_PER_CATEGORY) list.push(q);
    perCategory.set(c.category, list);
  }
  // Interleave by CATEGORY_ORDER.
  const out: Question[] = [];
  for (let round = 0; round < MAX_PER_CATEGORY && out.length < max; round++) {
    for (const cat of CATEGORY_ORDER) {
      const q = perCategory.get(cat)?.[round];
      if (q && out.length < max) out.push(q);
    }
  }
  return out;
}

const MAX_PER_CATEGORY = 3;

/* ---------------------------- internals ---------------------------- */

interface Candidate {
  category: QuestionCategory;
  key: string;
  difficulty: Difficulty;
  prompt: string;
  correct: string;
  /** Distractor lists in priority order. Each list is shuffled with the rng; earlier lists are used first. */
  pools: string[][];
  /** Extra exclusion (lowercased) on top of the correct answer. */
  exclude?: string[];
  explanation: string;
  evidence: FileRef[];
}

function assemble(c: Candidate, rng: () => number): Question | null {
  const taken = new Set<string>([c.correct.trim().toLowerCase(), ...(c.exclude ?? []).map((x) => x.trim().toLowerCase())]);
  const picked: string[] = [];
  for (const pool of c.pools) {
    for (const d of shuffle(pool, rng)) {
      const k = d.trim().toLowerCase();
      if (!k || taken.has(k)) continue;
      taken.add(k);
      picked.push(d);
      if (picked.length === 3) break;
    }
    if (picked.length === 3) break;
  }
  if (picked.length < 3 || !c.correct.trim()) return null;
  if (c.prompt.toLowerCase().includes(c.correct.trim().toLowerCase())) return null; // never leak the answer in the question
  const options = shuffle([c.correct, ...picked], rng) as [string, string, string, string];
  const correctIndex = options.indexOf(c.correct) as 0 | 1 | 2 | 3;
  return {
    id: `${c.category}:${c.key}`,
    category: c.category,
    difficulty: c.difficulty,
    prompt: c.prompt,
    options,
    correctIndex,
    explanation: c.explanation,
    evidence: c.evidence,
  };
}

interface Env {
  /** Source files (path-sorted), tree-wide, non-test, outside excluded dirs. */
  treeSources: string[];
  /** Source files that were actually read (so we know what they contain). */
  scannedSources: string[];
  treePaths: Set<string>;
  /** Text of the files that were read. */
  files: Readonly<Record<string, string>>;
  /** True when we have seen a non-truncated, non-empty file tree (needed to claim that something is absent). */
  treeTrusted: boolean;
}

const SOURCE_RE = /\.(js|jsx|mjs|cjs|ts|tsx|vue|svelte|py)$/i;

function buildEnv(snapshot: RepoSnapshot): Env {
  const treePaths = new Set<string>();
  for (const e of snapshot.tree) if (e.type === 'blob') treePaths.add(e.path);
  for (const p of Object.keys(snapshot.files)) treePaths.add(p);
  const ok = (p: string): boolean =>
    SOURCE_RE.test(p) && !isTestOrFixturePath(p) && !p.split('/').slice(0, -1).some((s) => /^(node_modules|dist|build|vendor|venv|\.venv|__pycache__)$/.test(s));
  return {
    treeSources: [...treePaths].filter(ok).sort(),
    scannedSources: Object.keys(snapshot.files).filter(ok).sort(),
    treePaths,
    files: snapshot.files,
    treeTrusted: treePaths.size > 0 && !snapshot.truncated.tree,
  };
}

const ext = (p: string): string => (/\.([a-z0-9]+)$/i.exec(p)?.[1] ?? '').toLowerCase();
const base = (p: string): string => p.split('/').pop() ?? p;
const fileLine = (r: FileRef | undefined): string => (r ? `${r.path}${r.line ? ` (line ${r.line})` : ''}` : 'the repository');

/* -- entry point -- */
const ENTRY_LIKE_RE = /^(main|index|server|manage|__main__|cli|run|start)\.\w+$|^app\.(py|js|mjs|cjs)$/;

function entryPointCandidates(facts: RepoFacts, env: Env): Candidate[] {
  const entry = facts.entryPoints.find((e) => e.confidence !== 'low');
  if (!entry) return [];
  const known = new Set(facts.entryPoints.map((e) => e.path));
  const others = env.treeSources.filter((p) => !known.has(p) && !ENTRY_LIKE_RE.test(base(p)));
  const sameExt = others.filter((p) => ext(p) === ext(entry.path));
  const rest = others.filter((p) => ext(p) !== ext(entry.path));
  const generic = GENERIC_POOLS['entry-point'].filter((p) => !env.treePaths.has(p) && !known.has(p));
  return [
    {
      category: 'entry-point',
      key: entry.path,
      difficulty: 'easy',
      prompt: 'Which file is the entry point of this app?',
      correct: entry.path,
      pools: [sameExt, rest, generic],
      exclude: [...known],
      explanation: `${entry.path} is where the app starts: ${entry.reason}. Found in ${entry.path}.`,
      evidence: [{ path: entry.path }],
    },
  ];
}

/* -- framework / build tool -- */
const PY_FRAMEWORKS = new Set(['Flask', 'FastAPI', 'Django', 'Streamlit', 'Gradio']);

function frameworkCandidates(facts: RepoFacts): Candidate[] {
  const p = facts.framework.primary;
  if (!p) return [];
  const detected = facts.framework.all.map((f) => f.name);
  const isPy = PY_FRAMEWORKS.has(p.name);
  const pool = GENERIC_POOLS['framework'];
  const same = pool.filter((n) => PY_FRAMEWORKS.has(n) === isPy);
  const other = pool.filter((n) => PY_FRAMEWORKS.has(n) !== isPy);
  const ev = p.evidence[0];
  return [
    {
      category: 'framework',
      key: p.name,
      difficulty: 'easy',
      prompt: 'Which framework is this project built on?',
      correct: p.name,
      pools: [same, other],
      exclude: detected,
      explanation: `${p.name} is detected from ${fileLine(ev)}. Found in ${ev?.path ?? 'the manifest'}.`,
      evidence: p.evidence.slice(0, 2),
    },
  ];
}

function buildToolCandidates(facts: RepoFacts): Candidate[] {
  const b = facts.framework.buildTool;
  if (!b) return [];
  const deps = facts.dependencies.map((d) => d.name.toLowerCase());
  const pool = GENERIC_POOLS['build-tool'].filter((n) => !deps.includes(n.toLowerCase().replace('turborepo', 'turbo')));
  const ev = b.evidence[0];
  return [
    {
      category: 'build-tool',
      key: b.name,
      difficulty: 'medium',
      prompt: 'Which build tool bundles this project?',
      correct: b.name,
      pools: [pool],
      exclude: facts.framework.all.map((f) => f.name),
      explanation: `${b.name} is the build tool: it appears in ${fileLine(ev)}. Found in ${ev?.path ?? 'the manifest'}.`,
      evidence: b.evidence.slice(0, 2),
    },
  ];
}

/* -- package manager -- */
const JS_MANAGERS = new Set(['npm', 'yarn', 'pnpm', 'bun']);

function packageManagerCandidates(facts: RepoFacts, env: Env): Candidate[] {
  const pm = facts.packageManagers[0];
  if (!pm) return [];
  // Two lockfiles from different managers (package-lock.json + yarn.lock): the repo itself is ambiguous, so do not ask.
  const provenManagers = PACKAGE_MANAGER_FILES.filter((x) => [...env.treePaths].some((p) => x.file.test(p))).map((x) => x.pm);
  if (new Set(provenManagers.filter((m) => JS_MANAGERS.has(m))).size > 1) return [];
  const spec = PACKAGE_MANAGER_FILES.find((x) => x.pm === pm);
  const proof = spec ? [...env.treePaths].sort().find((p) => spec.file.test(p)) : undefined;
  if (!proof) return []; // only ask when a lockfile or manifest proves it (an inferred npm is not proof)
  return [
    {
      category: 'package-manager',
      key: pm,
      difficulty: 'easy',
      prompt: 'Which package manager does this repo use?',
      correct: pm,
      pools: [GENERIC_POOLS['package-manager'].slice()],
      exclude: facts.packageManagers,
      explanation: `${proof} belongs to ${pm}. Found in ${proof}.`,
      evidence: [{ path: proof }],
    },
  ];
}

/* -- dependency purpose -- */
const CONFUSABLE_DEPS = new Set(['react-dom', 'prisma', '@prisma/client']);
const WEAK_TOKENS = new Set(['js', 'react', 'dom', 'node', 'core', 'sdk', 'types', 'api', 'ui', 'the', 'lib', 'client']);

function tokens(name: string): string[] {
  return name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !WEAK_TOKENS.has(t));
}

function dependencyCandidates(facts: RepoFacts): Candidate[] {
  const runtime = facts.dependencies.filter((d) => !d.dev);
  const names = [...new Set(runtime.map((d) => d.name))].sort();
  // skip dependencies whose purpose phrase already contains their own name ("calling OpenAI models" -> openai): it would give the answer away
  const leaks = (n: string): boolean => {
    const purpose = (DEP_PURPOSES[n] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const core = (n.split('/').pop() ?? n).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/js$/, '');
    return core.length > 1 && purpose.includes(core);
  };
  // a purpose shared by two repo deps (axios + ky) has two right answers: never ask it
  const sharedPurpose = (n: string): boolean => names.some((o) => o !== n && DEP_PURPOSES[o] !== undefined && DEP_PURPOSES[o] === DEP_PURPOSES[n]);
  const candidates = names.filter((n) => DEP_PURPOSES[n] && !CONFUSABLE_DEPS.has(n) && !leaks(n) && !sharedPurpose(n)).slice(0, MAX_PER_CATEGORY);
  return candidates.map((name): Candidate => {
    const purpose = DEP_PURPOSES[name] as string;
    const dep = runtime.find((d) => d.name === name) as (typeof runtime)[number];
    const okDistractor = (d: string): boolean => {
      if (d === name || CONFUSABLE_DEPS.has(d)) return false;
      const dp = DEP_PURPOSES[d];
      if (dp !== undefined) return dp !== purpose;
      const mine = tokens(name);
      return !tokens(d).some((t) => mine.includes(t) || purpose.toLowerCase().includes(t));
    };
    // Only deps with a KNOWN, different purpose may be repo distractors: an unknown dep could do the same job
    // (e.g. ky or got next to axios), which would make the question ambiguous.
    const repoPool = names.filter((d) => DEP_PURPOSES[d] !== undefined && okDistractor(d));
    const genericPool = GENERIC_POOLS['dependency-purpose'].filter(okDistractor);
    return {
      category: 'dependency-purpose',
      key: name,
      difficulty: 'medium',
      prompt: `Which dependency is used for ${purpose}?`,
      correct: name,
      pools: [repoPool, genericPool],
      explanation: `${name} is a runtime dependency declared in ${dep.manifestPath}; it is used for ${purpose}. Found in ${dep.manifestPath}.`,
      evidence: [{ path: dep.manifestPath }],
    };
  });
}

/* -- env vars -- */
function envVarCandidates(facts: RepoFacts): Candidate[] {
  const out: Candidate[] = [];
  const vars = facts.envVars.slice().sort((a, b) => (a.name < b.name ? -1 : 1));
  // One question per file: asking twice about the same file would be repetitive and tiny repos should get fewer, honest questions.
  const seenFiles = new Set<string>();
  const distinct = vars.filter((v) => {
    const p = v.refs[0]?.path;
    if (!p || seenFiles.has(p)) return false;
    seenFiles.add(p);
    return true;
  });
  for (const v of distinct) {
    if (out.length >= 2) break;
    const ref = v.refs[0];
    if (!ref) continue;
    const readHere = new Set(vars.filter((x) => x.refs.some((r) => r.path === ref.path)).map((x) => x.name.toLowerCase()));
    const others = vars.map((x) => x.name).filter((n) => !readHere.has(n.toLowerCase()));
    const generic = GENERIC_POOLS['env-vars'].filter((n) => !readHere.has(n.toLowerCase()));
    const doc = v.documentedIn.length > 0 ? ` It is documented in ${v.documentedIn[0]}.` : '';
    out.push({
      category: 'env-vars',
      key: v.name,
      difficulty: 'medium',
      prompt: `Which environment variable does ${ref.path} read?`,
      correct: v.name,
      pools: [others, generic],
      exclude: [...readHere],
      explanation: `${v.name} is read in ${fileLine(ref)}.${doc}`,
      evidence: [{ path: ref.path, line: ref.line }],
    });
  }
  return out;
}

/* -- external api -- */
function externalApiCandidates(facts: RepoFacts, env: Env): Candidate[] {
  const out: Candidate[] = [];
  const seenHosts = new Set<string>();
  const calls = facts.externalApiCalls.filter((f) => f.host !== null && f.refs.length > 0);
  const hosts = [...new Set(calls.map((f) => f.host as string))].sort();
  for (const host of hosts) {
    if (out.length >= 2) break;
    if (seenHosts.has(host)) continue;
    seenHosts.add(host);
    const group = calls.filter((f) => f.host === host);
    const first = group[0] as (typeof group)[number];
    const ref = first.refs[0] as FileRef;
    const callers = new Set(group.flatMap((g) => g.refs.map((r) => r.path)));
    const viaSdk = first.via === 'sdk' && first.sdk;
    const needles = [host.toLowerCase(), ...(first.sdk ? [first.sdk.toLowerCase()] : [])];
    // distractors must be scanned files that provably do not mention the host/SDK, and are not config files
    const nonCallers = env.scannedSources.filter(
      (p) => !callers.has(p) && !/\.config\.[a-z]+$/i.test(p) && !needles.some((n) => (env.files[p] ?? '').toLowerCase().includes(n)),
    );
    if (nonCallers.length >= 3) {
      out.push({
        category: 'external-api',
        key: host,
        difficulty: 'hard',
        prompt: viaSdk ? `Which file uses the "${first.sdk}" SDK?` : `Which file calls ${host}?`,
        correct: ref.path,
        pools: [nonCallers.filter((p) => ext(p) === ext(ref.path)), nonCallers],
        exclude: [...callers],
        explanation: `${fileLine(ref)} ${viaSdk ? `imports the ${first.sdk} SDK (${host})` : `calls ${host}`}. Found in ${ref.path}.`,
        evidence: [{ path: ref.path, line: ref.line }],
      });
      continue;
    }
    // Few source files: ask which service the file calls instead.
    const hostsHere = new Set(calls.filter((f) => f.refs.some((r) => r.path === ref.path)).map((f) => (f.host as string).toLowerCase()));
    const otherHosts = hosts.filter((h) => !hostsHere.has(h.toLowerCase()));
    const generic = GENERIC_POOLS['external-api'].filter((h) => !hostsHere.has(h.toLowerCase()) && h !== 'No external API');
    out.push({
      category: 'external-api',
      key: host,
      difficulty: 'hard',
      prompt: `Which external service does ${ref.path} call?`,
      correct: host,
      pools: [otherHosts, generic],
      exclude: [...hostsHere],
      explanation: `${fileLine(ref)} ${viaSdk ? `imports the ${first.sdk} SDK, which talks to` : 'calls'} ${host}. Found in ${ref.path}.`,
      evidence: [{ path: ref.path, line: ref.line }],
    });
  }
  return out;
}

/* -- secrets source -- */
function secretsSourceCandidates(facts: RepoFacts): Candidate[] {
  const v = facts.envVars
    .filter((x) => x.looksSecret && x.refs.length > 0 && !x.refs.some((r) => /st\.secrets/.test(r.snippet ?? '')))
    .sort((a, b) => (a.name < b.name ? -1 : 1))[0];
  if (!v) return [];
  const ref = v.refs[0] as FileRef;
  const correct = 'From environment variables';
  return [
    {
      category: 'secrets-source',
      key: v.name,
      difficulty: 'hard',
      prompt: `Where does the app get ${v.name}?`,
      correct,
      pools: [GENERIC_POOLS['secrets-source'].filter((x) => x !== correct)],
      explanation: `${v.name} is read from the environment in ${fileLine(ref)}, so the value itself does not need to be committed.${
        /^(VITE_|NEXT_PUBLIC_|REACT_APP_|PUBLIC_|EXPO_PUBLIC_|NUXT_PUBLIC_)/.test(v.name)
          ? ' Note: variables with this prefix are built into the browser bundle, so anyone can read the value in the deployed app; never put a private key in one.'
          : ''
      } Found in ${ref.path}.`,
      evidence: [{ path: ref.path, line: ref.line }],
    },
  ];
}

/* -- run command -- */
const JS_PM_RE = /^(npm|yarn|pnpm|bun)\b/;
const NON_START_RE = /\b(install|ci|add|build|test|lint|format|migrate)\b/i;

function normaliseCmd(c: string): string {
  return c.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(npm|yarn|pnpm|bun) run /, '$1 ');
}

function runCommandCandidates(facts: RepoFacts, env: Env): Candidate[] {
  const cmds = facts.runCommands;
  const readmeDevStart = cmds.find((c) => c.source === 'readme' && /^(npm|yarn|pnpm|bun) (run )?(dev|start)\b/.test(c.command.trim()));
  const pick =
    readmeDevStart ??
    cmds.find((c) => c.source === 'package-script' && c.scriptName === 'dev') ??
    cmds.find((c) => c.source === 'package-script' && c.scriptName === 'start') ??
    cmds.find((c) => c.source !== 'package-script' && !NON_START_RE.test(c.command) && /\b(dev|start|serve)\b|streamlit run|flask run|uvicorn|gunicorn|python3? \S+|node \S+|docker(-| )compose up|make \w+/i.test(c.command));
  if (!pick) return [];
  const known = new Set(cmds.map((c) => normaliseCmd(c.command)));
  const has = (re: RegExp): boolean => [...env.treePaths].some((p) => re.test(p));
  const hasPackageJson = has(/(^|\/)package\.json$/);
  const deps = new Set(facts.dependencies.map((d) => d.name));
  const generic = GENERIC_POOLS['run-command'].filter((g) => {
    if (known.has(normaliseCmd(g))) return false;
    if (JS_PM_RE.test(g)) return !hasPackageJson && !JS_PM_RE.test(pick.command);
    const py = /^python3? (\S+)$/.exec(g);
    if (py) return !env.treePaths.has(py[1] as string);
    if (/^streamlit run/.test(g)) return !deps.has('streamlit') && !env.treePaths.has('app.py');
    if (g === 'flask run') return !deps.has('flask');
    if (/^docker/.test(g)) return !has(/(^|\/)(Dockerfile|docker-compose\.ya?ml|compose\.ya?ml)$/i);
    if (g === 'make run') return !has(/(^|\/)Makefile$/);
    return true;
  });
  const file: Record<string, string | null | undefined> = {
    'package-script': 'package.json',
    readme: facts.readmePath,
    makefile: 'Makefile',
    procfile: 'Procfile',
    dockerfile: 'Dockerfile',
    'pyproject-script': 'pyproject.toml',
  };
  const path = file[pick.source] ?? undefined;
  return [
    {
      category: 'run-command',
      key: pick.command,
      difficulty: 'easy',
      prompt: 'How do you start this project locally?',
      correct: pick.command,
      pools: [generic],
      exclude: [...known],
      explanation: `${path ?? 'The project'} lists "${pick.command}" to run it.${path ? ` Found in ${path}.` : ''}`,
      evidence: path ? [{ path }] : [],
    },
  ];
}

/* -- license -- */
const licenseFamily = (id: string): string => id.toLowerCase().replace(/-(only|or-later)$/, '');

function licenseCandidates(facts: RepoFacts, env: Env): Candidate[] {
  const info = facts.licenseInfo;
  let correct: string;
  if (info.spdxId) correct = info.spdxId;
  else if (!info.path && env.treeTrusted) correct = 'No license';
  else return []; // a license file we could not recognise: do not claim anything
  const pool = GENERIC_POOLS['license'].filter((l) => licenseFamily(l) !== licenseFamily(correct));
  const path = info.path ?? undefined;
  return [
    {
      category: 'license',
      key: correct,
      difficulty: 'easy',
      prompt: 'What license is this project under?',
      correct,
      pools: [pool],
      explanation: info.spdxId
        ? `${info.name ?? info.spdxId} was detected${path ? ` in ${path}` : ` from ${info.source}`}.${path ? ` Found in ${path}.` : ''}`
        : 'No license file was found at the repository root, so others have no license to reuse the code.',
      evidence: path ? [{ path }] : [],
    },
  ];
}

/**
 * Extension point (OUT OF MVP — do not implement). A future optional LLM provider could add free-form
 * "explain why" questions. It must be opt-in, run with a user-supplied key in memory only, and return Question[]
 * that satisfies the same invariants. Keep this interface; do not wire it into the UI in MVP.
 */
export interface QuestionProvider {
  id: string;
  label: string;
  generate(facts: RepoFacts, snapshot: RepoSnapshot, opts: GenerateOptions): Promise<Question[]>;
}
