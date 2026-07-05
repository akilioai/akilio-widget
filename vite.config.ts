import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  const isLib = mode === 'production'

  return {
    plugins: [react()],
    css: {
      modules: false,
    },
    resolve: {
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
            name: 'EjibuWidget',
            fileName: (format) => (format === 'es' ? 'index.min' : 'index.umd.min'),
            formats: ['es', 'umd'],
          },
          rollupOptions: {
            external: ['react', 'react-dom', 'react-dom/client'],
            output: {
              compact: true,
              globals: {
                react: 'React',
                'react-dom': 'ReactDOM',
                'react-dom/client': 'ReactDOM',
              },
            },
          },
        }
      : undefined,
  }
})
