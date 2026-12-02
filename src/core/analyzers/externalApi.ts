import type { AnalyzerFn, ExternalApiFact, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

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
  'replicate': 'api.replicate.com', 'mongodb': 'mongodb.net', 'pymongo': 'mongodb.net', '@vercel/ai': 'vercel.com', 'ai': 'vercel.com',
};
/** Hosts never reported (local, docs, schema URLs). */
export const IGNORED_HOSTS_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|example\.(com|org)|www\.w3\.org|schemas?\..*|json-schema\.org)$/i;

/**
 * Extract external API usage from fetched source files (skip *.md, tests/fixtures).
 * Group by (host ?? `dynamic:${via}`, via, sdk): one fact with all refs. Strip query strings from URLs. Sort by refs desc then host.
 * TODO(sonnet): implement.
 */
export function extractExternalApiCalls(snapshot: RepoSnapshot): ExternalApiFact[] {
  return notImplemented(`extractExternalApiCalls(${snapshot.repo.repo})`);
}

/**
 * Check ("external services are disclosed"). Informational in packs.
 * - pass: no external calls, or every non-null host (or its SDK name) is mentioned in allDocsText.
 * - warn: some hosts/SDKs never mentioned (list them).
 * Evidence: one per fact (first ref).
 * TODO(sonnet): implement.
 */
export const checkExternalApi: AnalyzerFn = (ctx) => notImplemented(`checkExternalApi(${ctx.rule.id})`);
