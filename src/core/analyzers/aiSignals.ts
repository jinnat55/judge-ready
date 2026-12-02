import type { AiSignal, AiSignalKind, AiToolId, AnalyzerFn, RepoSnapshot } from '../types';
import { NO_AI_SIGNAL_DISCLAIMER } from '../config';
import { AI_CONFIG_FILES, AI_TOOLS, GENERATED_FOOTERS } from '../data/aiTools';
import { redactSecrets } from './secrets';
import { commitUrl, outcome, snippet } from './util';

/**
 * Collect AI-usage signals (uses data/aiTools.ts):
 *  - 'co-author-trailer': trailers with key /^co-authored-by$/i whose value matches an AI_TOOLS[].coAuthor.
 *  - 'bot-author': commits whose authorLogin matches AI_TOOLS[].botLogin (generic bots like dependabot are NOT AI).
 *  - 'generated-footer': any message line matching GENERATED_FOOTERS.
 *  - 'config-file': tree blobs whose path equals an AI_CONFIG_FILES path (case-insensitive) or starts with it + '/'.
 *  - 'readme-mention': AI_TOOLS[].mention in README text (one signal per tool).
 * De-duplicate: at most ONE signal per (tool, kind); keep the newest commit's evidence. evidence <= 120 chars.
 * Sort: co-author-trailer, bot-author, generated-footer, config-file, readme-mention.
 */
export function extractAiSignals(snapshot: RepoSnapshot, readmeText: string): AiSignal[] {
  const signals: AiSignal[] = [];
  const seen = new Set<string>();
  const add = (s: AiSignal): void => {
    const key = `${s.tool}:${s.kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    signals.push({ ...s, evidence: clip(redactSecrets(s.evidence), 120) });
  };

  for (const c of snapshot.commits) {
    for (const t of c.trailers) {
      if (!/^co-authored-by$/i.test(t.key)) continue;
      const tool = AI_TOOLS.find((x) => x.coAuthor?.test(t.value));
      if (tool) add({ tool: tool.id, kind: 'co-author-trailer', evidence: `${t.key}: ${t.value}`, commitSha: c.sha });
    }
  }
  for (const c of snapshot.commits) {
    const login = c.authorLogin;
    if (!login) continue;
    const tool = AI_TOOLS.find((x) => x.botLogin?.test(login));
    if (tool) add({ tool: tool.id, kind: 'bot-author', evidence: `Commit author: ${login}`, commitSha: c.sha });
  }
  for (const c of snapshot.commits) {
    for (const line of c.message.split('\n')) {
      const hit = GENERATED_FOOTERS.find((f) => f.pattern.test(line));
      if (hit) add({ tool: hit.tool, kind: 'generated-footer', evidence: line.trim(), commitSha: c.sha });
    }
  }
  const treePaths = snapshot.tree.filter((e) => e.type === 'blob').map((e) => e.path);
  for (const cfg of AI_CONFIG_FILES) {
    const want = cfg.path.toLowerCase();
    const hit = treePaths.find((p) => p.toLowerCase() === want || p.toLowerCase().startsWith(`${want}/`));
    if (hit) add({ tool: cfg.tool, kind: 'config-file', evidence: `AI config file: ${hit}`, path: hit });
  }
  for (const tool of AI_TOOLS) {
    const m = tool.mention.exec(readmeText);
    if (m) add({ tool: tool.id, kind: 'readme-mention', evidence: `README mentions "${clip(m[0], 60)}"` });
  }

  const order: AiSignalKind[] = ['co-author-trailer', 'bot-author', 'generated-footer', 'config-file', 'readme-mention'];
  return signals.map((s, i) => ({ s, i })).sort((a, b) => order.indexOf(a.s.kind) - order.indexOf(b.s.kind) || a.i - b.i).map((x) => x.s);
}

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Short display name for a tool id ("Claude", "GitHub Copilot"). */
export function aiToolName(id: AiToolId): string {
  if (id === 'other') return 'an AI tool';
  const label = AI_TOOLS.find((t) => t.id === id)?.label ?? id;
  return label.replace(/\s*\(.*\)\s*$/, '');
}

/** Short names, joined: "Claude, GitHub Copilot". */
export function aiToolList(signals: readonly AiSignal[]): string {
  const ids = [...new Set(signals.map((s) => s.tool))];
  return ids.map(aiToolName).join(', ');
}

/** Number of scanned commits that carry at least one commit-level AI signal (trailer, bot author, footer). */
export function countAiCommits(snapshot: RepoSnapshot): number {
  let n = 0;
  for (const c of snapshot.commits) {
    const trailer = c.trailers.some((t) => /^co-authored-by$/i.test(t.key) && AI_TOOLS.some((x) => x.coAuthor?.test(t.value)));
    const bot = !!c.authorLogin && AI_TOOLS.some((x) => x.botLogin?.test(c.authorLogin as string));
    const footer = c.message.split('\n').some((l) => GENERATED_FOOTERS.some((f) => f.pattern.test(l)));
    if (trailer || bot || footer) n++;
  }
  return n;
}

/**
 * Informational check. message ends with NO_AI_SIGNAL_DISCLAIMER (config.ts) in every case.
 * - pass: >= 1 commit/config signal.
 * - unknown: only readme-mention signals or none.
 */
export const checkAiSignals: AnalyzerFn = (ctx) => {
  const { facts, snapshot } = ctx;
  const strong = facts.aiSignals.filter((s) => s.kind !== 'readme-mention');
  const weak = facts.aiSignals.filter((s) => s.kind === 'readme-mention');
  const toEvidence = (list: readonly AiSignal[]) =>
    list.slice(0, 5).map((s) => ({
      label: `${s.kind} (${aiToolName(s.tool)})`,
      path: s.path,
      url: commitUrl(snapshot, s.commitSha),
      snippet: snippet(s.evidence, 120),
    }));
  if (strong.length > 0) {
    const commits = countAiCommits(snapshot);
    const cfg = strong.filter((s) => s.kind === 'config-file').length;
    const where = [
      commits > 0 ? `${commits} of ${snapshot.commits.length} scanned commit${snapshot.commits.length === 1 ? '' : 's'}` : '',
      cfg > 0 ? `${cfg} AI config file${cfg === 1 ? '' : 's'}` : '',
    ].filter(Boolean).join(' and ');
    return outcome.pass(`Signals for ${aiToolList(strong)} found in ${where}. ${NO_AI_SIGNAL_DISCLAIMER}`, toEvidence(strong));
  }
  if (weak.length > 0) {
    return outcome.unknown(
      `The README mentions ${aiToolList(weak)}, but no commit or config-file signals were found. ${NO_AI_SIGNAL_DISCLAIMER}`,
      toEvidence(weak),
    );
  }
  return outcome.unknown(`No AI-tool signals were found in the commits, config files or README that were read. ${NO_AI_SIGNAL_DISCLAIMER}`);
};
