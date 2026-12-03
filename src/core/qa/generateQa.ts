import type { Dependency, EnvVarFact, ExternalApiFact, FileRef, ReadmeSection, RepoFacts, RepoSnapshot, RulePack } from '../types';
import { placeholder } from '../config';
import { AI_DISCLOSURE_HEADING_RE } from '../analyzers/aiDisclosure';
import { FUTURE_HEADING_RE, LIMITATIONS_HEADING_RE } from '../analyzers/limitations';
import { createRng, hashString } from '../drill/rng';

export type QaCategory =
  | 'run-it' | 'stack' | 'dependency' | 'entry-point' | 'external-failure' | 'env-var'
  | 'event-window' | 'ai-use' | 'limitations' | 'secrets' | 'next-steps';

export interface QaItem {
  id: string;
  category: QaCategory;
  /** An open question a judge could ask. */
  question: string;
  whyAsked: string;
  /** Facts from the repository the team can point to (paths, lines, names). Never secret values. */
  evidence: string[];
  /** Exactly three bullets; the team fills in the [[FILL IN: ...]] parts. Nothing here is invented. */
  scaffold: [string, string, string];
}

export const QA_MAX_QUESTIONS = 12;
export const QA_SEED_SALT = 'judge-ready-qa-v1';

const at = (r: FileRef): string => `${r.path}${r.line ? `:${r.line}` : ''}`;
const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];
const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/**
 * Deterministic, offline "what could a judge ask me?" prep. Open questions only, each with the evidence the project can
 * point to and a three-bullet answer scaffold with [[FILL IN: ...]] placeholders. A question is skipped when the facts it
 * needs are missing, so tiny repositories get fewer (an empty repository gets none). Order is fixed; the seed
 * (repo@sha) only picks between two wordings of a question, so the same repo and commit always give the same list.
 */
export function generateQa(facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): QaItem[] {
  const rng = createRng(hashString(`${QA_SEED_SALT}:${snapshot.repo.owner}/${snapshot.repo.repo}@${snapshot.sha}`));
  const pick = (a: string, b: string): string => (rng() < 0.5 ? a : b);
  const out: QaItem[] = [];
  const add = (item: QaItem | null): void => {
    if (item) out.push(item);
  };
  const ph = placeholder;
  const readme = facts.readmePath ?? 'README';

  // 1. How to run it
  const run = facts.runCommands.find((c) => c.source === 'readme' && /\b(dev|start|run|serve)\b/.test(c.command)) ?? facts.runCommands.find((c) => c.source === 'readme') ?? facts.runCommands[0];
  if (run) {
    const where = run.source === 'readme' ? `${readme}` : run.source;
    add({
      id: 'run-it',
      category: 'run-it',
      question: pick('Walk me through running this project on a clean machine. What do I type, and what should I see?', 'If I clone this repository right now, how do I get it running, and how will I know it works?'),
      whyAsked: 'Judges often try to run the project themselves. A setup that only works on your machine is the most common reason a good idea scores badly.',
      evidence: [`Run command: \`${run.command}\` (from ${where})`, ...(facts.packageManagers.length ? [`Package manager: ${facts.packageManagers.join(', ')}`] : [])],
      scaffold: [
        `Prerequisites: ${ph('tools and versions needed before the first command')}`,
        `Steps: ${ph('the exact commands in order, ending with `' + run.command + '`')}`,
        `What success looks like: ${ph('the page, output or message a judge should see')}`,
      ],
    });
  }

  // 2. Why this stack
  const fw = facts.framework.primary;
  const runtimeDeps = facts.dependencies.filter((d) => !d.dev).sort(byName);
  if (fw || runtimeDeps.length > 0) {
    const names = uniq([fw?.name, facts.framework.buildTool?.name, ...runtimeDeps.slice(0, 4).map((d) => d.name)].filter((n): n is string => !!n)).slice(0, 5);
    const ev = [
      ...(fw ? fw.evidence.slice(0, 2).map((r) => `${fw.name}: ${at(r)}`) : []),
      `Stack and dependency names found: ${names.join(', ')}`,
    ];
    add({
      id: 'stack',
      category: 'stack',
      question: fw
        ? pick(`Why did you choose ${fw.name}${facts.framework.buildTool ? ` with ${facts.framework.buildTool.name}` : ''} for this project?`, `What made ${fw.name} the right tool here, and what did you consider instead?`)
        : pick('Why did you choose these libraries for this project?', 'What made this set of dependencies the right choice, and what did you consider instead?'),
      whyAsked: 'Judges use this to tell a deliberate technical choice from a default that an assistant picked. A short, honest reason is enough.',
      evidence: ev,
      scaffold: [
        `Why this stack: ${ph('the real reason, such as what you already knew or what the problem needed')}`,
        `Alternatives considered: ${ph('one or two options and why you did not use them, or "none"')}`,
        `Trade-off you accepted: ${ph('one cost of this choice')}`,
      ],
    });
  }

  // 3. One dependency
  const dep = pickDependency(runtimeDeps, fw?.name);
  if (dep) {
    add({
      id: `dependency-${dep.name}`,
      category: 'dependency',
      question: `What does \`${dep.name}\` do in your project, and could the project work without it?`,
      whyAsked: 'Every dependency is code you did not write. Judges check that you know why each important one is there.',
      evidence: [`Declared in ${dep.manifestPath}${dep.version ? ` (${dep.version})` : ''}`],
      scaffold: [
        `Its job here: ${ph('what it does in this project, in one sentence')}`,
        `Where it is used: ${ph('the file or feature that depends on it')}`,
        `If it were removed: ${ph('what would break or what you would use instead')}`,
      ],
    });
  }

  // 4. Entry point
  const ep = facts.entryPoints.find((e) => e.confidence !== 'low') ?? facts.entryPoints[0];
  if (ep) {
    add({
      id: 'entry-point',
      category: 'entry-point',
      question: pick(`Where does the program start, and what happens first when it runs?`, `Show me the entry point of the project. What does it set up before the user sees anything?`),
      whyAsked: 'If you can open the entry file and narrate the first few steps, you clearly understand the project, whoever typed the code.',
      evidence: [`${ep.path} (${ep.kind}; ${ep.reason})`],
      scaffold: [
        `Entry file: ${ph('confirm ' + ep.path + ' and what it does')}`,
        `First three things that happen: ${ph('startup steps in order')}`,
        `Where the main logic lives: ${ph('the files a judge should open next')}`,
      ],
    });
  }

  // 5. External service failure (up to 2 hosts)
  const hosts = new Map<string, ExternalApiFact>();
  for (const e of [...facts.externalApiCalls].sort((a, b) => (a.host ?? '').localeCompare(b.host ?? ''))) {
    const key = e.host ?? e.sdk ?? '';
    if (key && e.refs[0] && !hosts.has(key)) hosts.set(key, e);
  }
  for (const [key, e] of [...hosts].slice(0, 2)) {
    const ref = e.refs[0] as FileRef;
    add({
      id: `external-failure-${key}`,
      category: 'external-failure',
      question: `What happens in your project when ${key} is slow, returns an error or is unreachable?`,
      whyAsked: 'Live demos fail when a service does. Judges want to know you thought about it and what the user sees.',
      evidence: [`Called in ${at(ref)}${e.via !== 'other' ? ` (via ${e.via})` : ''}`, ...e.refs.slice(1, 3).map((r) => `Also in ${at(r)}`)],
      scaffold: [
        `What the user sees: ${ph('the message, fallback or blank state when the call fails')}`,
        `How the code handles it: ${ph('error handling, retry or timeout in ' + ref.path)}`,
        `What you would add: ${ph('caching, a retry or an offline fallback, or "nothing yet"')}`,
      ],
    });
  }

  // 6. Environment variables (up to 2, secrets first)
  const envs = [...facts.envVars].sort((a, b) => Number(b.looksSecret) - Number(a.looksSecret) || a.name.localeCompare(b.name)).slice(0, 2);
  for (const v of envs) add(envQuestion(v, ph));

  // 7. Built during the event versus before
  const ew = facts.eventWindow;
  if (ew.commitsInWindow !== null && ew.commitsBeforeWindow !== null && snapshot.commits.length > 0) {
    add({
      id: 'event-window',
      category: 'event-window',
      question: pick(`What did you build during ${pack.event.name}, and what already existed before it started?`, `Which parts of this repository are new for ${pack.event.name}, and which did you bring with you?`),
      whyAsked: 'Most hackathons only judge work done during the event. Judges compare your answer with the commit history.',
      evidence: [
        `${ew.commitsInWindow} commit${ew.commitsInWindow === 1 ? '' : 's'} inside the event window and ${ew.commitsBeforeWindow} before it (from commit dates, which can be edited; ${snapshot.truncated.commits ? 'only the latest commits were read' : 'all fetched commits counted'})`,
        ...ew.statementEvidence.slice(0, 1).map((r) => `Statement in ${at(r)}`),
        ...(ew.statementFound ? [] : ['No statement about event-window work found in the README or docs']),
      ],
      scaffold: [
        `Before the event: ${ph('what existed, or "nothing"')}`,
        `Built during the event: ${ph('the main features and who built them')}`,
        `How a judge can verify it: ${ph('commit range, README section or demo')}`,
      ],
    });
  }

  // 8. How AI was used
  const aiSection = facts.readmeSections.find((s) => s.level > 0 && AI_DISCLOSURE_HEADING_RE.test(s.heading));
  const tools = uniq(facts.aiSignals.map((s) => s.tool));
  if (tools.length > 0 || aiSection) {
    add({
      id: 'ai-use',
      category: 'ai-use',
      question: pick('How did you use AI tools on this project, and which parts did you write, review or decide yourself?', 'Which AI tools helped you build this, and how do you know the generated code does what you think it does?'),
      whyAsked: 'AI help is usually allowed if it is disclosed. Judges still want to hear that you understand and checked the result.',
      evidence: [
        ...(tools.length ? [`Visible signals in the repository: ${tools.join(', ')} (${uniq(facts.aiSignals.map((s) => s.kind)).join(', ')}). No AI signal found does not prove that no AI was used.`] : []),
        ...(aiSection ? [sectionRef(readme, aiSection)] : [`No AI disclosure section found in ${readme}`]),
      ],
      scaffold: [
        `Tools and what for: ${ph('each tool and the tasks you used it for')}`,
        `What you wrote or decided yourself: ${ph('design choices, prompts, review, testing')}`,
        `How you checked the output: ${ph('tests, manual runs, code review')}`,
      ],
    });
  }

  // 9. Known limitations (present or absent)
  if (facts.coverage.filesScanned > 0) {
    const lim = facts.readmeSections.find((s) => s.level > 0 && LIMITATIONS_HEADING_RE.test(s.heading));
    add({
      id: 'limitations',
      category: 'limitations',
      question: pick('What does this project not do yet, and what is the first thing that would break under real use?', 'What are the known limitations of your project, and which one worries you most?'),
      whyAsked: 'Judges trust teams that name their own limits. Being surprised by a flaw is worse than admitting it.',
      evidence: [lim ? sectionRef(readme, lim) : `No limitations section found in ${readme}; add one before you answer this out loud`],
      scaffold: [
        `Biggest limitation: ${ph('what does not work or is only partly done')}`,
        `Why it exists: ${ph('time, scope or a technical reason')}`,
        `What you would fix first: ${ph('the next step and roughly how')}`,
      ],
    });
  }

  // 10. Secrets handling
  const secretEnv = facts.envVars.filter((v) => v.looksSecret).sort((a, b) => a.name.localeCompare(b.name));
  if (secretEnv.length > 0 || facts.secretsFindings.length > 0) {
    add({
      id: 'secrets',
      category: 'secrets',
      question: pick('How do you handle API keys and other secrets in this project?', 'Where do your keys live, and how do you keep them out of the repository?'),
      whyAsked: 'A key in a public repository is already exposed. Judges look for it, and for a team that knows what to do about it.',
      evidence: [
        ...(secretEnv.length ? [`Secret-looking settings: ${secretEnv.slice(0, 4).map((v) => `\`${v.name}\``).join(', ')}`] : []),
        ...facts.secretsFindings.slice(0, 3).map((f) => `Pattern match: ${f.label} in ${f.path}${f.line ? `:${f.line}` : ''} (value masked)`),
      ],
      scaffold: [
        `Where secrets live: ${ph('environment variables, a secrets manager or a local file')}`,
        `How they stay out of Git: ${ph('.gitignore, .env.example, rotation of anything already committed')}`,
        `What a judge needs to run it: ${ph('a demo key, a mock mode or instructions to get one')}`,
      ],
    });
  }

  // 11. What next
  if (facts.coverage.filesScanned > 0) {
    const future = facts.readmeSections.find((s) => s.level > 0 && FUTURE_HEADING_RE.test(s.heading));
    add({
      id: 'next-steps',
      category: 'next-steps',
      question: pick('If you had another month, what would you build or fix next, and why?', 'What is your plan for this project after the hackathon?'),
      whyAsked: 'Judges look for a clear view of the problem beyond the demo, and for honest priorities.',
      evidence: [future ? sectionRef(readme, future) : `No roadmap or next-steps section found in ${readme}`],
      scaffold: [
        `Next priority: ${ph('the one thing you would do first and why')}`,
        `Who it is for: ${ph('the user you would test with')}`,
        `What you need to get there: ${ph('time, data, a partner or a skill you lack')}`,
      ],
    });
  }

  return out.slice(0, QA_MAX_QUESTIONS);
}

function envQuestion(v: EnvVarFact, ph: (h: string) => string): QaItem {
  const ref = v.refs[0];
  return {
    id: `env-${v.name}`,
    category: 'env-var',
    question: `Where is \`${v.name}\` read, and what happens if it is missing?`,
    whyAsked: 'A missing setting is the first thing that breaks when a judge runs the project. Judges check that you know where each one is used.',
    evidence: [
      ...v.refs.slice(0, 3).map((r) => `Read in ${at(r)}`),
      v.documentedIn.length ? `Documented in ${v.documentedIn.slice(0, 2).join(', ')}` : 'Not documented in the README or an example env file',
    ],
    scaffold: [
      `Where it is read: ${ph('confirm ' + (ref ? ref.path : 'the file') + ' and what the value controls')}`,
      `If it is missing: ${ph('error, default value or feature switched off')}`,
      `What a judge should set: ${ph('a value, a demo key or the step to get one')}`,
    ],
  };
}

function pickDependency(runtime: Dependency[], frameworkName: string | undefined): Dependency | null {
  const fw = frameworkName?.toLowerCase();
  const rest = runtime.filter((d) => d.name.toLowerCase() !== fw && !/^(react-dom|typescript)$/.test(d.name));
  // Prefer an uncommon library (not the framework's own runtime) so the question is about a real choice.
  return rest.find((d) => !/^(react|vue|svelte|flask|express|django)$/.test(d.name)) ?? rest[0] ?? null;
}

function sectionRef(readme: string, s: ReadmeSection): string {
  return `${readme}:${s.startLine} (section "${s.heading}")`;
}

/** Markdown for the whole prep sheet (used by "Copy all as Markdown" and the report). */
export function qaToMarkdown(items: readonly QaItem[], heading = '## Judge Q&A prep'): string {
  if (items.length === 0) return `${heading}\n\nNot enough repository facts to prepare questions. Add a README with run steps, then check again.\n`;
  const lines: string[] = [heading, '', 'Open questions a judge could ask, written from this repository. Replace every [[FILL IN: ...]] with your own answer.', ''];
  items.forEach((q, i) => {
    lines.push(`### ${i + 1}. ${q.question}`, '', `*Why a judge asks:* ${q.whyAsked}`, '', '*You can point to:*');
    for (const e of q.evidence) lines.push(`- ${e}`);
    lines.push('', '*Answer scaffold:*');
    for (const b of q.scaffold) lines.push(`- ${b}`);
    lines.push('');
  });
  return lines.join('\n');
}
