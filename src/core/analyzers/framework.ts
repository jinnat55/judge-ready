import type { AnalyzerFn, Dependency, FileRef, FrameworkCategory, FrameworkFact, FrameworkInfo, PackageManager, RepoSnapshot } from '../types';
import { EXCLUDED_DIRS } from '../github/selectKeyFiles';
import { mentionsName, parseTomlLite } from './thirdParty';
import { outcome, readmeText } from './util';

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
 */
export function extractFramework(snapshot: RepoSnapshot, dependencies: readonly Dependency[]): FrameworkInfo {
  const treePaths = livePaths(snapshot);
  const all: FrameworkFact[] = [];
  for (const sig of FRAMEWORK_SIGNALS) {
    const evidence: FileRef[] = [];
    if (sig.deps) {
      for (const d of dependencies) {
        if (sig.deps.includes(d.name) && !evidence.some((e) => e.path === d.manifestPath)) evidence.push({ path: d.manifestPath });
      }
    }
    if (sig.files) {
      const re = sig.files;
      for (const p of treePaths) {
        const parts = p.split('/');
        const base = parts[parts.length - 1] as string;
        if ((re.test(p) || (parts.length <= 3 && re.test(base))) && !evidence.some((e) => e.path === p)) evidence.push({ path: p });
      }
    }
    if (evidence.length > 0) all.push({ name: sig.name, category: sig.category, evidence: evidence.slice(0, 5) });
  }
  const primary = all.find((f) => f.category !== 'build-tool') ?? null;
  const buildTool = all.find((f) => f.category === 'build-tool') ?? null;
  return { primary, buildTool, all };
}

function livePaths(snapshot: RepoSnapshot): string[] {
  const paths = new Set<string>();
  for (const e of snapshot.tree) if (e.type === 'blob') paths.add(e.path);
  for (const p of Object.keys(snapshot.files)) paths.add(p);
  return [...paths].filter((p) => !p.split('/').slice(0, -1).some((s) => EXCLUDED_DIRS.includes(s)));
}

/**
 * Package managers from PACKAGE_MANAGER_FILES over the tree. If package.json exists with no lockfile -> 'npm'.
 * If pyproject.toml exists with [tool.poetry] -> 'poetry'. De-duplicated.
 */
export function extractPackageManagers(snapshot: RepoSnapshot): PackageManager[] {
  const paths = livePaths(snapshot);
  const found = new Set<PackageManager>();
  for (const { pm, file } of PACKAGE_MANAGER_FILES) {
    if (paths.some((p) => file.test(p))) found.add(pm);
  }
  const hasPackageJson = paths.some((p) => /(^|\/)package\.json$/.test(p));
  if (hasPackageJson && !['pnpm', 'yarn', 'bun', 'npm'].some((pm) => found.has(pm as PackageManager))) found.add('npm');
  const pyproject = snapshot.files['pyproject.toml'];
  if (pyproject) {
    const toml = parseTomlLite(pyproject);
    if (Object.keys(toml).some((t) => t === 'tool.poetry' || t.startsWith('tool.poetry.'))) found.add('poetry');
  }
  return PACKAGE_MANAGER_FILES.map((x) => x.pm).filter((pm, i, a) => a.indexOf(pm) === i && found.has(pm));
}

/**
 * Check ("tech stack is stated").
 * - pass: primary framework detected and named in README.
 * - warn: detected but not named in README.
 * - unknown: nothing detected.
 */
export const checkFramework: AnalyzerFn = (ctx) => {
  const { facts, snapshot } = ctx;
  const subject = facts.framework.primary ?? facts.framework.buildTool;
  if (!subject) {
    return outcome.unknown('No known framework was detected from the manifests that were read, so this cannot be checked.');
  }
  const evidence = subject.evidence.map((e) => ({ label: e.path, path: e.path }));
  const text = readmeText(snapshot, facts);
  if (text && mentionsName(text, subject.name)) {
    return outcome.pass(`${subject.name} is detected and named in the README.`, evidence);
  }
  return outcome.warn(`${subject.name} is detected in the repository, but the README does not name it. Say what the project is built with.`, evidence);
};
