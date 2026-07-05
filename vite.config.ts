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
          lib: {
            entry: path.resolve(__dirname, 'src/index.ts'),
            name: 'EjibuWidget',
            fileName: 'index',
            formats: ['es', 'umd'],
          },
          rollupOptions: {
            external: ['react', 'react-dom', 'react-dom/client'],
            output: {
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
