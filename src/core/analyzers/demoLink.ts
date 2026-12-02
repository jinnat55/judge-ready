import type { AnalyzerFn, DemoLink, ReadmeSection, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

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
 * TODO(sonnet): implement.
 */
export function extractDemoLinks(snapshot: RepoSnapshot, readmeSections: readonly ReadmeSection[]): DemoLink[] {
  return notImplemented(`extractDemoLinks(${snapshot.repo.repo}, ${readmeSections.length})`);
}

/**
 * Rule check. params: { requireVideo?: boolean (default false) }.
 * - requireVideo: pass if >= 1 'video'; warn if only live-demo/devpost; fail if none.
 * - else: pass if >= 1 'video' or 'live-demo'; warn if only devpost/slides; fail if none.
 * Note in message that links are not opened or verified (no network calls to third-party hosts).
 * Evidence: up to 3 links (url set).
 * TODO(sonnet): implement.
 */
export const checkDemoLink: AnalyzerFn = (ctx) => notImplemented(`checkDemoLink(${ctx.rule.id})`);
