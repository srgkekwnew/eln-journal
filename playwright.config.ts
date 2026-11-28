import { defineConfig, devices } from '@playwright/test';

/** Порт и base совпадают с `vite preview` и `base` в vite.config.ts. */
const PORT = 4173;
const BASE_PATH = '/eln-journal/';
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  // Smoke-тест работает с одной учётной записью в Supabase: параллельные
  // запуски мешали бы друг другу удалять записи.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // Эквивалент `pnpm preview --port 4173 --strictPort`. Запускаем Vite
    // напрямую через Node, потому что встроенный рантайм DSH не кладёт pnpm
    // в PATH; в CI это работает так же. Сборка dist/ должна существовать:
    // локально — `pnpm build` (или `.\run.cmd build`), в CI её делает шаг «Сборка».
    command: `node node_modules/vite/bin/vite.js preview --port ${PORT} --strictPort`,
    url: `${BASE_URL}${BASE_PATH}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
