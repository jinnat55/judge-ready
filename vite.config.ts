/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// VITE_BASE controls the public base path:
//   "/"              -> Vercel / Netlify / local preview (default)
//   "/judge-ready/"  -> GitHub Pages project site (https://<user>.github.io/judge-ready/)
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: env.VITE_BASE || '/',
    plugins: [react()],
    build: { outDir: 'dist', sourcemap: true, target: 'es2022' },
    test: {
      globals: true,
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
