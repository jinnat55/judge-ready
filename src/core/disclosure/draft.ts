import type { AiSignalKind, DisclosureDraft, DisclosurePlaceholder, DisclosureSection, DisclosureSectionId, RepoFacts, RepoSnapshot, RulePack } from '../types';
import { placeholder } from '../config';
import { AI_TOOLS } from '../data/aiTools';
import { LIMITATIONS_HEADING_RE } from '../analyzers/limitations';

/**
 * Generate a copy-paste markdown disclosure block from detected facts. Deterministic. Uses placeholder() from config.ts
 * for anything not detected; every placeholder is also listed in `placeholders`.
 *
 * Output markdown (exact structure; section titles fixed):
 *
 *   ## Disclosures
 *
 *   ### AI tools used
 *   - If AI signals (non readme-mention) found: one bullet per tool label: "- <label>: [[FILL IN: what you used it for]]"
 *     followed by "_Detected from: <kinds joined>_".
 *   - Else: "[[FILL IN: list AI tools you used and what for, or state that no AI tools were used]]"
 *
 *   ### Third-party libraries
 *   - Runtime deps sorted by name: "- `<name>` (<version or 'unversioned'>), <ecosystem>". Max 30, then "- …and N more (see <manifest>)".
 *   - External services (externalApiCalls hosts/SDKs): "- Service: <host>".
 *   - If none: "[[FILL IN: libraries, APIs, assets and datasets you used, with links and licenses]]"
 *
 *   ### Known limitations
 *   - If README has a limitations section: "See [Known limitations](#<slug>) in this README." plus its first 3 bullets.
 *   - Else: three bullets: "- [[FILL IN: what does not work yet]]", "- [[FILL IN: what was mocked or hard-coded]]",
 *     "- [[FILL IN: data, scale or platform limits]]".
 *
 *   ### Built during <pack.event.name>
 *   - If pack dates: "Work in this repository was done between <start date> and <end date> (YYYY-MM-DD)." else
 *     "Work in this repository was done between [[FILL IN: start date]] and [[FILL IN: end date]]."
 *   - If commitsBeforeWindow > 0: "- Pre-existing work: [[FILL IN: what existed before the event]]".
 *   - Always: "- Commit history: <first> to <last> (<n> commits checked)." when commits exist.
 *
 * Section.complete = body has no "[[FILL IN:".
 * Never include secret values, env var values or the token.
 */
export function buildDisclosureDraft(facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): DisclosureDraft {
  const bodies: Array<{ id: DisclosureSectionId; title: string; body: string }> = [
    { id: 'ai-tools', title: 'AI tools used', body: aiBody(facts) },
    { id: 'third-party', title: 'Third-party libraries', body: thirdPartyBody(facts) },
    { id: 'limitations', title: 'Known limitations', body: limitationsBody(facts) },
    { id: 'event-window', title: `Built during ${pack.event.name}`, body: eventBody(facts, snapshot, pack) },
  ];
  const placeholders: DisclosurePlaceholder[] = [];
  const sections: DisclosureSection[] = bodies.map((b) => {
    for (const m of b.body.matchAll(/\[\[FILL IN: ([^\]]*)\]\]/g)) {
      placeholders.push({ sectionId: b.id, token: m[0], hint: hintFor(m[1] as string) });
    }
    return { id: b.id, title: b.title, body: b.body, complete: !b.body.includes('[[FILL IN:') };
  });
  const markdown = `## Disclosures\n\n${sections.map((x) => `### ${x.title}\n\n${x.body}`).join('\n\n')}\n`;
  return { markdown, sections, placeholders };
}

function hintFor(inner: string): string {
  const sentence = inner.charAt(0).toUpperCase() + inner.slice(1);
  return `${sentence}. Replace this placeholder with a true statement from your own project.`;
}

const KIND_LABEL: Record<AiSignalKind, string> = {
  'co-author-trailer': 'commit co-author trailer',
  'bot-author': 'bot commit author',
  'generated-footer': 'generated-with commit footer',
  'config-file': 'AI config file',
  'readme-mention': 'README mention',
};

function aiBody(facts: RepoFacts): string {
  const signals = facts.aiSignals.filter((s) => s.kind !== 'readme-mention');
  if (signals.length === 0) {
    return placeholder('list AI tools you used and what for, or state that no AI tools were used');
  }
  const tools = [...new Set(signals.map((s) => s.tool))];
  const lines: string[] = [];
  for (const tool of tools) {
    const label = AI_TOOLS.find((t) => t.id === tool)?.label ?? 'Other AI tool';
    const kinds = [...new Set(signals.filter((s) => s.tool === tool).map((s) => KIND_LABEL[s.kind]))];
    lines.push(`- ${label}: ${placeholder('what you used it for')}`);
    lines.push(`  _Detected from: ${kinds.join(', ')}_`);
  }
  lines.push('', placeholder('add any other AI tool you used that leaves no trace in the repository'));
  return lines.join('\n');
}

function thirdPartyBody(facts: RepoFacts): string {
  const runtime = facts.dependencies
    .filter((d) => !d.dev)
    .slice()
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.ecosystem < b.ecosystem ? -1 : 1));
  const lines: string[] = [];
  const shown = runtime.slice(0, 30);
  for (const d of shown) lines.push(`- \`${d.name}\` (${d.version ?? 'unversioned'}), ${d.ecosystem}`);
  if (runtime.length > shown.length) {
    const rest = runtime.slice(30);
    lines.push(`- …and ${rest.length} more (see ${rest[0]?.manifestPath ?? 'the manifest'})`);
  }
  const hosts = [...new Set(facts.externalApiCalls.map((c) => c.host).filter((h): h is string => h !== null))].sort();
  for (const h of hosts) lines.push(`- Service: ${h}`);
  if (lines.length === 0) return placeholder('libraries, APIs, assets and datasets you used, with links and licenses');
  return lines.join('\n');
}

function limitationsBody(facts: RepoFacts): string {
  const section = facts.readmeSections.find((s) => s.level > 0 && LIMITATIONS_HEADING_RE.test(s.heading));
  if (section) {
    const bullets = section.body
      .split('\n')
      .map((l) => /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/.exec(l)?.[1]?.trim())
      .filter((x): x is string => !!x)
      .slice(0, 3);
    const lines = [`See [Known limitations](#${section.slug}) in this README.`];
    for (const b of bullets) lines.push(`- ${b}`);
    return lines.join('\n');
  }
  return [
    `- ${placeholder('what does not work yet')}`,
    `- ${placeholder('what was mocked or hard-coded')}`,
    `- ${placeholder('data, scale or platform limits')}`,
  ].join('\n');
}

const day = (iso: string): string => new Date(iso).toISOString().slice(0, 10);

function eventBody(facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): string {
  const { startsAt, endsAt } = pack.event;
  const start = startsAt && Number.isFinite(Date.parse(startsAt)) ? day(startsAt) : placeholder('start date');
  const end = endsAt && Number.isFinite(Date.parse(endsAt)) ? day(endsAt) : placeholder('end date');
  const lines: string[] = [`Work in this repository was done between ${start} and ${end}${startsAt && endsAt ? ' (YYYY-MM-DD)' : ''}.`, ''];
  const ew = facts.eventWindow;
  if ((ew.commitsBeforeWindow ?? 0) > 0) lines.push(`- Pre-existing work: ${placeholder('what existed before the event')}`);
  if (ew.firstCommitAt && ew.lastCommitAt) {
    const n = snapshot.commits.length;
    lines.push(
      `- Commit history: ${day(ew.firstCommitAt)} to ${day(ew.lastCommitAt)} (${n} commit${n === 1 ? '' : 's'} checked${snapshot.truncated.commits ? '; older history not checked' : ''}).`,
    );
  }
  while (lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}
