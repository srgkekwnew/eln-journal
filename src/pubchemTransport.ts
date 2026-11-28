/**
 * Как приложение обращается к PubChem.
 *
 * `proxy` — относительные адреса `/pubchem`, `/pugview`, `/ghs-img`: их
 * обслуживает прокси Vite из `vite.config.ts` в dev-режиме.
 *
 * `direct` — абсолютные адреса `pubchem.ncbi.nlm.nih.gov`. В production-сборке
 * (GitHub Pages) прокси нет, но PubChem отвечает `Access-Control-Allow-Origin: *`,
 * поэтому браузерный `fetch` и `<img>` работают без посредника. Этот же режим
 * действует при локальном `pnpm preview` — он запускает production-сборку.
 */
export type PubchemTransport = 'proxy' | 'direct';

export const PUBCHEM_ORIGIN = 'https://pubchem.ncbi.nlm.nih.gov';

/**
 * Транспорт по умолчанию. Vite подставляет `true`/`false` на этапе сборки:
 * в `vite build` значение становится `true` (запросы напрямую), в dev-сервере
 * и тестах — `false` (через прокси).
 */
export const DEFAULT_PUBCHEM_TRANSPORT: PubchemTransport = import.meta.env.PROD
  ? 'direct'
  : 'proxy';
