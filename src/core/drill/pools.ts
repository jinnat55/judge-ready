import type { QuestionCategory } from '../types';

/**
 * Generic distractor pools used when a repo does not have 3 own alternative facts. FINAL data.
 * Rule: a distractor must never equal (case-insensitive) the correct answer or another option.
 */
export const GENERIC_POOLS: Readonly<Record<QuestionCategory, readonly string[]>> = {
  'entry-point': ['src/index.js', 'src/main.tsx', 'app.py', 'main.py', 'server.js', 'index.html', 'src/App.tsx', 'pages/index.tsx', 'app/page.tsx', 'manage.py', 'cmd/main.go'],
  'framework': ['React', 'Vue', 'Svelte', 'Next.js', 'Angular', 'Flask', 'FastAPI', 'Django', 'Express', 'Streamlit', 'Gradio'],
  'build-tool': ['Vite', 'Webpack', 'Parcel', 'esbuild', 'Turborepo', 'Rollup', 'No build step'],
  'dependency-purpose': ['axios', 'lodash', 'zod', 'dayjs', 'react-router-dom', 'express', 'requests', 'pandas', 'numpy', 'chart.js', 'three', 'tailwindcss'],
  'env-vars': ['DATABASE_URL', 'OPENAI_API_KEY', 'VITE_API_URL', 'SECRET_KEY', 'NEXT_PUBLIC_SITE_URL', 'STRIPE_SECRET_KEY', 'GOOGLE_API_KEY', 'MONGODB_URI', 'JWT_SECRET'],
  'external-api': ['api.openai.com', 'api.github.com', 'maps.googleapis.com', 'api.stripe.com', 'api.openweathermap.org', 'firebaseio.com', 'supabase.co', 'api.anthropic.com', 'No external API'],
  'secrets-source': ['Hard-coded in the source file', 'From a committed config.json', 'From browser localStorage', 'From URL query parameters', 'From environment variables'],
  'run-command': ['npm run dev', 'npm start', 'yarn dev', 'pnpm dev', 'python app.py', 'python main.py', 'streamlit run app.py', 'flask run', 'docker compose up', 'make run'],
  'license': ['MIT', 'Apache-2.0', 'GPL-3.0', 'BSD-3-Clause', 'No license', 'ISC', 'MPL-2.0'],
  'package-manager': ['npm', 'yarn', 'pnpm', 'bun', 'pip', 'poetry', 'uv', 'conda'],
};

/** Human labels and review tips per category. FINAL copy. */
export const CATEGORY_META: Readonly<Record<QuestionCategory, { label: string; tip: string }>> = {
  'entry-point': { label: 'Entry point', tip: 'Open the file where the app starts and be ready to walk a judge through it.' },
  'framework': { label: 'Framework', tip: 'Know why you chose your framework and what it does for you.' },
  'build-tool': { label: 'Build tooling', tip: 'Know how the project is built and bundled.' },
  'dependency-purpose': { label: 'Dependencies', tip: 'Review your manifest and be able to say what each main library does.' },
  'env-vars': { label: 'Environment variables', tip: 'Check which settings the app needs and where they are documented.' },
  'external-api': { label: 'External services', tip: 'Know which outside APIs you call, from which file, and what happens if they fail.' },
  'secrets-source': { label: 'Secrets handling', tip: 'Be ready to explain where keys come from and why they are not in the repo.' },
  'run-command': { label: 'Running the project', tip: 'Practise the exact commands a judge would type to run your project.' },
  'license': { label: 'License', tip: 'Know your license and what it allows others to do.' },
  'package-manager': { label: 'Package manager', tip: 'Know which package manager and lockfile the project uses.' },
};

/** Category order (used for sorting weak areas and question ordering ties). */
export const CATEGORY_ORDER: readonly QuestionCategory[] = [
  'entry-point', 'run-command', 'framework', 'build-tool', 'package-manager', 'dependency-purpose',
  'env-vars', 'secrets-source', 'external-api', 'license',
];
