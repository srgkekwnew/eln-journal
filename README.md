# LabProb — электронный лабораторный журнал (ELN) — v1 + Supabase + Auth

**LabProb** — веб-приложение для химика-исследователя: запись экспериментов, реагенты с автоподстановкой свойств по CAS из PubChem, эквиваленты и расчёт выхода продукта, вложения. Данные, вход (email/пароль с подтверждением и Google OAuth) и файлы — в Supabase; после входа журнал доступен с любой машины.

Требования — в [`PRD.md`](./PRD.md), визуальные правила — в [`DESIGN.md`](./DESIGN.md), правила работы над проектом — в [`AGENTS.md`](./AGENTS.md). Устройство, модель данных и хранение — в [`ARCHITECTURE.md`](./ARCHITECTURE.md). Подключение базы — в [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).

## Что реализовано

**Ядро**

- Список экспериментов с поиском, фильтром по статусу и сортировкой по времени изменения; дашборд с пагинацией, когда запись не выбрана.
- Создание и редактирование записи: название, дата опыта, статус, условия, ход эксперимента, вывод.
- Таблица реагентов (до 10 строк): формула, масса с единицей, молярная масса, автоматический расчёт `n = m / M`.
- Валидация полей, удаление с подтверждением, загрузка/сохранение в Supabase с обработкой ошибок сети.
- **Совместная работа с ролями:** владелец нажимает «Поделиться», приглашает зарегистрированного коллегу по email и выбирает `editor` или `viewer`. `editor` видит запись с бейджем `Shared: Edit`, редактирует её и работает с файлами; `viewer` видит `Shared: View`, только читает, скачивает файлы и может дублировать запись. Удалять запись и приглашать других может только владелец.

**PubChem**

- Поле CAS RN у каждого реагента и у целевого продукта.
- Поиск по CAS через PUG REST: автоподстановка брутто-формулы, молярной массы и загрузка 2D-структуры (PNG по CID).
- Ручной ввод формулы и массы сохраняется; при недоступности сети интерфейс показывает сообщение и не теряет данные.
- В dev-сервере запросы идут через прокси Vite (`/pubchem/*` → `/rest/pug/*`); production-сборка обращается к PubChem напрямую — сервис разрешает CORS (`Access-Control-Allow-Origin: *`), поэтому поиск по CAS работает и на GitHub Pages.
- Клик по миниатюре 2D-структуры открывает модальное окно с крупной картинкой и ссылкой «Открыть в PubChem».

**Выход и катализаторы**

- Эквиваленты у реагентов и чекбокс «Катализатор» (катализаторы исключаются из поиска лимитирующего).
- Лимитирующий реагент — минимальный эквивалент, а если эквивалентов нет — минимальное количество вещества.
- Блок «Целевой продукт и выход»: формула, CAS, молярная масса, практический выход.
- Автоматический расчёт теоретического выхода и выхода в процентах; выход > 100 % блокирует сохранение.

**Авторизация и данные**

- **Email + Password:** вход через `signInWithPassword` и регистрация через `signUp`; пароль при регистрации — минимум 8 символов; понятные ошибки входа и регистрации.
- **Подтверждение почты:** при включённом Confirm email `signUp` отправляет письмо с `emailRedirectTo` на текущий сайт; после перехода по ссылке сессия подхватывается автоматически (`detectSessionInUrl`), F5 её сохраняет.
- **Google OAuth:** `signInWithOAuth({ provider: 'google' })`; `redirectTo = window.location.origin + import.meta.env.BASE_URL` — локально `http://localhost:5173/eln-journal/`, на проде `https://srgkekwnew.github.io/eln-journal/`.
- **Сессия и выход:** Supabase Auth хранит и обновляет сессию; в шапке — имя пользователя и кнопка `signOut`. Старые mock-ключи удаляются при старте.
- Записи — в PostgreSQL Supabase: `experiments`, `reagents`, `products`, `attachments`, `experiment_collaborators`. Доступ ограничен политиками **RLS**: читать может владелец и приглашённый соавтор, изменять — владелец и `editor`.
- Файлы — в приватном бакете **Supabase Storage** `attachments`, путь `<owner_id>/<experiment_id>/<attachment_id>`; `editor` тоже пишет в папку владельца. Метаданные — в таблице `attachments`. Файл ≤ 25 МБ; два независимых списка — «Файлы эксперимента» и «Анализ продукта».
- Вложения доступны после первого сохранения записи: у черновика ещё нет `experiment_id`.
- Дублирование сохранённой записи сразу создаёт копию в базе и копирует файлы в Storage.

**Интерфейс и фишки**

- **Тёмная тема** с сохранением выбора в `localStorage`, фолбэком на системную настройку и плавным переходом цветов.
- Дашборд со статистикой: круговая диаграмма статусов и столбчатый график выходов последних пяти завершённых экспериментов (Recharts).
- Формулы с подстрочными индексами (`C₉H₈O₄`), перетаскивание реагентов (dnd-kit), офлайн-расчёт молярной массы по формуле, GHS-пиктограммы с подсказками.
- Редактор разбит на карточки: «Основное», «Условия», «Реагенты», «Результаты и выход», «Ход эксперимента и вывод», «Файлы эксперимента».
- Брендинг **LabProb**: фирменный SVG-логотип (колба в малиновом круге) на экране входа и в шапке; favicon и иконки приложения; клик по логотипу возвращает из редактора, а при несохранённых правках спрашивает подтверждение.
- **PWA:** приложение устанавливается на рабочий стол и телефон, открывается в отдельном окне без адресной строки; Service Worker кэширует оболочку, шрифты и 2D-структуры PubChem.
- **Мобильная версия:** до 768 px показывается одна панель — список или редактор; в шапке редактора есть кнопка «Назад», поле даты не вылезает за карточку, таблица реагентов прокручивается вбок.
- **Анимации `motion`:** stagger-появление карточек дашборда, fade/zoom модальных окон и плавная смена темы; при `prefers-reduced-motion` движение отключается.

## Запуск

Зависимости уже установлены в `node_modules`. В системе нет глобального Node.js, поэтому используется встроенный рантайм DeepSeek Harness.

```powershell
.\run.cmd dev      # dev-сервер на http://localhost:5173/eln-journal/
.\run.cmd build    # проверка типов + сборка в dist/
.\run.cmd test     # тесты Vitest
.\run.cmd preview  # собранная версия из dist/, http://localhost:4173/eln-journal/
```

В `vite.config.ts` задан `base: '/eln-journal/'` — так сайт публикуется на GitHub
Pages по адресу `https://<логин>.github.io/eln-journal/`. Поэтому и локально
приложение открывается по этому пути: с корня `http://localhost:5173` Vite
перенаправляет на `/eln-journal/`.

Если Node.js установлен глобально:

```powershell
pnpm install
pnpm dev
pnpm build
pnpm test
```

## PWA и мобильная версия

Service Worker собирается только для production-сборки (`build` → `preview` и GitHub Pages). В `dev` он намеренно не регистрируется, чтобы HMR не получал закэшированные файлы.

**Как проверить установку PWA локально:**

1. Соберите и поднимите preview:

   ```powershell
   .\run.cmd build
   .\run.cmd preview
   ```

2. Откройте `http://localhost:4173/eln-journal/` (localhost считается защищённым контекстом, поэтому установка доступна без HTTPS).
3. Chrome/Edge → иконка установки в адресной строке (или меню → «Установить LabProb»). Android Chrome → «Добавить на главный экран». iOS Safari → «Поделиться» → «На экран Домой».
4. После установки приложение открывается в отдельном окне без адресной строки.
5. DevTools → **Application → Manifest**: `LabProb`, `display: standalone`, иконки 192/512 и maskable; **Application → Service Workers**: `sw.js` в статусе activated.
6. DevTools → **Network → Offline**, затем F5: оболочка и экран входа открываются из кэша. Данные, вход и файлы требуют сети.

**Как проверить мобильную вёрстку:**

1. DevTools → Toggle device toolbar → iPhone 12/13/14 или Pixel 5 (`390×844`), либо сузьте окно меньше `768 px`.
2. Видна только панель «Эксперименты». Нажмите карточку — она исчезает, открывается редактор.
3. В шапке редактора нажмите **← Назад к списку** — вернётесь к списку.
4. В блоке «Реагенты» таблица прокручивается вбок; страница целиком по горизонтали не едет.
5. На ширине `768 px` и больше снова видны обе панели, кнопка «Назад» скрыта.

## E2E-тесты (Playwright)

Основной сценарий — вход по паролю → создание опыта с реагентом → появление записи в списке слева → удаление — проверяет браузерный smoke-тест [`e2e/smoke.spec.ts`](./e2e/smoke.spec.ts). Регистрация с письмом и Google OAuth в E2E не автоматизированы: их проверяют вручную по [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §11.7. Настройка лежит в [`playwright.config.ts`](./playwright.config.ts): тесты идут в Chromium, `baseURL` — `http://localhost:4173`, а `webServer` сам поднимает собранную версию через `vite preview` на порту 4173 (то же, что `pnpm preview`).

Нужны заполненный `.env.local` (адрес и ключ Supabase встраиваются в сборку) и тестовый пользователь `anna@example.test` / `Test1234!` в Supabase — см. [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §6. Другие учётные данные можно передать через переменные `E2E_EMAIL` и `E2E_PASSWORD`.

Первый запуск — скачать Chromium (около 200 МБ):

```powershell
pnpm exec playwright install chromium
```

Дальше — собрать `dist/` и запустить тест:

```powershell
pnpm build
pnpm e2e
```

`pnpm e2e` — это `playwright test`. Playwright сам запускает preview на `http://localhost:4173/eln-journal/`; если сервер уже поднят, он переиспользуется. Для отладки: `pnpm e2e:ui` (интерактивный режим), `pnpm e2e --headed` (с окном браузера), `pnpm e2e e2e/smoke.spec.ts` (один файл).

На машине без глобального Node.js те же действия:

```powershell
.\run.cmd build
.\run.cmd e2e
```

Тест работает с настоящей базой Supabase и удаляет созданную запись в конце. Если прогон упал до удаления, запись «Smoke Test Experiment» останется — следующий запуск удалит её автоматически перед созданием новой.

## Настройка Supabase

1. Создайте проект Supabase и примените SQL-скрипты по порядку: [`supabase/01_schema.sql`](./supabase/01_schema.sql) → [`supabase/02_rls.sql`](./supabase/02_rls.sql) → [`supabase/03_storage.sql`](./supabase/03_storage.sql) → [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql) → [`supabase/05_roles.sql`](./supabase/05_roles.sql). Подробная инструкция — в [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).
2. Создайте пользователей в **Authentication → Users** (например, `anna@example.test` / `Test1234!`) с включённым **Auto Confirm User**.
3. Настройте вход: **Authentication → URL Configuration** (Site URL и Redirect URLs) и **Authentication → Sign In / Providers** (Email с Confirm email, Google с Client ID/Secret). Пошаговая инструкция — в [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §11.
4. Скопируйте `.env.example` в `.env.local` и заполните:

```dotenv
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
```

5. Перезапустите dev-сервер: Vite читает `.env.local` только при старте.

Публичный ключ попадает в бандл — это нормально. Доступ к данным ограничивают RLS-политики; секретный ключ (`sb_secret_...` / `service_role`) в браузер не кладётся.

## Публикация на GitHub Pages

Каждый пуш в `main` запускает [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml): установка pnpm и зависимостей → `pnpm test` → установка Chromium для Playwright → `pnpm build` (переменные Supabase передаются из секретов репозитория) → `pnpm exec playwright test` по собранной версии → публикация `dist/` через `actions/upload-pages-artifact` и `actions/deploy-pages`. Если падают unit- или E2E-тесты, job «Тесты и сборка» останавливается и деплой не выполняется.

Для E2E в Supabase должен существовать тестовый пользователь `anna@example.test` / `Test1234!` (см. [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §6). Секреты `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` нужны и сборке, и шагу E2E.

Что нужно сделать один раз в настройках репозитория:

1. **Settings → Secrets and variables → Actions** — добавить секреты `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` (те же значения, что в `.env.local`).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Сайт: `https://<логин>.github.io/eln-journal/`. Подробная пошаговая инструкция, разбор ошибок и ограничения — в [`DEPLOY.md`](./DEPLOY.md).

Автоподстановка по CAS и GHS работают и на сайте: production-сборка запрашивает PubChem напрямую, сервис разрешает CORS. Прокси Vite нужен только dev-серверу. Вход, записи и вложения работают, так как ходят напрямую в Supabase.

## Установка зависимостей

```powershell
.\run.cmd install
```

Важно: в `pnpm-workspace.yaml` зафиксирован `nodeLinker: hoisted`. Без него pnpm 11 создаёт junction-ссылки, которые Node на этой машине не разворачивает, и Vitest не находит вложенные зависимости.

Если Vite падает с `spawn EPERM` в песочнице DSH — команду нужно запускать с расширенными правами; в обычном терминале Windows проблемы нет.

## Технологии

- React 19, Vite 8, TypeScript 7.
- Tailwind CSS 4 (`@tailwindcss/vite`) — токены `DESIGN.md` объявлены в `@theme` в `src/index.css`.
- shadcn/ui (Radix): Button, Input, Label, Textarea, Select, Table, Badge, Card, Checkbox, Tooltip, Dialog.
- Recharts 3 — графики на дашборде (вынесены в отдельный чанк `charts`).
- `motion` 14 — анимации карточек, модальных окон и темы.
- `vite-plugin-pwa` 2 + Workbox — манифест, Service Worker и precache статики.
- `@supabase/supabase-js` — Auth, PostgREST, Storage.
- PubChem PUG REST: dev-сервер — через прокси Vite, production — напрямую (CORS), без API-ключа.
- Vitest 5 — 216 unit-тестов.
- Playwright 1.65 — E2E smoke-тест в Chromium.

## Структура

```
DESIGN.md                 — дизайн-система
PRD.md                    — требования к продукту
ARCHITECTURE.md           — устройство, сущности, Supabase и хранение
SUPABASE_SETUP.md         — пошаговое подключение базы и Storage
DEPLOY.md                 — публикация на GitHub Pages: секреты, Pages, Actions
playwright.config.ts      — Playwright: e2e/, Chromium, preview на 4173
.github/workflows/        — CI/CD: unit- и E2E-тесты, сборка и деплой в main
e2e/                      — браузерные smoke-тесты основного сценария
public/                   — logo.svg, favicon, apple-touch-icon и PWA-иконки
supabase/                 — SQL: схема, RLS, бакет
src/
  supabase.ts             — клиент Supabase и проверка env
  auth.ts                 — Supabase Auth: вход, выход, восстановление сессии
  storage.ts              — CRUD экспериментов, маппинг строк Supabase
  files.ts                — Supabase Storage и таблица attachments
  theme.ts                — выбор, применение и плавная смена темы
  viewport.ts             — mobile breakpoint и хук useIsMobile
  stats.ts                — данные для графиков
  elements.ts             — атомные веса элементов
  molarMass.ts            — офлайн-расчёт молярной массы по формуле
  ghs.ts                  — запрос и разбор GHS-классификации PubChem
  duplicate.ts            — чистая копия эксперимента
  App.tsx                 — состояние приложения, сессия, загрузка/сохранение
  index.css               — Tailwind и токены темы
  types.ts                — модель данных
  factory.ts              — создание пустых записей и id
  calculations.ts         — n = m / M, лимитирующий, теоретический выход, %
  pubchem.ts              — CAS-валидация, запросы к PUG REST, URL структур
  pubchemTransport.ts     — прокси Vite в dev или прямой запрос в production
  validation.ts           — правила валидации полей
  search.ts               — поиск и фильтрация списка
  format.ts, inputs.ts    — форматирование и разбор чисел
  lib/utils.ts            — cn() для классов
  components/
    LoginScreen.tsx       — вход по email и паролю
    ExperimentList.tsx    — левая панель: поиск, фильтр, карточки
    Dashboard.tsx         — обзор с пагинацией
    ExperimentEditor.tsx  — правая панель: форма записи
    ReagentTable.tsx      — таблица реагентов
    ProductFields.tsx     — продукт и расчёт выхода
    Attachments.tsx       — загрузка, скачивание и удаление файлов
    ErrorBoundary.tsx     — защита от падения интерфейса
    StatusBadge.tsx       — бейдж статуса
    FormulaText.tsx       — формулы с подстрочными индексами
    Statistics.tsx        — графики статусов и выходов
    StructureDialog.tsx   — модальное окно структуры
    ui/                   — компоненты shadcn/ui
```

## Тесты

216 unit-тестов Vitest: расчёты (лимитирующий реагент, выход, ограничение 100 %), PubChem и ссылка на соединение, транспорт PubChem (прокси/напрямую), GHS, молярная масса по формуле, дублирование, маппинг строк Supabase, ошибки Supabase и Storage, авторизация, вложения, совместная работа (коды приглашения, роли `viewer`/`editor`, `isShared` и `sharedRole`), тема и её плавный переход, мобильная граница 768 px, статистика, формулы, валидация, поиск и рендер.

Плюс браузерный smoke-тест Playwright (`e2e/smoke.spec.ts`): вход тестовым пользователем, создание опыта с реагентами, проверка карточки в списке и удаление записи. Как запускать — в разделе [«E2E-тесты (Playwright)»](#e2e-тесты-playwright).

```
e2e/smoke.spec.ts
src/calculations.test.ts
src/pubchem.test.ts
src/ghs.test.ts
src/molarMass.test.ts
src/duplicate.test.ts
src/auth.test.ts
src/files.test.ts
src/storage.test.ts
src/theme.test.ts
src/stats.test.ts
src/formula.test.ts
src/validation.test.ts
src/search.test.ts
src/viewport.test.ts
src/App.test.tsx
src/components/Logo.test.tsx
src/components/Dashboard.test.tsx
src/components/ReagentTable.test.tsx
```

## Безопасность и ограничения

- RLS включён на пяти таблицах: читать может владелец и приглашённый соавтор, изменять — владелец и `editor`; роли `anon` данные недоступны.
- Публичный ключ Supabase находится в клиентском бандле — это штатный режим.
- Service Worker кэширует статическую оболочку; без сети открывается экран входа/интерфейс, но загрузка и сохранение данных, а также вход требуют Supabase. Полноценного офлайн-режима нет.
- Регистрация и Google OAuth реализованы; сброс пароля, OTP-код и роли — вне v1.
- Старые данные из `localStorage`/`IndexedDB` автоматически не переносятся.
