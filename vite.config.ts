import pkg from './package.json' with { type: 'json' };
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

// Режим page собирает всё приложение в один HTML-файл: он открывается двойным щелчком.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [svelte(), ...(mode === 'page' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'page' ? 'dist-page' : 'dist', emptyOutDir: true, target: 'es2022' },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
}));
