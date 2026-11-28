import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Прокси к PubChem: REST и PUG View, чтобы обойти CORS. */
const pubchemProxy = {
  '/pugview': {
    target: 'https://pubchem.ncbi.nlm.nih.gov',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/pugview/, '/rest/pug_view'),
  },
  '/ghs-img': {
    target: 'https://pubchem.ncbi.nlm.nih.gov',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/ghs-img/, '/images'),
  },
  '/pubchem': {
    target: 'https://pubchem.ncbi.nlm.nih.gov',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/pubchem/, '/rest/pug'),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: pubchemProxy,
  },
  preview: {
    port: 4173,
    proxy: pubchemProxy,
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks: (id: string) => (id.includes('node_modules/recharts') ? 'charts' : undefined),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
