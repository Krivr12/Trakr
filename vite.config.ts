import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for Trakr (React 18 + TypeScript SPA)
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
  },
});