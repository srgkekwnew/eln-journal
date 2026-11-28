import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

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
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Новый service worker активируется сам, чтобы после деплоя не залипала старая версия.
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'LabProb — электронный лабораторный журнал',
        short_name: 'LabProb',
        description:
          'Журнал химика-исследователя: эксперименты, реагенты, расчёты выхода и вложения.',
        lang: 'ru',
        dir: 'ltr',
        // Относительные start_url и scope работают и на GitHub Pages (/eln-journal/),
        // и локально, потому что манифест лежит в корне базы.
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#C2185B',
        background_color: '#F6F7F9',
        categories: ['productivity', 'education', 'utilities'],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Прекеш всей статики сборки: оболочка приложения открывается без сети.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/pubchem\//, /^\/pugview\//, /^\/ghs-img\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Google Fonts: стили перепроверяются, файлы шрифтов кэшируются надолго.
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            // 2D-структуры PubChem не меняются для одного CID.
            urlPattern: /^https:\/\/pubchem\.ncbi\.nlm\.nih\.gov\/images\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'pubchem-structures',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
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
