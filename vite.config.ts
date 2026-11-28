import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Прокси к PubChem для dev-сервера: REST и PUG View, чтобы не зависеть от CORS. */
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
  // GitHub Pages публикует проект по адресу https://<user>.github.io/eln-journal/,
  // поэтому все пути к скриптам и стилям должны начинаться с /eln-journal/.
  // Локально dev и preview тоже открываются по этому адресу, а не с корня.
  base: '/eln-journal/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Прокси нужен только dev-серверу. Production-сборка (GitHub Pages и
    // локальный `vite preview`) ходит в PubChem напрямую: сервис отдаёт
    // Access-Control-Allow-Origin: *, см. src/pubchemTransport.ts.
    proxy: pubchemProxy,
  },
  preview: {
    port: 4173,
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
