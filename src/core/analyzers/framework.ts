import type { AnalyzerFn, FrameworkCategory, FrameworkInfo, PackageManager, RepoSnapshot, Dependency } from '../types';
import { notImplemented } from '../errors';

/**
 * Dependency/file signals -> framework. FINAL data; first matching entry in this order defines `primary`
 * among non-build-tool categories (so meta-frameworks precede their base library).
 */
export const FRAMEWORK_SIGNALS: ReadonlyArray<{ name: string; category: FrameworkCategory; deps?: string[]; files?: RegExp }> = [
  { name: 'Next.js', category: 'fullstack', deps: ['next'], files: /^next\.config\.(js|mjs|ts)$/ },
  { name: 'Nuxt', category: 'fullstack', deps: ['nuxt'] },
  { name: 'SvelteKit', category: 'fullstack', deps: ['@sveltejs/kit'] },
  { name: 'Remix', category: 'fullstack', deps: ['@remix-run/react', '@react-router/dev'] },
  { name: 'Astro', category: 'frontend', deps: ['astro'] },
  { name: 'Expo', category: 'mobile', deps: ['expo'] },
  { name: 'React Native', category: 'mobile', deps: ['react-native'] },
  { name: 'Electron', category: 'other', deps: ['electron'] },
  { name: 'React', category: 'frontend', deps: ['react'] },
  { name: 'Vue', category: 'frontend', deps: ['vue'] },
  { name: 'Svelte', category: 'frontend', deps: ['svelte'] },
  { name: 'Angular', category: 'frontend', deps: ['@angular/core'] },
  { name: 'Solid', category: 'frontend', deps: ['solid-js'] },
  { name: 'Express', category: 'backend', deps: ['express'] },
  { name: 'Fastify', category: 'backend', deps: ['fastify'] },
  { name: 'Hono', category: 'backend', deps: ['hono'] },
  { name: 'NestJS', category: 'backend', deps: ['@nestjs/core'] },
  { name: 'Streamlit', category: 'ml', deps: ['streamlit'] },
  { name: 'Gradio', category: 'ml', deps: ['gradio'] },
  { name: 'Django', category: 'backend', deps: ['django'] },
  { name: 'FastAPI', category: 'backend', deps: ['fastapi'] },
  { name: 'Flask', category: 'backend', deps: ['flask'] },
  { name: 'PyTorch', category: 'ml', deps: ['torch'] },
  { name: 'TensorFlow', category: 'ml', deps: ['tensorflow'] },
  { name: 'scikit-learn', category: 'ml', deps: ['scikit-learn'] },
  { name: 'LangChain', category: 'ml', deps: ['langchain', '@langchain/core'] },
  { name: 'Flutter', category: 'mobile', files: /^pubspec\.yaml$/ },
  { name: 'Vite', category: 'build-tool', deps: ['vite'], files: /^vite\.config\.(js|mjs|ts|mts)$/ },
  { name: 'Webpack', category: 'build-tool', deps: ['webpack'] },
  { name: 'Parcel', category: 'build-tool', deps: ['parcel'] },
  { name: 'esbuild', category: 'build-tool', deps: ['esbuild'] },
  { name: 'Turborepo', category: 'build-tool', deps: ['turbo'] },
];

/** Lockfile / manifest -> package manager. Order = output order. */
export const PACKAGE_MANAGER_FILES: ReadonlyArray<{ pm: PackageManager; file: RegExp }> = [
  { pm: 'pnpm', file: /(^|\/)pnpm-lock\.yaml$/ },
  { pm: 'yarn', file: /(^|\/)yarn\.lock$/ },
  { pm: 'bun', file: /(^|\/)bun\.lockb?$/ },
  { pm: 'npm', file: /(^|\/)package-lock\.json$/ },
  { pm: 'poetry', file: /(^|\/)poetry\.lock$/ },
  { pm: 'uv', file: /(^|\/)uv\.lock$/ },
  { pm: 'pipenv', file: /(^|\/)Pipfile(\.lock)?$/ },
  { pm: 'pip', file: /(^|\/)requirements[\w.-]*\.txt$/ },
  { pm: 'conda', file: /(^|\/)environment\.ya?ml$/ },
];

/**
 * Detect frameworks from dependencies (dev included) + tree file names. primary = first non-build-tool match
 * in FRAMEWORK_SIGNALS order; buildTool = first build-tool match. Evidence = manifestPath / matching file.
 * TODO(sonnet): implement.
 */
export function extractFramework(snapshot: RepoSnapshot, dependencies: readonly Dependency[]): FrameworkInfo {
  return notImplemented(`extractFramework(${snapshot.repo.repo}, ${dependencies.length})`);
}

/**
 * Package managers from PACKAGE_MANAGER_FILES over the tree. If package.json exists with no lockfile -> 'npm'.
 * If pyproject.toml exists with [tool.poetry] -> 'poetry'. De-duplicated.
 * TODO(sonnet): implement.
 */
export function extractPackageManagers(snapshot: RepoSnapshot): PackageManager[] {
  return notImplemented(`extractPackageManagers(${snapshot.repo.repo})`);
}

/**
 * Check ("tech stack is stated").
 * - pass: primary framework detected and named in README.
 * - warn: detected but not named in README.
 * - unknown: nothing detected.
 * TODO(sonnet): implement.
 */
export const checkFramework: AnalyzerFn = (ctx) => notImplemented(`checkFramework(${ctx.rule.id})`);
