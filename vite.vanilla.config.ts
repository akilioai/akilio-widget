import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
) as { version: string };

const productionDefines = {
  'process.env.NODE_ENV': JSON.stringify('production'),
  'process.env': JSON.stringify({ NODE_ENV: 'production' }),
  process: JSON.stringify({ env: { NODE_ENV: 'production' } }),
  global: 'globalThis',
};

export default defineConfig({
  plugins: [react()],
  define: productionDefines,
  css: {
    modules: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    minify: 'esbuild',
    cssMinify: true,
    sourcemap: false,
    lib: {
      entry: path.resolve(__dirname, 'src/vanilla.tsx'),
      name: 'Akilio',
      formats: ['iife'],
      fileName: () =>
        `releases/${packageJson.version}/akilio-widget.min.js`,
    },
    rollupOptions: {
      output: {
        compact: true,
        intro:
          "var process = globalThis.process || { env: { NODE_ENV: 'production' } }; var global = globalThis;",
        globals: {
          'react/jsx-runtime': 'ReactJSXRuntime',
        },
      },
    },
  },
});
