# Инструкции проекта: электронный лабораторный журнал (ELN)

## Документы проекта и порядок чтения

Перед **любым** изменением кода или интерфейса прочитайте:

1. [`PRD.md`](./PRD.md) — что приложение должно делать (единственный источник требований).
2. [`DESIGN.md`](./DESIGN.md) — как оно должно выглядеть (цвета, типографика, компоненты, тёмная тема).
3. [`ARCHITECTURE.md`](./ARCHITECTURE.md) — как оно устроено фактически: сущности, поля, связи, где и в каком виде хранятся данные, ограничения и расхождения с PRD.

Дополнительно: [`README.md`](./README.md) — обзор и запуск, [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md) — подключение базы, [`REFLECTION.md`](./REFLECTION.md) — рефлексия по сдаче.

**Порядок изменения поведения:** сначала согласовать и зафиксировать изменение в `PRD.md`, затем менять код, затем обновить `ARCHITECTURE.md` (если изменились сущности, хранение или поток данных) и `README.md` (если изменились возможности или команды). Расхождения между документами и кодом — дефект: их нужно либо устранять, либо явно фиксировать.

## Что это

Веб-приложение для химика-исследователя: запись экспериментов (реагенты, эквиваленты, условия, ход эксперимента, вывод), автоопределение лимитирующего реагента и расчёт выхода, автоподстановка свойств и 2D-структуры по CAS из PubChem, вложения файлов. Данные, вход и файлы — в Supabase (PostgreSQL + Auth + Storage); собственного сервера нет.

## Технологический стек (зафиксирован)

- React 19 + Vite 8 + TypeScript 7; Tailwind CSS 4 + shadcn/ui (Radix); Recharts 3 для графиков; dnd-kit для перетаскивания; Vitest 5 для тестов.
- Анимации — `motion` (современный framer-motion); PWA — `vite-plugin-pwa` + Workbox. Это не UI-библиотеки и не стейт-менеджеры, стек не меняют.
- **Без** Redux/zustand и без прочих UI-библиотек: состояние — хуки React.
- Стилизация — только токенами из `DESIGN.md` через Tailwind-тему (`src/index.css`); сторонние цвета и произвольные тени не вводить.
- Вычисляемые величины (моли, теоретический выход, %) не хранятся — считаются на лету.
- Хранение: **Supabase** — PostgreSQL (`experiments`, `reagents`, `products`, `attachments`, `experiment_collaborators`), Auth и приватный Storage-бакет `attachments`; `localStorage` — только тема `eln.v1.theme`.
- PubChem PUG REST и PUG View — без API-ключа: dev-сервер ходит через прокси Vite, production-сборка (GitHub Pages) — напрямую, PubChem разрешает CORS (`Access-Control-Allow-Origin: *`).

## Карта модулей (куда идти за правкой)

| Задача | Файлы |
|---|---|
| Клиент Supabase, проверка env | [`src/supabase.ts`](./src/supabase.ts) |
| Состояние приложения, сессия, сохранение/удаление/дублирование | [`src/App.tsx`](./src/App.tsx) |
| Возврат из редактора на дашборд, проверка несохранённых правок | [`src/navigation.ts`](./src/navigation.ts) |
| Модель данных | [`src/types.ts`](./src/types.ts); значения по умолчанию — [`src/factory.ts`](./src/factory.ts) |
| CRUD экспериментов, маппинг строк Supabase, нормализация | [`src/storage.ts`](./src/storage.ts) |
| Совместная работа: приглашение по email, роли `viewer`/`editor`, RPC, `isShared` | [`src/storage.ts`](./src/storage.ts), [`src/components/ShareDialog.tsx`](./src/components/ShareDialog.tsx), [`src/components/SharedBadge.tsx`](./src/components/SharedBadge.tsx), [`src/permissions.ts`](./src/permissions.ts), [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql), [`supabase/05_roles.sql`](./supabase/05_roles.sql) |
| Вложения в Supabase Storage, таблица `attachments`, лимит 25 МБ | [`src/files.ts`](./src/files.ts) |
| Вход/выход и восстановление сессии | [`src/auth.ts`](./src/auth.ts), [`src/components/LoginScreen.tsx`](./src/components/LoginScreen.tsx) |
| Расчёты: `n`, лимитирующий, теоретический выход, % | [`src/calculations.ts`](./src/calculations.ts) |
| Правила валидации полей | [`src/validation.ts`](./src/validation.ts) |
| Поиск, фильтр, сортировка | [`src/search.ts`](./src/search.ts) |
| PubChem (CAS → формула, `M`, `CID`), GHS и выбор транспорта | [`src/pubchem.ts`](./src/pubchem.ts), [`src/ghs.ts`](./src/ghs.ts), [`src/pubchemTransport.ts`](./src/pubchemTransport.ts) |
| Офлайн-молярная масса по формуле | [`src/molarMass.ts`](./src/molarMass.ts), [`src/elements.ts`](./src/elements.ts) |
| Тема | [`src/theme.ts`](./src/theme.ts), [`src/index.css`](./src/index.css) |
| Мобильная вёрстка, breakpoint 768 px | [`src/viewport.ts`](./src/viewport.ts), [`src/App.tsx`](./src/App.tsx) |
| Логотип, favicon и PWA-иконки | [`public/logo.svg`](./public/logo.svg), [`src/components/Logo.tsx`](./src/components/Logo.tsx), остальные файлы в `public/` |
| PWA: манифест, Service Worker, мета-теги | [`vite.config.ts`](./vite.config.ts), [`index.html`](./index.html), `public/` |
| Модальные окна структуры и «Поделиться», анимация диалогов | [`src/components/StructureDialog.tsx`](./src/components/StructureDialog.tsx), [`src/components/ShareDialog.tsx`](./src/components/ShareDialog.tsx), [`src/components/ui/dialog.tsx`](./src/components/ui/dialog.tsx) |
| Анимации карточек и темы | [`src/components/Dashboard.tsx`](./src/components/Dashboard.tsx), [`src/App.tsx`](./src/App.tsx), [`src/main.tsx`](./src/main.tsx) |
| Экраны и компоненты | [`src/components/`](./src/components); примитивы — `src/components/ui/` |
| Прокси к PubChem и сборка PWA | [`vite.config.ts`](./vite.config.ts) |

## Команды (фактические, проверены)

Глобального Node.js на машине нет — используется встроенный рантайм DSH; `run.cmd` сам подставляет его в `PATH`.

```bat
.\run.cmd dev      :: dev-сервер, http://localhost:5173
.\run.cmd build    :: tsc --noEmit + vite build (проверка типов и сборка)
.\run.cmd test     :: vitest run (один прогон, без watch)
.\run.cmd preview  :: собранная версия из dist/, http://localhost:4173
```

Если Node.js есть глобально, те же действия: `pnpm dev | build | test | preview`.

Важно: Vite открывается на **`http://localhost:5173`**; адрес `127.0.0.1:5173` на этой машине не отвечает, потому что Vite слушает IPv6 `::1`.

## Особенности проекта, которые надо учитывать

**Хранение записей.** Эксперименты лежат в PostgreSQL Supabase. При чтении [`src/storage.ts`](./src/storage.ts) преобразует строки `experiments` + `reagents` + `products` + `attachments` (+ `user_id` и `role` из `experiment_collaborators`) в модель приложения и прогоняет через `normalizeExperiment`/`normalizeReagent`/`normalizeProduct`/`normalizeAttachment`: недостающие поля подставляются, неизвестные единицы заменяются безопасными. Любое новое поле модели **обязательно** добавить в эти нормализаторы и в мапперы, иначе старые строки будут терять значение. `sharedRole` — новое поле модели, оно нормализуется вместе с `isShared`.

**RLS.** Row Level Security включён на пяти таблицах: `SELECT` разрешён владельцу, `viewer` и `editor`; `INSERT/UPDATE/DELETE` дочерних таблиц и запись файлов — владельцу и `editor`. Удалять эксперимент и приглашать может только владелец. Роль хранится в `experiment_collaborators.role` (`viewer`/`editor`). Не отключайте RLS и не используйте `service_role` в браузере. `loadExperiments` намеренно **не** фильтрует по `user_id`: список совместных записей формирует RLS.

**Сохранение.** Новый эксперимент: `insert experiments` (с `user_id` владельца) → `.select('id, user_id')` → `insert reagents` с `user_id` владельца и `position` → `insert products`. При ошибке дочерней вставки родитель удаляется. Обновление: `update experiments` → `upsert` реагентов по `id` и удаление отсутствующих → `upsert`/`delete` продукта. Транзакции на несколько запросов нет; ошибки показываются баннером, черновик остаётся в форме.

**Файлы.** Бакет `attachments` приватный, путь `<owner_id>/<experiment_id>/<attachment_id>`; соавтор пишет в папку владельца. Загрузка: файл в Storage → строка в `attachments`; при ошибке вставки объект удаляется. Вложения доступны **после первого сохранения** записи, потому что `attachments.experiment_id` обязателен. Для файла продукта сначала вызывается `ensureProduct`. Файл ≤ 25 МБ.

**PubChem.** В dev-сервере запросы идут через прокси Vite, префиксы не пересекаются: `/pubchem` → `/rest/pug`, `/pugview` → `/rest/pug_view`, `/ghs-img` → `/images`. В production-сборке прокси нет, поэтому запросы идут напрямую на `pubchem.ncbi.nlm.nih.gov`: сервис присылает `Access-Control-Allow-Origin: *`. Транспорт выбирается в [`src/pubchemTransport.ts`](./src/pubchemTransport.ts) по `import.meta.env.PROD`; в тестах и dev-сервере это `proxy`, в `vite build` — `direct`. В записи хранится только `pubchemCid`; картинка и GHS перезапрашиваются. Ошибки сети/таймаут не должны ломать ввод: ручная формула и молярная масса важнее подставленных. Таймаут 8 с (`AbortController`).

**Расчёты.** Стехиометрия 1:1, коэффициенты не учитываются. Лимитирующий — минимальный эквивалент среди не-катализаторов; если эквивалентов нет — минимальные моли. Выход > 100 % — ошибка ввода, кнопка «Сохранить» блокируется.

**Авторизация.** `src/auth.ts` — настоящий Supabase Auth: `signInWithPassword`, `signUp`, `signInWithOAuth({ provider: 'google' })`, `signOut`, `getSession`, `onAuthStateChange`, `initialize`. Своих ключей `eln.v1.session`/`eln.v1.user` нет; SDK сам хранит и обновляет сессию. Старые mock-ключи удаляются при старте. `redirectTo` для письма и Google — `origin + import.meta.env.BASE_URL` (локально `http://localhost:5173/eln-journal/`, прод `https://srgkekwnew.github.io/eln-journal/`). В [`src/supabase.ts`](./src/supabase.ts) включён `detectSessionInUrl`, иначе возврат с почты/Google не создаст сессию. Сброса пароля, OTP-кода и административных ролей в v1 нет; роли доступа к совместным записям (`viewer`/`editor`) есть.

**Тема.** `src/theme.ts`: класс `dark` на `<html>`, ключ `eln.v1.theme`, фолбэк на `prefers-color-scheme`.

## Что проверять после доработки

1. `.\run.cmd test` — все тесты зелёные (сейчас 216). Новую логику закрывать тестами в `*.test.ts` рядом с модулем.
2. `.\run.cmd build` — `tsc --noEmit` без ошибок и успешная сборка.
3. `.\run.cmd dev` — открыть `http://localhost:5173` и вручную пройти затронутый сценарий: войти, создать/сохранить запись, перезагрузить страницу (данные должны остаться), прикрепить и скачать файл, проверить дублирование/удаление, а также клик по миниатюре структуры.
4. Отдельно проверить изоляцию и совместную работу: второй пользователь не видит записи первого, пока владелец не пригласит его. После приглашения как `viewer` он видит `Shared: View`, поля заблокированы, можно скачать файл и дублировать; после повторного приглашения как `editor` — `Shared: Edit` и доступно редактирование.
5. Мобильная вёрстка: в DevTools `390×844` видна одна панель, карточка открывает редактор, «← Назад к списку» возвращает список, таблица реагентов прокручивается вбок, страница — нет. На `768 px` снова две панели.
6. PWA: `.\run.cmd build` + `.\run.cmd preview` → `http://localhost:4173/eln-journal/`; DevTools → Application: манифест без ошибок, `sw.js` activated; установка открывает standalone-окно. В `dev` Service Worker отсутствует намеренно.
7. Если менялось поведение — обновить `PRD.md`, `ARCHITECTURE.md`, при необходимости `README.md` и `SUPABASE_SETUP.md`.
8. Перед сдачей — пересобрать архив без `node_modules`, `dist`, `.git` и рабочих скриншотов.

## Границы v1

Не реализуем без отдельного согласования: рисование структур, автоопределение уравнения реакции, экспорт PDF/Word/CSV, сброс пароля, OTP-код из письма, административные роли, realtime (одновременное редактирование без перезагрузки), полноценный офлайн-режим (данные и очередь), импорт старых локальных данных, шаблоны и теги, многостадийные схемы. Совместная работа через приглашения и роли доступа `viewer`/`editor` уже входят в v1. Подробно — раздел 5 PRD. Все эти направления требуют сначала правки PRD.

## Ключевые правила расчётов (кратко)

1. `n = m / M` (масса приводится к граммам: мг → /1000, кг → ×1000).
2. Лимитирующий реагент — минимальный введённый эквивалент среди не-катализаторов; если эквивалентов нет — минимальное `n`.
3. Теоретический выход = `n_лимитирующего × M_продукта`; выход % = `практический / теоретический × 100`.
4. Катализаторы исключены из стехиометрии и помечаются `cat.`.

## Язык и оформление

- Интерфейс, подписи и сообщения об ошибках — на русском.
- Пользовательские сообщения — конкретные и без технического жаргона («укажите молярную массу продукта», а не «M is undefined»).
- Только токены `DESIGN.md`: акцент `#C2185B`, Inter, карточки с рамкой без теней, бейджи pill.

## Чего не делать

- Не менять стек и не добавлять UI-библиотеки/стейт-менеджеры.
- Не хранить вычисляемые значения в базе или `localStorage`.
- Не отключать RLS и не добавлять секретный ключ Supabase в клиентский код.
- Не добавлять цвета, тени и скругления вне `DESIGN.md`.
- Не удалять и не «отключать» существующие тесты, чтобы пройти сборку.
- Не менять поведение «по ходу дела» без согласования и записи в `PRD.md`.

## Окружение этой машины

- `nodeLinker: hoisted` в `pnpm-workspace.yaml` обязателен: junction-ссылки pnpm 11 на этой машине Node не разворачивает, и Vitest не резолвит `std-env`.
- HTTPS из PowerShell/curl не работает (Windows Schannel в песочнице), но Node и pnpm ходят в сеть нормально — установка пакетов через pnpm проблем не вызывает.
- Vite/Vitest вызывают `exec("net use")` при загрузке конфига, поэтому в песочнице DSH сборка и тесты требуют расширенных прав (`spawn EPERM`).
- `run.cmd` должен оставаться с **CRLF**-переносами: с LF-переносами `cmd.exe` рвёт строки с кириллицей и скрипт перестаёт запускаться.
- Данные приложения — в Supabase; локально остаётся только тема (`eln.v1.theme`).
