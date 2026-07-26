import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const isLib = mode === 'production';
  const nodeEnv = isLib ? 'production' : 'development';

  return {
    plugins: [react()],
    define: {
      'process.env.NODE_ENV': JSON.stringify(nodeEnv),
      'process.env': JSON.stringify({ NODE_ENV: nodeEnv }),
      process: JSON.stringify({ env: { NODE_ENV: nodeEnv } }),
      global: 'globalThis',
    },
    css: {
      modules: false,
    },
    server: {
      port: 5174,
    },
    resolve: {
      // Use environment-neutral dependency exports in the distributable library.
      // Some browser-conditioned Markdown dependencies access `document` at module load,
      // which breaks Next.js SSR imports even though rendering happens on the client.
      conditions: isLib ? ['module', 'import', 'default'] : undefined,
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: isLib
      ? {
          outDir: 'dist',
          emptyOutDir: true,
          minify: 'esbuild',
          cssMinify: true,
          sourcemap: false,
          lib: {
            entry: path.resolve(__dirname, 'src/index.ts'),
            name: 'AkilioWidget',
            cssFileName: 'style',
            fileName: (format) =>
              format === 'es' ? 'index.min.js' : 'index.umd.min.cjs',
            formats: ['es', 'umd'],
          },
          rollupOptions: {
            external: (id) =>
              /^react(?:\/.*)?$/.test(id) || /^react-dom(?:\/.*)?$/.test(id),
            output: {
              compact: true,
              // Preserve the Next.js client-component boundary in the generated package.
              // Vite/Rollup normally strips module directives while bundling.
              banner: '"use client";',
              intro:
                "var process = globalThis.process || { env: { NODE_ENV: 'production' } }; var global = globalThis;",
              globals: {
                react: 'React',
                'react-dom': 'ReactDOM',
                'react-dom/client': 'ReactDOM',
                'react/jsx-runtime': 'ReactJSXRuntime',
                'react/jsx-dev-runtime': 'ReactJSXRuntime',
              },
            },
          },
        }
      : undefined,
  };
});
