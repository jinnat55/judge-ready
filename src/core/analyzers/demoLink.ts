import type { AnalyzerFn, DemoLink, ReadmeSection, RepoSnapshot } from '../types';
import { findReadmePath } from './readme';
import { redactSecrets } from './secrets';
import { outcome, param, snippet } from './util';

/** Hosts classified as video. */
export const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'vimeo.com', 'loom.com', 'drive.google.com', 'streamable.com', 'wistia.com', 'bilibili.com'] as const;
/** Hosts classified as live demo deployments. */
export const LIVE_DEMO_HOSTS_RE = /(\.vercel\.app|\.netlify\.app|\.github\.io|\.pages\.dev|\.onrender\.com|\.fly\.dev|\.herokuapp\.com|\.streamlit\.app|\.hf\.space|huggingface\.co\/spaces|\.replit\.app|\.web\.app|\.firebaseapp\.com|\.surge\.sh|\.railway\.app|\.up\.railway\.app|\.glitch\.me)/i;
/** Headings/link text that indicate a demo. */
export const DEMO_TEXT_RE = /\b(demo|live|try it|video|walkthrough|watch|deployed|website|app link|preview)\b/i;

/**
 * Find demo links:
 *  - Every http(s) URL in README (markdown links, autolinks, bare URLs, <a href>, image-link badges).
 *    Classify: VIDEO_HOSTS -> 'video'; devpost.com -> 'devpost'; docs.google.com/presentation|slides.com|canva.com -> 'slides';
 *    LIVE_DEMO_HOSTS_RE -> 'live-demo'; any other URL whose link text or section heading matches DEMO_TEXT_RE -> 'live-demo';
 *    else ignore (do NOT return generic links like npm docs or shields.io badges' image URLs).
 *  - snapshot.homepage if set -> classified the same way (default 'live-demo'), foundIn 'repo-homepage'.
 * De-duplicate by normalised URL (strip trailing '/', 'www.'). Order: video, live-demo, devpost, slides, other.
 */
export function extractDemoLinks(snapshot: RepoSnapshot, readmeSections: readonly ReadmeSection[]): DemoLink[] {
  const found: DemoLink[] = [];
  const seen = new Set<string>();
  const push = (link: DemoLink): void => {
    const key = normaliseUrl(link.url);
    if (seen.has(key)) return;
    seen.add(key);
    found.push(link);
  };

  const readmePath = findReadmePath(snapshot);
  const text = readmePath ? snapshot.files[readmePath] ?? '' : '';
  if (readmePath && text) {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    let fence: string | null = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] as string;
      const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (f) {
        const marker = (f[1] as string)[0] as string;
        if (fence === null) fence = marker;
        else if (fence === marker) fence = null;
        continue;
      }
      if (fence !== null) continue;
      const heading = [...readmeSections].reverse().find((s) => s.level > 0 && s.startLine <= i + 1)?.heading ?? '';
      for (const { url, label } of linksInLine(line)) {
        const kind = classify(url, `${label} ${heading}`);
        if (!kind) continue;
        const host = hostOf(url);
        if (!host) continue;
        push({ url: cleanUrl(url), kind, host, foundIn: { path: readmePath, line: i + 1, snippet: snippet(redactSecrets(line), 160) } });
      }
    }
  }

  if (snapshot.homepage) {
    const host = hostOf(snapshot.homepage);
    if (host && !IGNORED_HOSTS.test(host)) {
      const kind = classify(snapshot.homepage, '') ?? 'live-demo';
      push({ url: cleanUrl(snapshot.homepage), kind, host, foundIn: 'repo-homepage' });
    }
  }

  const order: Record<DemoLink['kind'], number> = { video: 0, 'live-demo': 1, devpost: 2, slides: 3, other: 4 };
  return found.map((l, i) => ({ l, i })).sort((a, b) => order[a.l.kind] - order[b.l.kind] || a.i - b.i).map((x) => x.l);
}

const IGNORED_HOSTS = /^(github\.com|gitlab\.com|bitbucket\.org|npmjs\.com|img\.shields\.io|shields\.io|badge\.fury\.io|pypi\.org|opensource\.org|localhost|127\.0\.0\.1|example\.com|creativecommons\.org|choosealicense\.com)$/i;
const IMAGE_URL_RE = /\.(png|jpe?g|gif|svg|webp|ico|md|json|txt)(\?.*)?$/i;

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function cleanUrl(url: string): string {
  return url.replace(/[.,;:!?'")\]>]+$/, '');
}

function normaliseUrl(url: string): string {
  return cleanUrl(url).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase();
}

function classify(rawUrl: string, context: string): DemoLink['kind'] | null {
  const url = cleanUrl(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(parsed.protocol)) return null;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (VIDEO_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return 'video';
  if (host === 'devpost.com' || host.endsWith('.devpost.com')) return 'devpost';
  if ((host === 'docs.google.com' && /^\/(presentation|slides)/.test(parsed.pathname)) || host === 'slides.com' || host.endsWith('.slides.com') || host === 'canva.com' || host.endsWith('.canva.com')) return 'slides';
  if (LIVE_DEMO_HOSTS_RE.test(host + parsed.pathname) && !/^github\.com$/.test(host)) return 'live-demo';
  if (IGNORED_HOSTS.test(host) || IMAGE_URL_RE.test(parsed.pathname)) return null;
  if (DEMO_TEXT_RE.test(context)) return 'live-demo';
  return null;
}

/** All http(s) links on one markdown line with their link text. Image URLs are never returned. */
function linksInLine(line: string): Array<{ url: string; label: string }> {
  const out: Array<{ url: string; label: string }> = [];
  let rest = line.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  rest = rest.replace(/<img\b[^>]*>/gi, ' ');
  rest = rest.replace(/\[([^\]]*)\]\(\s*<?(https?:\/\/[^\s)>]+)>?[^)]*\)/g, (_m, label: string, url: string) => {
    out.push({ url, label });
    return ' ';
  });
  rest = rest.replace(/<a\b[^>]*\bhref\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, url: string, label: string) => {
    out.push({ url, label: label.replace(/<[^>]+>/g, ' ') });
    return ' ';
  });
  for (const m of rest.matchAll(/https?:\/\/[^\s<>"'`)\]]+/g)) out.push({ url: m[0], label: m[0] });
  return out;
}

/**
 * Rule check. params: { requireVideo?: boolean (default false) }.
 * - requireVideo: pass if >= 1 'video'; warn if only live-demo/devpost; fail if none.
 * - else: pass if >= 1 'video' or 'live-demo'; warn if only devpost/slides; fail if none.
 * Note in message that links are not opened or verified (no network calls to third-party hosts).
 * Evidence: up to 3 links (url set).
 */
export const checkDemoLink: AnalyzerFn = (ctx) => {
  const links = ctx.facts.demoLinks;
  const requireVideo = param<boolean>(ctx.rule.params, 'requireVideo', false);
  const note = ' Links are not opened or verified here; click them yourself before submitting.';
  const evidence = links.slice(0, 3).map((l) => ({ label: `${l.kind}: ${l.host}`, url: l.url}));
  const has = (...kinds: DemoLink['kind'][]): boolean => links.some((l) => kinds.includes(l.kind));
  if (links.length === 0) {
    return outcome.fail(
      `No demo link found in the README or the repository homepage field. Add ${requireVideo ? 'a demo video' : 'a video or live demo'} link near the top of the README.${note}`,
    );
  }
  if (requireVideo) {
    if (has('video')) return outcome.pass(`A demo video link was found.${note}`, evidence);
    return outcome.warn(`A live demo or Devpost link was found, but no demo video link, which this hackathon asks for.${note}`, evidence);
  }
  if (has('video', 'live-demo')) return outcome.pass(`A demo link was found (${links.find((l) => l.kind === 'video' || l.kind === 'live-demo')?.host ?? ''}).${note}`, evidence);
  return outcome.warn(`Only a Devpost or slides link was found. Judges also want a video or live demo.${note}`, evidence);
};
