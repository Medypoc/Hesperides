import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
/** Собираем один обычный скрипт: такую сборку можно открыть двойным щелчком по index.html, без сервера. */
const classic: Plugin = { name: 'classic-script', enforce: 'post', transformIndexHtml: (h) => h.replace(/<script type="module" crossorigin/g, '<script defer').replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"') };
export default defineConfig({
  base: './', plugins: [classic], test: { testTimeout: 30000 },
  build: { target: 'es2022', modulePreload: false, chunkSizeWarningLimit: 8000, assetsInlineLimit: 0, rollupOptions: { output: { format: 'iife', entryFileNames: 'game.js', assetFileNames: '[name][extname]' } } },
});
