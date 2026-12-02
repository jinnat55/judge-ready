import type { AiSignal, AnalyzerFn, Evidence } from '../types';
import { AI_TOOLS, NO_AI_USED_PATTERNS } from '../data/aiTools';
import { aiToolList, aiToolName } from './aiSignals';
import { commitUrl, outcome, sectionEvidence, snippet, allDocsText } from './util';

/** Headings that denote an AI-use disclosure section. */
/** Headings that denote an AI-use disclosure section. A bare "AI" heading ("AI features", "How the AI works") describes the
 *  product, not how it was built, so it does not count. */
export const AI_DISCLOSURE_HEADING_RE =
  /\b(disclos(ure|ures|ing)|(ai|a\.i\.|llm|genai)[- ](use|usage|used|assist(ance|ed)?|tools?|transparency|statement|policy|declaration)|use of (ai|a\.i\.|llms?|generative ai|artificial intelligence)|artificial intelligence (use|usage|tools?)|generative ai|copilot|ai[- ]assisted|built with ai|tools used|how (we|i) built)\b/i;
/** Dedicated disclosure files (fetched by selectKeyFiles tier 5). */
export const AI_DISCLOSURE_FILE_RE = /(^|\/)(AI[_-]?(USE|USAGE|DISCLOSURE)|DISCLOSURES?)\.md$/i;

/**
 * Rule check ("AI use is disclosed"). Uses README sections, allDocsText(), AI_TOOLS[].mention,
 * NO_AI_USED_PATTERNS (data/aiTools.ts) and facts.aiSignals.
 * - pass: a disclosure section (heading match) or dedicated file exists AND it either names >= 1 AI tool or matches
 *         a NO_AI_USED pattern. Message lists the tools named.
 * - pass: an explicit "no AI used" statement anywhere, AND facts.aiSignals has no commit/config signals.
 * - warn: AI tools are named only in passing (no dedicated section/file).
 * - warn: "no AI used" statement exists BUT commit/config AI signals were found (contradiction; list them).
 * - fail: nothing found. If facts.aiSignals is non-empty, message must say e.g.
 *         "Commits show Claude co-authorship but the README has no AI disclosure."
 * Evidence: section/file; up to 3 AI signals.
 */
export const checkAiDisclosure: AnalyzerFn = (ctx) => {
  const { facts, snapshot } = ctx;
  const sections = facts.readmeSections.filter((s) => s.level > 0 && AI_DISCLOSURE_HEADING_RE.test(s.heading));
  const files = Object.entries(snapshot.files).filter(([p]) => AI_DISCLOSURE_FILE_RE.test(p));
  const disclosureText = [...sections.map((s) => `${s.heading}\n${s.body}`), ...files.map(([, t]) => t)].join('\n\n');
  const hasDisclosure = sections.length > 0 || files.length > 0;
  const docs = allDocsText(snapshot);
  const readmePath = facts.readmePath ?? 'README';

  const namedIn = (text: string) => AI_TOOLS.filter((t) => t.mention.test(text));
  const noAiIn = (text: string): boolean => NO_AI_USED_PATTERNS.some((re) => re.test(text));
  const strong = facts.aiSignals.filter((s) => s.kind !== 'readme-mention');

  const evidence: Evidence[] = [];
  if (sections[0]) evidence.push(sectionEvidence(readmePath, sections[0]));
  else if (files[0]) evidence.push({ label: files[0][0], path: files[0][0], snippet: snippet(files[0][1], 160) });
  for (const s of strong.slice(0, 3)) evidence.push(signalEvidence(s, snapshot));
  const signalNote = strong.length > 0 ? ` Signals found: ${describeSignals(strong)}.` : '';

  if (hasDisclosure) {
    const names = namedIn(disclosureText);
    if (names.length > 0) {
      const named = new Set(names.map((t) => t.id as string));
      const unnamed = [...new Set(strong.map((s) => s.tool))].filter((t) => t !== 'other' && !named.has(t));
      if (unnamed.length > 0) {
        return outcome.warn(
          `The disclosure names ${names.map((t) => aiToolName(t.id)).join(', ')}, but the history also shows ${unnamed.map((t) => aiToolName(t)).join(', ')}. Name every tool you used.`,
          evidence,
        );
      }
      return outcome.pass(`AI use is disclosed. Tools named: ${names.map((t) => aiToolName(t.id)).join(', ')}.`, evidence);
    }
    if (noAiIn(disclosureText)) {
      return strong.length === 0
        ? outcome.pass('The README states that no AI tools were used, and no AI signals were found in the commits or config files.', evidence)
        : outcome.warn(`The README says no AI was used, but the repository shows AI-tool signals. Reconcile the two.${signalNote}`, evidence);
    }
  }
  if (noAiIn(docs)) {
    return strong.length === 0
      ? outcome.pass('The README states that no AI tools were used, and no AI signals were found in the commits or config files.', evidence)
      : outcome.warn(`The docs say no AI was used, but the repository shows AI-tool signals. Reconcile the two.${signalNote}`, evidence);
  }
  const passing = namedIn(docs);
  if (passing.length > 0) {
    return outcome.warn(
      `${passing.map((t) => aiToolName(t.id)).join(', ')} ${passing.length === 1 ? 'is' : 'are'} named only in passing. Add a dedicated "AI use" section saying what each tool was used for.${signalNote}`,
      evidence,
    );
  }
  if (strong.length > 0) {
    return outcome.fail(
      `Commits or config files show ${aiToolList(strong)} (${describeSignals(strong)}), but the README has no AI disclosure.`,
      evidence,
    );
  }
  return outcome.fail('No AI-use disclosure found. Add a short section saying which AI tools you used and for what, or that you used none.', evidence);
};

function describeSignals(signals: readonly AiSignal[]): string {
  const phrase: Record<AiSignal['kind'], string> = {
    'co-author-trailer': 'co-authorship in commits',
    'bot-author': 'bot-authored commits',
    'generated-footer': 'generated-with footers',
    'config-file': 'config file',
    'readme-mention': 'README mention',
  };
  return signals.slice(0, 4).map((s) => `${aiToolName(s.tool)}: ${phrase[s.kind]}`).join('; ');
}

function signalEvidence(s: AiSignal, snapshot: Parameters<typeof commitUrl>[0]): Evidence {
  return {
    label: s.commitSha ? `commit ${s.commitSha.slice(0, 7)}` : s.path ?? s.kind,
    path: s.path,
    url: commitUrl(snapshot, s.commitSha),
    snippet: snippet(s.evidence, 120),
  };
}
