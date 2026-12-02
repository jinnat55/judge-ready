import type { AnalyzerFn, ReadmeSection, RepoSnapshot, RunCommand } from '../types';
import { parseTomlLite } from './thirdParty';
import { outcome, sectionEvidence } from './util';

/** Headings that introduce setup/run instructions. */
export const SETUP_HEADING_RE =
  /\b(setup|set up|install(ation|ing)?|getting started|quick ?start|run(ning)?( locally| it)?|usage|how to (run|use|build)|build(ing)?|local development|development|requirements|prerequisites)\b/i;

/** Headings that contain a setup word but are about something else ("AI usage disclosure", "License usage"). */
export const NOT_SETUP_HEADING_RE = /\b(disclos\w*|ai|a\.i\.|llm|license|licen[cs]ing|limitations?|privacy|data usage)\b/i;

/** Commands recognised inside README code blocks / inline code (line-anchored after optional "$ " or "> "). */
export const RUN_COMMAND_RE =
  /^(?:\$\s*|>\s*)?((?:npm|pnpm|yarn|bun|npx|node|deno|python3?|pip3?|uv|poetry|pipenv|streamlit|flask|uvicorn|gunicorn|docker(?:-compose| compose)?|make|go|cargo|java|mvn|gradle|flutter|conda)\b[^\n`]*)$/;

/**
 * Collect run commands. Sources, in this order, de-duplicated by exact command string:
 *  - README: lines inside fenced code blocks and single-line inline code matching RUN_COMMAND_RE (source 'readme').
 *  - package.json scripts: for each of dev, start, serve, preview, build, test that exists ->
 *      `${pm} run ${name}` where pm from lockfile in tree (pnpm-lock.yaml->pnpm, yarn.lock->yarn, bun.lockb->bun, else npm);
 *      'start' and 'test' render as `npm start` / `npm test` for npm. (source 'package-script', scriptName)
 *  - pyproject [project.scripts] names -> the script name (source 'pyproject-script').
 *  - Makefile targets run|dev|start|serve -> `make <t>`; Procfile "web: <cmd>" -> <cmd>; Dockerfile CMD -> joined command.
 */
export function extractRunCommands(snapshot: RepoSnapshot, readmeSections: readonly ReadmeSection[]): RunCommand[] {
  const out: RunCommand[] = [];
  const seen = new Set<string>();
  const add = (c: RunCommand): void => {
    if (!seen.has(c.command)) {
      seen.add(c.command);
      out.push(c);
    }
  };

  for (const section of readmeSections) {
    for (const command of commandsInMarkdown(section.body)) add({ command, source: 'readme' });
  }

  const hasFile = (re: RegExp): boolean =>
    snapshot.tree.some((e) => e.type === 'blob' && re.test(e.path)) || Object.keys(snapshot.files).some((p) => re.test(p));
  const pm = hasFile(/^pnpm-lock\.yaml$/) ? 'pnpm' : hasFile(/^yarn\.lock$/) ? 'yarn' : hasFile(/^bun\.lockb?$/) ? 'bun' : 'npm';
  const pkgText = snapshot.files['package.json'];
  if (pkgText) {
    try {
      const scripts = (JSON.parse(pkgText) as { scripts?: Record<string, unknown> }).scripts;
      if (scripts && typeof scripts === 'object') {
        for (const name of ['dev', 'start', 'serve', 'preview', 'build', 'test']) {
          if (typeof scripts[name] !== 'string') continue;
          const command = pm === 'npm' && (name === 'start' || name === 'test') ? `npm ${name}` : `${pm} run ${name}`;
          add({ command, source: 'package-script', scriptName: name });
        }
      }
    } catch {
      /* malformed package.json */
    }
  }

  const pyproject = snapshot.files['pyproject.toml'];
  if (pyproject) {
    for (const name of Object.keys(parseTomlLite(pyproject)['project.scripts'] ?? {})) {
      add({ command: name, source: 'pyproject-script', scriptName: name });
    }
  }

  const makefile = snapshot.files['Makefile'];
  if (makefile) {
    for (const m of makefile.matchAll(/^(run|dev|start|serve)[ \t]*:/gm)) add({ command: `make ${m[1] as string}`, source: 'makefile' });
  }

  const procfile = snapshot.files['Procfile'];
  if (procfile) {
    for (const m of procfile.matchAll(/^web:[ \t]*(.+)$/gm)) add({ command: (m[1] as string).trim(), source: 'procfile' });
  }

  const dockerfile = snapshot.files['Dockerfile'];
  if (dockerfile) {
    const cmd = dockerCommand(dockerfile);
    if (cmd) add({ command: cmd, source: 'dockerfile' });
  }
  return out;
}

/** Dockerfile CMD (or ENTRYPOINT when no CMD) as a single command string. */
export function dockerCommand(dockerfile: string): string | null {
  const find = (kw: string): string | null => {
    const m = new RegExp(`^${kw}[ \\t]+(.+)$`, 'im').exec(dockerfile);
    if (!m) return null;
    const raw = (m[1] as string).trim();
    if (raw.startsWith('[')) {
      try {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) return arr.filter((x): x is string => typeof x === 'string').join(' ');
      } catch {
        return null;
      }
    }
    return raw;
  };
  const v = find('CMD') ?? find('ENTRYPOINT');
  return v && v.trim() ? v.trim() : null;
}

/** Run commands found in fenced code blocks and single-line inline code of a markdown body. */
export function commandsInMarkdown(body: string): string[] {
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of body.split('\n')) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      const marker = (f[1] as string)[0] as string;
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
      continue;
    }
    if (fence !== null) {
      const cmd = matchCommand(line.trim());
      if (cmd) out.push(cmd);
    } else {
      for (const m of line.matchAll(/`([^`\n]+)`/g)) {
        const cmd = matchCommand((m[1] as string).trim());
        if (cmd) out.push(cmd);
      }
    }
  }
  return out;
}

function matchCommand(line: string): string | null {
  const m = RUN_COMMAND_RE.exec(line);
  if (!m) return null;
  const cmd = (m[1] as string).replace(/\s+#\s.*$/, '').trim();
  return cmd || null;
}

function hasNumberedList(body: string): boolean {
  let n = 0;
  let fence = false;
  for (const line of body.split('\n')) {
    if (/^ {0,3}(`{3,}|~{3,})/.test(line)) fence = !fence;
    if (!fence && /^\s{0,3}\d+[.)]\s+\S/.test(line)) n++;
  }
  return n >= 2;
}

/**
 * Rule check ("README has setup/run steps").
 * - pass: a README section matching SETUP_HEADING_RE contains at least one command in code or a numbered list (>= 2 items).
 * - warn: commands exist only outside a setup section / outside the README, OR a setup heading exists with no command/list.
 * - fail: no README, or no setup heading and no commands anywhere.
 */
export const checkSetup: AnalyzerFn = (ctx) => {
  const { facts } = ctx;
  if (!facts.readmePath) {
    return outcome.fail('No README found, so there are no setup or run instructions for a judge.');
  }
  const setupSections = facts.readmeSections.filter((s) => s.level > 0 && SETUP_HEADING_RE.test(s.heading) && !NOT_SETUP_HEADING_RE.test(s.heading));
  const cmdEvidence = facts.runCommands.slice(0, 3).map((c) => ({
    label: `${c.source}: ${c.command}`,
    path: c.source === 'readme' ? facts.readmePath ?? undefined : undefined,
  }));
  const good = setupSections.find((s) => commandsInMarkdown(s.body).length > 0 || hasNumberedList(s.body));
  if (good) {
    return outcome.pass(`The README section "${good.heading}" shows how to install or run the project.`, [
      sectionEvidence(facts.readmePath, good),
      ...cmdEvidence,
    ]);
  }
  if (setupSections.length > 0) {
    return outcome.warn(
      `The README has a setup heading ("${setupSections[0]?.heading ?? 'setup'}") but no commands or numbered steps under it.`,
      [sectionEvidence(facts.readmePath, setupSections[0] as ReadmeSection), ...cmdEvidence],
    );
  }
  if (facts.runCommands.length > 0) {
    const inReadme = facts.runCommands.some((c) => c.source === 'readme');
    return outcome.warn(
      inReadme
        ? 'Run commands appear in the README, but not under a setup/run heading. Add an "Installation" or "Run it locally" section.'
        : 'Run commands exist in project files (package scripts, Makefile, ...), but the README does not explain them. Add a setup section.',
      cmdEvidence,
    );
  }
  return outcome.fail('No setup or run instructions were found in the README or in project scripts.');
};
