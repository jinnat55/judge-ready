import type { AnalyzerFn, EntryPointFact, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

/**
 * Detect entry points (deterministic, highest confidence first, de-duplicated by path):
 *  high:   index.html -> its <script type="module" src="..."> target (resolve leading '/' to repo root) [kind js-main, reason
 *          'Referenced by <script> in index.html'] AND index.html itself [kind html];
 *          package.json "main"/"module" if the file exists in tree [package-main];
 *          package.json scripts.start "node <file>" / "ts-node <file>" / "tsx <file>" target [package-script];
 *          Python file containing `if __name__ == "__main__"` among main.py/app.py/manage.py/streamlit_app.py [python-main];
 *          Dockerfile CMD/ENTRYPOINT that names a file in tree [dockerfile].
 *  medium: conventional names present in tree: src/main.(ts|tsx|js|jsx), src/index.*, app/page.*, pages/index.*, server.*,
 *          index.js, main.py, app.py (no __main__ guard; Flask/FastAPI app object counts as high).
 *  low:    single root *.ipynb [notebook]; single root source file.
 * Monorepos: also look inside dirs of fetched nested package.json files.
 * TODO(sonnet): implement.
 */
export function extractEntryPoints(snapshot: RepoSnapshot): EntryPointFact[] {
  return notImplemented(`extractEntryPoints(${snapshot.repo.repo})`);
}

/**
 * Check ("a judge can find where the app starts").
 * - pass: >= 1 high-confidence entry point AND README mentions its path or a run command exists.
 * - warn: only medium/low entry points, or high but README never points to it.
 * - unknown: none detected (message suggests naming the entry file in README).
 * TODO(sonnet): implement.
 */
export const checkEntryPoint: AnalyzerFn = (ctx) => notImplemented(`checkEntryPoint(${ctx.rule.id})`);
