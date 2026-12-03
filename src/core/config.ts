/**
 * Tunable limits and fixed strings. FINAL values for MVP; change only with a note in ARCHITECTURE.md.
 */

/** Default repo for the "Check this repo" button. */
export const SELF_REPO_URL = 'https://github.com/jinnat55/judge-ready';

export const GITHUB_API = 'https://api.github.com';
export const GITHUB_RAW = 'https://raw.githubusercontent.com';
export const GITHUB_WEB = 'https://github.com';

/** Max key files fetched via raw.githubusercontent.com per scan. */
export const MAX_FILES = 25;
/** Skip any single file larger than this (bytes, from tree size). */
export const MAX_FILE_BYTES = 200_000;
/** Stop fetching once stored text reaches this total (bytes). */
export const MAX_TOTAL_BYTES = 1_500_000;
/** Keep at most this many tree entries in the snapshot. */
export const MAX_TREE_ENTRIES = 5_000;
/** Parallel raw fetches. */
export const FETCH_CONCURRENCY = 5;
/** Per-request timeout (ms). */
export const FETCH_TIMEOUT_MS = 15_000;
/** Commits requested (single request). */
export const COMMITS_PER_PAGE = 100;

/** In-memory cache key prefix. Full key: `${CACHE_PREFIX}${owner}/${repo}@${sha}` (owner/repo lowercased). */
export const CACHE_PREFIX = 'jr:snapshot:v1:';
/** Max age for a cached snapshot (ms). Older entries are ignored and removed. */
export const CACHE_MAX_AGE_MS = 60 * 60 * 1000;

/** Drill sizing. */
export const DRILL_MAX_QUESTIONS = 10;
export const DRILL_MIN_QUESTIONS = 5;
/** Default seed so the same repo@sha always yields the same drill (seed = hash(`${owner}/${repo}@${sha}`)). */
export const DRILL_SEED_SALT = 'judge-ready-drill-v1';

/** Must be shown verbatim wherever AI-signal results are displayed. */
export const NO_AI_SIGNAL_DISCLAIMER = 'No AI signal found does not prove no AI was used.';

/** Placeholder format used by the disclosure draft. `hint` must not contain "]]". */
export const placeholder = (hint: string): string => `[[FILL IN: ${hint}]]`;

/** Limitations shown honestly in the product (Results footer + About dialog). Keep in sync with ARCHITECTURE.md. */
export const PRODUCT_LIMITATIONS: readonly string[] = [
  'AI-use detection only looks at visible signals (commit trailers, bot authors, generated-by footers, AI config files, README mentions). ' +
    NO_AI_SIGNAL_DISCLAIMER,
  'The comprehension drill is deterministic and generated from repository facts; for very small repositories it may be short or simple.',
  'The unauthenticated GitHub REST API limit is 60 requests per hour per IP address; GitHub\'s secondary limits may differ. A scan uses about 3 API requests; an optional token raises the limit and is kept in memory only.',
  'Only public GitHub repositories can be checked. At most 25 key files are read, so a large repository is checked partially.',
  'Secret scanning uses patterns on the files that were read; it can miss secrets and can flag test values. Values are always masked.',
  'A custom rule pack is your own JSON: Judge-Ready checks its format but not whether its rules match the official ones. Results made with it are labelled as unverified.',
  'Judge-Ready is not affiliated with any hackathon and is not a guarantee of eligibility. Always read the official rules.',
];
