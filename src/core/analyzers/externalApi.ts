import type { AnalyzerFn, Evidence, ExternalApiFact, FileRef, RepoSnapshot } from '../types';
import { isTestOrFixturePath } from '../github/selectKeyFiles';
import { redactSecrets } from './secrets';
import { mentionsName } from './thirdParty';
import { allDocsText, lineAt, outcome, snippet } from './util';

/** Call-site patterns. Group 1 (if present) = literal URL. */
export const HTTP_CALL_PATTERNS: ReadonlyArray<{ via: ExternalApiFact['via']; pattern: RegExp }> = [
  { via: 'fetch', pattern: /\bfetch\(\s*[`'"](https?:\/\/[^`'"\s]+)/g },
  { via: 'axios', pattern: /\baxios(?:\.(?:get|post|put|patch|delete|request))?\(\s*[`'"](https?:\/\/[^`'"\s]+)/g },
  { via: 'requests', pattern: /\brequests\.(?:get|post|put|patch|delete|request)\(\s*f?['"](https?:\/\/[^'"\s]+)/g },
  { via: 'httpx', pattern: /\bhttpx\.(?:get|post|put|patch|delete|AsyncClient|Client)\(\s*f?['"]?(https?:\/\/[^'"\s)]+)?/g },
  { via: 'aiohttp', pattern: /\bsession\.(?:get|post)\(\s*f?['"](https?:\/\/[^'"\s]+)/g },
  { via: 'urllib', pattern: /\burllib\.request\.urlopen\(\s*f?['"](https?:\/\/[^'"\s]+)/g },
  { via: 'websocket', pattern: /\bnew WebSocket\(\s*[`'"](wss?:\/\/[^`'"\s]+)/g },
];
/** Calls with a dynamic URL (fetch(url), axios.get(endpoint)) -> host null, via as matched. */
export const DYNAMIC_CALL_RE = /\b(fetch|axios\.(?:get|post|put|patch|delete))\(\s*[A-Za-z_$][\w$.]*/g;
/** SDK imports -> ExternalApiFact{via:'sdk', sdk, host}. Key = import specifier (npm) or module (py). */
export const SDK_HOSTS: Readonly<Record<string, string>> = {
  'openai': 'api.openai.com', '@anthropic-ai/sdk': 'api.anthropic.com', 'anthropic': 'api.anthropic.com',
  '@google/generative-ai': 'generativelanguage.googleapis.com', '@google/genai': 'generativelanguage.googleapis.com',
  'google.generativeai': 'generativelanguage.googleapis.com', 'google.genai': 'generativelanguage.googleapis.com',
  'firebase': 'firebaseio.com', 'firebase/app': 'firebaseio.com', '@supabase/supabase-js': 'supabase.co', 'supabase': 'supabase.co',
  'stripe': 'api.stripe.com', 'twilio': 'api.twilio.com', '@huggingface/inference': 'api-inference.huggingface.co',
  'huggingface_hub': 'huggingface.co', 'groq-sdk': 'api.groq.com', 'groq': 'api.groq.com', 'cohere': 'api.cohere.ai',
  'replicate': 'api.replicate.com', 'mongodb': 'mongodb.net', 'pymongo': 'mongodb.net',
  // Not listed on purpose: the Vercel AI SDK ('ai', '@ai-sdk/*') calls whichever model provider is configured, not vercel.com.
};
/** Hosts never reported (local, docs, schema URLs). */
export const IGNORED_HOSTS_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|example\.(com|org)|www\.w3\.org|schemas?\..*|json-schema\.org)$/i;

/**
 * Extract external API usage from fetched source files (skip *.md, tests/fixtures).
 * Group by (host ?? `dynamic:${via}`, via, sdk): one fact with all refs. Strip query strings from URLs. Sort by refs desc then host.
 */
export function extractExternalApiCalls(snapshot: RepoSnapshot): ExternalApiFact[] {
  const groups = new Map<string, ExternalApiFact>();
  const paths = Object.keys(snapshot.files).sort();
  const add = (host: string | null, url: string | null, via: ExternalApiFact['via'], sdk: string | undefined, ref: FileRef): void => {
    const key = `${host ?? `dynamic:${via}`}|${via}|${sdk ?? ''}`;
    const existing = groups.get(key);
    if (existing) {
      if (existing.refs.length < 20 && !existing.refs.some((r) => r.path === ref.path && r.line === ref.line)) existing.refs.push(ref);
      return;
    }
    groups.set(key, { host, url, via, ...(sdk ? { sdk } : {}), refs: [ref] });
  };

  for (const path of paths) {
    if (!CODE_FILE_RE.test(path) || isTestOrFixturePath(path)) continue;
    const text = snapshot.files[path] ?? '';
    const lines = text.split('\n');
    const refAt = (index: number): FileRef => {
      const line = lineAt(text, index);
      return { path, line, snippet: snippet(redactSecrets(lines[line - 1] ?? ''), 160) };
    };

    for (const { via, pattern } of HTTP_CALL_PATTERNS) {
      for (const m of text.matchAll(new RegExp(pattern.source, pattern.flags))) {
        const raw = m[1];
        if (!raw) {
          add(null, null, via, undefined, refAt(m.index ?? 0));
          continue;
        }
        const parsed = parseLiteralUrl(raw);
        if (parsed === 'ignored') continue;
        if (parsed === null) add(null, null, via, undefined, refAt(m.index ?? 0));
        else add(parsed.host, parsed.url, via, undefined, refAt(m.index ?? 0));
      }
    }
    for (const m of text.matchAll(new RegExp(DYNAMIC_CALL_RE.source, DYNAMIC_CALL_RE.flags))) {
      const via: ExternalApiFact['via'] = (m[1] as string).startsWith('axios') ? 'axios' : 'fetch';
      add(null, null, via, undefined, refAt(m.index ?? 0));
    }

    const isPy = /\.py$/i.test(path);
    const specs: Array<{ spec: string; index: number }> = [];
    if (isPy) {
      for (const m of text.matchAll(/^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import\b|import[ \t]+([\w.]+(?:[ \t]*,[ \t]*[\w.]+)*))/gm)) {
        if (m[1]) specs.push({ spec: m[1], index: m.index ?? 0 });
        else for (const part of (m[2] as string).split(',')) specs.push({ spec: part.trim(), index: m.index ?? 0 });
      }
    } else if (!/\.ipynb$/i.test(path)) {
      for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)) specs.push({ spec: m[1] as string, index: m.index ?? 0 });
    }
    for (const { spec, index } of specs) {
      const key = Object.keys(SDK_HOSTS).find((k) => {
        if (isPy && k === 'ai') return false;
        const sep = isPy ? '.' : '/';
        return spec === k || spec.startsWith(`${k}${sep}`);
      });
      if (key) add(SDK_HOSTS[key] as string, null, 'sdk', key, refAt(index));
    }
  }

  return [...groups.values()].sort(
    (a, b) => b.refs.length - a.refs.length || (a.host ?? '~') .localeCompare(b.host ?? '~') || a.via.localeCompare(b.via),
  );
}

const CODE_FILE_RE = /\.(js|jsx|mjs|cjs|ts|tsx|vue|svelte|astro|html|py|ipynb|rb|go|rs|java|kt|swift|php|cs|dart|sh)$/i;

/** Literal URL -> { host, url without query/fragment }; null when the host itself is dynamic; 'ignored' for local/schema hosts. */
function parseLiteralUrl(raw: string): { host: string; url: string } | null | 'ignored' {
  const noQuery = raw.split(/[?#]/)[0] as string;
  const authority = /^[a-z]+:\/\/([^/]*)/i.exec(noQuery)?.[1] ?? '';
  if (authority.includes('$') || authority.includes('{')) return null;
  const cut = noQuery.indexOf('${');
  const url = (cut === -1 ? noQuery : noQuery.slice(0, cut)).replace(/[.,;)]+$/, '');
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (IGNORED_HOSTS_RE.test(host)) return 'ignored';
  return { host, url };
}

const HOST_ALIASES: Readonly<Record<string, readonly string[]>> = {
  'generativelanguage.googleapis.com': ['Gemini', 'Google AI'],
  'firebaseio.com': ['Firebase'],
  'api.anthropic.com': ['Claude', 'Anthropic'],
  'api-inference.huggingface.co': ['Hugging Face'],
  'huggingface.co': ['Hugging Face'],
  'mongodb.net': ['MongoDB'],
};

function hostMentioned(docs: string, f: ExternalApiFact): boolean {
  if (!f.host) return true;
  if (docs.toLowerCase().includes(f.host)) return true;
  if (f.sdk && mentionsName(docs, f.sdk)) return true;
  const labels = f.host.split('.');
  const core = labels.length >= 2 ? (labels[labels.length - 2] as string) : f.host;
  if (core.length >= 4 && mentionsName(docs, core)) return true;
  return (HOST_ALIASES[f.host] ?? []).some((a) => mentionsName(docs, a));
}

/**
 * Check ("external services are disclosed"). Informational in packs.
 * - pass: no external calls, or every non-null host (or its SDK name) is mentioned in the docs.
 * - warn: some hosts/SDKs never mentioned (list them).
 */
export const checkExternalApi: AnalyzerFn = (ctx) => {
  const calls = ctx.facts.externalApiCalls;
  const known = calls.filter((c) => c.host !== null);
  const dynamic = calls.filter((c) => c.host === null);
  if (calls.length === 0) return outcome.pass('No calls to external services were found in the code that was read.');
  const docs = allDocsText(ctx.snapshot);
  const missing = uniqueByHost(known.filter((c) => !hostMentioned(docs, c)));
  const knownHosts = new Set(known.map((c) => c.host)).size;
  const toEvidence = (c: ExternalApiFact): Evidence => ({
    label: `${c.sdk ? `${c.sdk} SDK` : c.host ?? 'dynamic URL'} via ${c.via}`,
    path: c.refs[0]?.path,
    line: c.refs[0]?.line,
    snippet: c.refs[0]?.snippet,
  });
  const dynNote = dynamic.length > 0 ? ` ${dynamic.length} call${dynamic.length === 1 ? ' uses a' : 's use'} dynamic URL${dynamic.length === 1 ? '' : 's'} and could not be matched to a service.` : '';
  if (missing.length === 0) {
    return outcome.pass(`${knownHosts} external service${knownHosts === 1 ? ' is' : 's are'} named in the README or docs.${dynNote}`, calls.slice(0, 10).map(toEvidence));
  }
  const names = missing.slice(0, 5).map((c) => c.host).join(', ');
  return outcome.warn(
    `The code calls external services that the README does not mention: ${names}${missing.length > 5 ? ', ...' : ''}. Judges should know what leaves your app.${dynNote}`,
    missing.slice(0, 10).map(toEvidence),
  );
};

/** One entry per host (a fetch to api.openai.com and the openai SDK are the same service). */
function uniqueByHost(calls: ExternalApiFact[]): ExternalApiFact[] {
  const seen = new Set<string>();
  return calls.filter((c) => {
    const k = c.host ?? '';
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
