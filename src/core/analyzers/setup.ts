import type { AnalyzerFn, ReadmeSection, RepoSnapshot, RunCommand } from '../types';
import { notImplemented } from '../errors';

/** Headings that introduce setup/run instructions. */
export const SETUP_HEADING_RE =
  /\b(setup|set up|install(ation|ing)?|getting started|quick ?start|run(ning)?( locally| it)?|usage|how to (run|use|build)|build(ing)?|local development|development|requirements|prerequisites)\b/i;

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
 * TODO(sonnet): implement.
 */
export function extractRunCommands(snapshot: RepoSnapshot, readmeSections: readonly ReadmeSection[]): RunCommand[] {
  return notImplemented(`extractRunCommands(${snapshot.repo.repo}, ${readmeSections.length})`);
}

/**
 * Rule check ("README has setup/run steps").
 * - pass: a README section matching SETUP_HEADING_RE contains at least one command (RUN_COMMAND_RE) in code
 *         OR a numbered list (>= 2 items).
 * - warn: run commands exist only outside the README (package scripts, Makefile...), OR a setup heading exists with no command/list.
 * - fail: no README or no setup heading and no commands anywhere.
 * Evidence: the setup section; up to 3 commands.
 * TODO(sonnet): implement.
 */
export const checkSetup: AnalyzerFn = (ctx) => notImplemented(`checkSetup(${ctx.rule.id})`);
