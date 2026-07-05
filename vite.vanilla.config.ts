import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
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
      name: 'Ejibu',
      formats: ['iife'],
      fileName: () => 'ejibu-widget.min.js',
    },
  },
})
