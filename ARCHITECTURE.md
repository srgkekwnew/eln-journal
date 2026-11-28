# ARCHITECTURE.md — устройство электронного лабораторного журнала

> Документ описывает **фактическую** реализацию версии v1 + Supabase (этапы F–G). Требования — в [`PRD.md`](./PRD.md), оформление — в [`DESIGN.md`](./DESIGN.md), правила работы агента — в [`AGENTS.md`](./AGENTS.md), подключение базы — в [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).

Версия документа: 29.11.2026. Соответствует состоянию кода: **совместная работа с ролями viewer/editor добавлена**, 5 таблиц, `tsc --noEmit` без ошибок, `vite build` собирается, 216 тестов Vitest.

---

## 1. Из каких частей состоит приложение

Это одностраничное React-приложение. Собственного сервера нет: данные, вход и файлы обслуживает **Supabase** — PostgreSQL через PostgREST, Supabase Auth и приватный Supabase Storage. Единственный другой внешний сервис — PubChem: по CAS-номеру приложение получает формулу, молярную массу, 2D-структуру и пиктограммы GHS.

Логически приложение делится на четыре слоя.

| Слой | Что делает | Где лежит |
|---|---|---|
| **Интерфейс (React)** | Экраны, панели, таблица реагентов, формы, графики, состояния интерфейса | [`src/components/`](./src/components), корневой [`src/App.tsx`](./src/App.tsx), точка входа [`src/main.tsx`](./src/main.tsx) |
| **Логика и расчёты** | Моли, лимитирующий реагент, теоретический и практический выход, валидация, поиск, нормализация, форматирование | [`src/calculations.ts`](./src/calculations.ts), [`src/validation.ts`](./src/validation.ts), [`src/search.ts`](./src/search.ts), [`src/format.ts`](./src/format.ts), [`src/inputs.ts`](./src/inputs.ts), [`src/molarMass.ts`](./src/molarMass.ts), [`src/formula.ts`](./src/formula.ts), [`src/stats.ts`](./src/stats.ts) |
| **Доступ к данным** | Клиент Supabase, авторизация, CRUD экспериментов и дочерних таблиц, файлы в Storage | [`src/supabase.ts`](./src/supabase.ts), [`src/auth.ts`](./src/auth.ts), [`src/storage.ts`](./src/storage.ts), [`src/files.ts`](./src/files.ts) |
| **Внешние данные** | PubChem PUG REST и PUG View: dev-сервер — через прокси Vite, production-сборка — напрямую (PubChem отдаёт `Access-Control-Allow-Origin: *`) | [`src/pubchem.ts`](./src/pubchem.ts), [`src/ghs.ts`](./src/ghs.ts), [`src/pubchemTransport.ts`](./src/pubchemTransport.ts), прокси в [`vite.config.ts`](./vite.config.ts) |

Дополнительно:

- **`src/factory.ts`** — пустые записи, реагенты, продукт, `newId()` (UUID), сегодняшняя дата, `MAX_REAGENTS = 10`.
- **`src/permissions.ts`** — чистые проверки доступа: `isViewer`, `canEditExperiment`, `sharedBadgeLabel`; используются редактором, бейджем и защитой в `App`.
- **`src/duplicate.ts`** — чистая копия эксперимента («Копия: …», новые `id`, сегодняшняя дата, статус «Черновик»); пути файлов очищаются, потому что копирование объектов делает `App`.
- **`src/viewport.ts`** — граница мобильной вёрстки `768 px`, `isMobileWidth()` и хук `useIsMobile()` на `useSyncExternalStore` + `matchMedia`.
- **`src/components/Logo.tsx`** — фирменный знак `public/logo.svg` (колба в малиновом круге) и название.
- **`src/components/SharedBadge.tsx`** — бейдж «Shared: View» / «Shared: Edit» для записей коллег.
- **`src/components/StructureDialog.tsx`** — модальное окно 2D-структуры и ссылка в PubChem.
- **`src/components/ui/`** — shadcn/ui (Radix): Button, Input, Label, Textarea, Select, Table, Badge, Card, Checkbox, Tooltip, Dialog; `DialogContent` анимирован через `motion`.
- **`src/index.css`** — токены `DESIGN.md` в Tailwind-теме и CSS-переход цветов на время смены темы.
- **`public/`** — `logo.svg`, `favicon.ico`, `favicon-32x32.png`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`.

### 1.1. Что где хранится

| Данные | Где | Ключ / таблица |
|---|---|---|
| Эксперименты | PostgreSQL Supabase | `public.experiments` |
| Соавторы экспериментов | PostgreSQL Supabase | `public.experiment_collaborators` (`experiment_id`, `user_id`, `role`) |
| Реагенты | PostgreSQL Supabase | `public.reagents` (`experiment_id`, `position`) |
| Продукт | PostgreSQL Supabase | `public.products` (уникальный `experiment_id`) |
| Метаданные файлов | PostgreSQL Supabase | `public.attachments` (`scope`, `storage_path`) |
| Содержимое файлов | Supabase Storage, приватный бакет | `attachments/<owner_id>/<experiment_id>/<attachment_id>` |
| Сессия входа | Supabase Auth (хранит SDK) | ключ вида `sb-<project-ref>-auth-token` в `localStorage` |
| Тема интерфейса | `localStorage` браузера | `eln.v1.theme` |
| Картинки структур и GHS | Не хранятся | запрашиваются у PubChem по `pubchemCid` |

Старые ключи `eln.v1.experiments`, `eln.v1.session`, `eln.v1.user` и база `IndexedDB` `eln-files` приложением **не читаются**. Mock-ключи сессии удаляются при старте (`clearLegacyAuthKeys`), остальные остаются как исторические данные и не мешают работе.

### 1.2. Состояние приложения

Всё состояние — хуки React, без Redux и сторонних стейт-менеджеров. Центральное место — [`src/App.tsx`](./src/App.tsx):

| Состояние | Что означает |
|---|---|
| `session` | текущий пользователь Supabase (`userId`, `email`, `name`) или `null` |
| `authReady` | проверка сессии завершена; до этого показывается экран «Проверяю сессию…» |
| `configError` | не заполнены `VITE_SUPABASE_*`; показывается инструкция вместо экрана входа |
| `authError` | ошибка возврата с почты/Google (истёкшая ссылка, отказ провайдера); показывается на экране входа |
| `experiments` | загруженные записи текущего пользователя |
| `loading` | идёт загрузка списка из Supabase |
| `saving` | идёт сохранение/удаление/дублирование; блокирует кнопки |
| `draft` | запись в редакторе; `null` — показан дашборд |
| `dirty` | есть несохранённые правки (метка «● не сохранено», `confirm()` при переключении и при возврате на дашборд по логотипу) |
| `errors` | ошибки валидации по путям полей |
| `storageError` | сообщение об ошибке Supabase или конфигурации (баннер) |
| `query`, `statusFilter` | поиск и фильтр списка |
| `mobileView` | на телефоне (`<768 px`) — какая панель видна: `'list'` или `'editor'` |
| `shareOpen` | открыт диалог «Поделиться»; закрывается при смене записи |
| `isMobile` | результат `useIsMobile()`; при ресайзе обновляется через `matchMedia` |
| `themeTransition` | `useRef` с функцией отмены CSS-перехода темы; очищается при размонтировании |

**Важное правило:** вычисляемые величины не хранятся. Моли `n`, теоретический выход, выход в процентах и признак «лимитирующий» считаются на лету при каждом рендере из реагентов и продукта. В базу попадают только введённые пользователем значения и служебные метки времени.

**Возврат на дашборд.** Клик по логотипу LabProb в шапке вызывает `handleLogoClick` в [`src/App.tsx`](./src/App.tsx). Если редактор открыт, проверка `canLeaveExperiment(dirty, confirm)` из [`src/navigation.ts`](./src/navigation.ts) либо сразу разрешает закрытие (нет правок), либо показывает `window.confirm('У вас есть несохраненные изменения. Вы уверены, что хотите выйти?')`. При подтверждении сбрасываются `draft = null`, `dirty = false`, `errors = {}`, а `mobileView` переключается на `list` — на телефоне виден список, на десктопе дашборд. Та же функция используется кнопкой «← Назад к списку» в шапке редактора.

### 1.3. PWA и Service Worker

PWA собирается [`vite-plugin-pwa`](https://vite-pwa-org.netlify.app/) 2 в [`vite.config.ts`](./vite.config.ts):

- `registerType: 'autoUpdate'`, `injectRegister: 'auto'` — в `dist/index.html` появляются `<link rel="manifest">` и `registerSW.js`; новый Service Worker активируется сам.
- Манифест: `name`/`short_name` LabProb, `display: standalone`, `theme_color #C2185B`, `background_color #F6F7F9`, `lang: ru`, `start_url: './'`, `scope: './'` (относительно `/eln-journal/`), иконки 192, 512 и maskable 512.
- Workbox `generateSW` прекеширует `js/css/html/svg/png/ico/webmanifest/woff2`, `navigateFallback: 'index.html'` для SPA, `cleanupOutdatedCaches`, `skipWaiting`/`clientsClaim`; runtime-кэш: Google Fonts (`StaleWhileRevalidate`/`CacheFirst`) и PNG-структуры PubChem (`CacheFirst`, 30 дней).
- Service Worker регистрируется только в production-сборке (`dist/sw.js`, scope `/eln-journal/`); в `pnpm dev` его нет, чтобы HMR не получал старые модули.
- Иконки и `logo.svg` лежат в `public/` и копируются в `dist/`; `index.html` содержит `theme-color`, `apple-mobile-web-app-*`, `viewport-fit=cover`, favicon и Apple Touch Icon.
- Офлайн доступна только оболочка/экран входа. Supabase Auth, PostgREST и Storage в кэш не попадают: журнал без сети не загружается и не сохраняется.

### 1.4. Адаптивность и анимации

- `useIsMobile()` в [`src/viewport.ts`](./src/viewport.ts) слушает `(max-width: 767px)`; на `<768 px` `App` рендерит либо `ExperimentList`, либо `ExperimentEditor` в зависимости от `mobileView`. На `>=768 px` — CSS-grid `320px + minmax(0,1fr)` и обе панели.
- Открытие карточки/«+ Новый опыт» ставит `mobileView = 'editor'`; «← Назад к списку» и логотип проверяют несохранённые правки и сбрасывают `draft`. Повторный клик по уже открытой записи не сбрасывает правки.
- Таблица реагентов прокручивается внутри контейнера `overflow-x-auto` с `contain: paint`; это не даёт её ширине `940 px` растягивать документ, поэтому страница на телефоне не едет вбок.
- [`src/main.tsx`](./src/main.tsx) оборачивает приложение в `MotionConfig reducedMotion="user"`. Дашборд использует `AnimatePresence` + stagger-варианты; `ui/dialog.tsx` держит `open` в контексте, монтирует Radix `forceMount` и анимирует overlay/content через `AnimatePresence`.
- Смена темы: `startThemeTransition()` в [`src/theme.ts`](./src/theme.ts) добавляет на `<html>` класс `theme-transition` на 240 мс; CSS в [`src/index.css`](./src/index.css) интерполирует `background-color`, `border-color`, `color`, `fill`, `stroke`. При `prefers-reduced-motion: reduce` длительность перехода — 0.01 мс.

---

## 2. Сущности и поля

Модель приложения объявлена в [`src/types.ts`](./src/types.ts), значения по умолчанию — в [`src/factory.ts`](./src/factory.ts). В коде поля остаются **camelCase**; преобразование в `snake_case` делает [`src/storage.ts`](./src/storage.ts).

### 2.1. `Experiment` — запись эксперимента

| Поле | Тип | Обязательно | Что означает |
|---|---|---|---|
| `id` | `string` (UUID) | да | id строки `experiments`; создаётся фабрикой, при создании передаётся в базу |
| `ownerId` | `string` (UUID) | да | `auth.users.id` владельца записи; у нового черновика — текущий пользователь |
| `isShared` | `boolean` | да | запись принадлежит другому пользователю и открыта мне как соавтору |
| `sharedRole` | `'viewer' \| 'editor' \| null` | да | роль в чужой записи: `viewer` — только чтение, `editor` — чтение и запись; у своей записи `null` |
| `title` | `string` | да, непустой после `trim`, ≤ 200 символов | название опыта |
| `date` | `string` `'YYYY-MM-DD'` | да, валидная дата | дата опыта (`experiment_date`) |
| `status` | `'draft' \| 'in_progress' \| 'done'` | да | статус |
| `temperatureC` | `number \| null` | нет, −273.15…3000 | температура, °C |
| `durationNote` | `string` | нет | время/длительность текстом |
| `solvent` | `string` | нет | растворитель |
| `atmosphere` | `string` | нет | атмосфера/оборудование |
| `observations` | `string` | нет | ход эксперимента |
| `conclusion` | `string` | нет | вывод |
| `reagents` | `Reagent[]` | да, 1–10 | реагенты; в базе — отдельные строки |
| `product` | `Product \| null` | нет | целевой продукт; в базе — 0 или 1 строка |
| `attachments` | `AttachmentMeta[]` | да, может быть пустым | файлы эксперимента |
| `createdAt` | ISO-8601 | да | ставится базой при создании |
| `updatedAt` | ISO-8601 | да | обновляется триггером; по нему сортировка |

`ownerId` — это `experiments.user_id`; `isShared` вычисляется при загрузке как `ownerId !== currentUserId`, а `sharedRole` берётся из `experiment_collaborators.role` для строки текущего пользователя. В базе ни `isShared`, ни `sharedRole` не хранятся. Для кнопок «Поделиться» и «Удалить» `App` отдельно вычисляет владельца как `draft.ownerId === session.userId`: если в старых данных флаг `isShared` окажется устаревшим, права владельца всё равно не потеряются. В дочерних таблицах `user_id` — всегда владелец эксперимента, а не соавтор, который его редактирует: этого требуют составные внешние ключи.

### 2.2. `Reagent` — реагент в таблице

| Поле | Тип | Обязательно | Что означает |
|---|---|---|---|
| `id` | UUID | да | id строки `reagents`; стабильный ключ React |
| `formula` | `string` | нет, ≤ 100 | брутто-формула |
| `cas` | `string` | нет | CAS RN |
| `pubchemCid` | `number \| null` | нет | CID для картинки структуры |
| `mass` | `number \| null` | нет, ≥ 0 | масса в `massUnit` |
| `massUnit` | `'g' \| 'mg' \| 'kg'` | да | единица массы |
| `molarMass` | `number \| null` | нет, > 0 | молярная масса, г/моль |
| `density` | `number \| null` | нет | зарезервировано, UI нет |
| `volume` | `number \| null` | нет | зарезервировано, UI нет |
| `volumeUnit` | `'ml' \| 'l'` | да | единица объёма |
| `concentration` | `number \| null` | нет | зарезервировано, UI нет |
| `concentrationUnit` | `'mol/l' \| 'mmol/l'` | да | единица концентрации |
| `equivalents` | `number \| null` | нет, > 0 | эквиваленты; по ним определяется лимитирующий |
| `isBase` | `boolean` | да | зарезервировано, UI нет |
| `isCatalyst` | `boolean` | да | катализатор исключён из стехиометрии |

Порядок строк в базе задаёт `position` (0…). При загрузке массив сортируется по нему; при сохранении позиции пересчитываются из порядка в редакторе.

### 2.3. `Product` — целевой продукт

| Поле | Тип | Обязательно | Что означает |
|---|---|---|---|
| `formula`, `cas` | `string` | нет | формула и CAS продукта |
| `pubchemCid` | `number \| null` | нет | CID структуры |
| `molarMass` | `number \| null` | нет, > 0 | без неё теоретический выход не считается |
| `actualYield` | `number \| null` | нет, ≥ 0 | практический выход |
| `actualYieldUnit` | `'g' \| 'mg' \| 'kg'` | да | в UI — г/мг |
| `productAttachments` | `AttachmentMeta[]` | да | файлы анализа продукта |

В базе продукт — строка `products` с уникальным `experiment_id`. Нет строки — `product = null`.

### 2.4. `AttachmentMeta` — метаданные вложения

| Поле | Тип | Обязательно | Что означает |
|---|---|---|---|
| `id` | UUID | да | id строки `attachments` и часть пути в Storage |
| `name` | `string` | да | исходное имя файла |
| `mime` | `string` | да | MIME-тип |
| `size` | `number` | да, ≤ 26 214 400 | размер в байтах |
| `addedAt` | ISO-8601 | да | когда прикреплён |
| `storagePath` | `string \| undefined` | фактически да после загрузки | путь объекта в бакете `attachments` |

Содержимое файла в базе не хранится — только `storage_path`. Скачивание идёт авторизованным запросом Supabase Storage.

### 2.5. `Collaborator` — приглашённый соавтор

| Поле | Тип | Обязательно | Что означает |
|---|---|---|---|
| `id` | UUID | да | id строки `experiment_collaborators` |
| `experimentId` | UUID | да | эксперимент, к которому открыт доступ |
| `userId` | UUID | да | приглашённый пользователь (не владелец) |
| `role` | `'viewer' \| 'editor'` | да | уровень доступа; по умолчанию `editor` |
| `createdAt` | ISO-8601 | да | когда доступ открыт |

В клиентскую модель `Experiment` соавторы не входят: имена и email коллег не загружаются. RLS отдаёт соавтору только его собственное приглашение, поэтому `sharedRole` вычисляется без списка всех соавторов. Приглашение создаётся RPC `share_experiment` по email с параметром `p_role`; повторное приглашение с другой ролью обновляет её.

### 2.6. Как сущности связаны

- `auth.users` → `experiments`: один-ко-многим по `user_id` (каскадное удаление).
- `auth.users` → `experiment_collaborators`: один-ко-многим по `user_id` (каскад).
- `experiments` → `experiment_collaborators`: один-ко-многим по `experiment_id` (каскад).
- `experiments` → `reagents`: один-ко-многим по `experiment_id` (каскад).
- `experiments` → `products`: один-к-одному или ни к чему (`experiment_id` уникален).
- `experiments` → `attachments`: один-ко-многим (`scope = 'experiment'`, `product_id = null`).
- `products` → `attachments`: один-ко-многим (`scope = 'product'`, `product_id` заполнен).
- Записи между собой не связаны: нет ссылок «эксперимент → эксперимент» и общих справочников веществ.

В каждой дочерней таблице есть `user_id`, а внешние ключи составные: `(experiment_id, user_id) → experiments(id, user_id)`. Поэтому даже при ошибке в коде нельзя привязать свой реагент или файл к чужому эксперименту. Соавтор передаёт `user_id` владельца явно: значение по умолчанию `auth.uid()` для него не подходит.

---

## 3. Схема базы данных

```mermaid
erDiagram
    AUTH_USERS ||--o{ EXPERIMENTS : "user_id"
    EXPERIMENTS ||--o{ REAGENTS : "experiment_id"
    EXPERIMENTS ||--o| PRODUCTS : "experiment_id (unique)"
    EXPERIMENTS ||--o{ ATTACHMENTS : "scope = experiment"
    PRODUCTS ||--o{ ATTACHMENTS : "scope = product"
    AUTH_USERS ||--o{ EXPERIMENT_COLLABORATORS : "user_id"
    EXPERIMENTS ||--o{ EXPERIMENT_COLLABORATORS : "experiment_id"

    EXPERIMENTS {
        uuid id PK
        uuid user_id FK
        text title
        date experiment_date
        text status "draft / in_progress / done"
        numeric temperature_c
        text duration_note
        text solvent
        text atmosphere
        text observations
        text conclusion
        timestamptz created_at
        timestamptz updated_at
    }

    REAGENTS {
        uuid id PK
        uuid user_id FK
        uuid experiment_id FK
        integer position
        text formula
        text cas
        integer pubchem_cid
        numeric mass
        text mass_unit
        numeric molar_mass
        numeric equivalents
        boolean is_base
        boolean is_catalyst
    }

    PRODUCTS {
        uuid id PK
        uuid user_id FK
        uuid experiment_id FK "unique"
        numeric molar_mass
        numeric actual_yield
        text actual_yield_unit
    }

    ATTACHMENTS {
        uuid id PK
        uuid user_id FK
        uuid experiment_id FK
        uuid product_id FK
        text scope "experiment / product"
        text name
        text mime
        bigint size_bytes
        text storage_path
        timestamptz added_at
    }

    EXPERIMENT_COLLABORATORS {
        uuid id PK
        uuid experiment_id FK
        uuid user_id FK
        text role "viewer / editor"
        timestamptz created_at
    }
```

Схема и ограничения — в [`supabase/01_schema.sql`](./supabase/01_schema.sql), политики — в [`supabase/02_rls.sql`](./supabase/02_rls.sql), бакет — в [`supabase/03_storage.sql`](./supabase/03_storage.sql), совместная работа — в [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql), роли доступа — в [`supabase/05_roles.sql`](./supabase/05_roles.sql).

### 3.1. Ограничения, которые дублируют валидацию

| Правило | Где закреплено |
|---|---|
| Название не пустое и ≤ 200 символов | `experiments_title_check` |
| Статус только `draft` / `in_progress` / `done` | `experiments_status_check` |
| Температура −273.15…3000 °C | `experiments_temperature_check` |
| `mass ≥ 0`, `molarMass > 0`, `equivalents > 0` | `reagents_*_check` |
| Формула ≤ 100 символов | `reagents_formula_length_check` |
| Файл ≤ 25 МБ | `attachments_size_check` |
| Владелец дочерней строки = владелец эксперимента | составные внешние ключи |
| Чтение — владелец и соавторы, запись — владелец и editor | 19 политик RLS в `public` |

Ограничение «не больше 10 реагентов» остаётся в приложении: пользователь должен видеть это сообщение в интерфейсе, а не ошибку Postgres.

### 3.2. RLS и Storage

- Row Level Security включён на всех пяти таблицах.
- У роли `authenticated` есть `select/insert/update/delete`; у `anon` прав нет.
- `experiments`, `reagents`, `products`, `attachments` читают владелец, `viewer` и `editor` (функция `can_access_experiment`). Изменять саму запись, дочерние строки и файлы может владелец и `editor` (функция `can_edit_experiment`). Удалять эксперимент и приглашать может только владелец.
- Владельца эксперимента нельзя изменить: `BEFORE UPDATE OF user_id`-триггер поднимает `42501`.
- Бакет `attachments` **приватный**, лимит 25 МБ; путь `<owner_id>/<experiment_id>/<attachment_id>`. Читать файлы может владелец и любой соавтор; загружать, обновлять и удалять — владелец и `editor`; `editor` пишет только в папку владельца.
- Публичный ключ (`publishable`/`anon`) находится в бандле — это нормально; данные защищают RLS-политики, а не секретность ключа.

---

## 4. Подключение Supabase

[`src/supabase.ts`](./src/supabase.ts) читает переменные Vite:

```dotenv
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
```

Клиент создаётся лениво через `getSupabase()`. Настройки Auth: `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`, `flowType: 'implicit'`. Если переменные не заполнены, `App` показывает экран с инструкцией, а не белый экран.

Публичный ключ попадает в JS-бандл. Секретный ключ (`sb_secret_...` / `service_role`) в браузер не кладётся: он обходит RLS.

---

## 5. Слой доступа к данным

### 5.1. Чтение списка

`loadExperiments(currentUserId)` делает один вложенный запрос:

```ts
supabase
  .from('experiments')
  .select(`
    id, user_id, title, experiment_date, status, temperature_c, duration_note, solvent,
    atmosphere, observations, conclusion, created_at, updated_at,
    reagents (id, position, formula, cas, pubchem_cid, mass, mass_unit, molar_mass,
              density, volume, volume_unit, concentration, concentration_unit,
              equivalents, is_base, is_catalyst),
    products (id, formula, cas, pubchem_cid, molar_mass, actual_yield, actual_yield_unit),
    attachments (id, product_id, scope, name, mime, size_bytes, storage_path, added_at),
    experiment_collaborators (user_id, role)
  `)
  .order('updated_at', { ascending: false });
```

Почему так:

- **Нет `.eq('user_id')`** — RLS через `can_access_experiment` возвращает и собственные записи, и совместные. Это JOIN на стороне базы; клиентский фильтр скрыл бы записи, которыми с пользователем поделились.
- **Вложенный select** — вместо нескольких запросов и ручной сборки; PostgREST возвращает реагенты, продукт и вложения вместе с экспериментом.
- **Сортировка реагентов и файлов — на клиенте.** `mapExperimentRow` сортирует реагенты по `position`, а вложения — по `added_at`. Это не зависит от того, в каком порядке PostgREST вернул вложенные строки, и не требует `order` с `referencedTable`.
- **Явный список колонок** — не тянем лишнее и не ломаемся от новых служебных полей.
- **Роль соавтора** — вложенная `experiment_collaborators (user_id, role)`: RLS отдаёт соавтору только его строку, поэтому `mapExperimentRow` сразу знает `sharedRole` без отдельного запроса.

`mapExperimentRow(row, currentUserId)` превращает строку в `Experiment`, вычисляя `ownerId`, `isShared` и `sharedRole` по строке `experiment_collaborators` для текущего пользователя; `mapAttachmentRow` — в `AttachmentMeta` (включая `storagePath`), `mapReagentRow` — в `Reagent`. Связь `products` может прийти объектом (1:1) или массивом — поддерживаются оба варианта. Числа из PostgREST могут прийти строкой (`numeric`), поэтому используется общий `numberOrNull`. После маппинга вызывается `normalizeExperiment`: недостающие поля получают безопасные значения.

### 5.2. Создание эксперимента

Порядок важен из-за внешних ключей:

1. `insert` в `experiments` с `id` из фабрики (UUID), `user_id` владельца и `.select('id, user_id, created_at, updated_at')`.
2. `insert` реагентов с `user_id` владельца, `experiment_id`, `position` и их UUID.
3. `insert` продукта (если задан) с `user_id` владельца и `.select('id')` — id нужен для файлов анализа.
4. `insert` вложений — только для копии, у которой файлы уже загружены/скопированы; `user_id` тоже владельца.

Если шаг 2–4 падает, родитель удаляется — каскад убирает уже вставленные дочерние строки. Это компенсация: клиентский Supabase-js не даёт одной транзакции на несколько запросов.

### 5.3. Обновление эксперимента

1. `update` полей `experiments` по `id` (без `user_id`: `editor` тоже должен сохранять изменения; доступ проверяет RLS); `.select('updated_at')` возвращает метку, поставленную триггером.
2. `upsert` реагентов по `id` (сохраняет `created_at` строк) с новыми `position`.
3. Удаление реагентов, которых больше нет: `delete ... not in (id…)`; если реагентов не осталось — удаляются все строки эксперимента.
4. `upsert` продукта по `experiment_id` или `delete`, если `product = null`.
5. Вложения не пересохраняются: они добавляются/удаляются отдельными операциями и уже лежат в `attachments`.

Если дочерний шаг падает после обновления родителя, приложение показывает ошибку и оставляет метку «не сохранено»; повторное сохранение идемпотентно (upsert + удаление лишних). Полной транзакционности между запросами нет — это ограничение клиентского слоя.

### 5.4. Удаление

`deleteExperiment` (только владелец):

1. читает `storage_path` всех вложений эксперимента;
2. удаляет строку `experiments` — каскад убирает реагенты, продукт, `attachments` и приглашения;
3. удаляет объекты из Storage (ошибки удаления объектов не мешают удалить запись). Файлы лежат в папке владельца, поэтому политика Storage разрешает удаление даже после исчезновения строки эксперимента.

### 5.5. Ошибки

`mapDataError` переводит ответы PostgREST в понятные тексты:

| Ситуация | Сообщение |
|---|---|
| `Failed to fetch` / network | «Нет связи с сервером Supabase…» |
| `permission denied` / RLS / 42501 | «Нет доступа к данным. Войдите заново» |
| `42703` / `PGRST204` (нет колонки `role`) | «Схема базы устарела. Примените supabase/05_roles.sql» |
| `PGRST202` (нет RPC) | «Серверная функция не найдена. Примените 04_collaboration.sql, затем 05_roles.sql» |
| `23502`, `23514`, `22P02` | «Данные не прошли проверку…» |
| `23503` (FK) | «Связанная запись не найдена…» |
| `23505` (unique) | «Такая запись уже существует» |
| истёкший JWT | «Сессия истекла. Войдите заново» |

---

## 6. Файлы

### 6.1. Путь и загрузка

Путь объекта: **`<owner_id>/<experiment_id>/<attachment_id>`**. Первый сегмент — папка владельца; `editor` тоже пишет туда. Второй и третий сегменты обеспечивают уникальность (в `attachments.storage_path` стоит `UNIQUE`). Политика Storage разрешает чтение владельцу и соавтору, запись и удаление — владельцу и `editor`; запись идёт в папку владельца.

`uploadAttachment`:

1. проверяет `file.size ≤ 25 МБ`;
2. загружает объект в бакет `attachments` (`contentType`, `upsert: false`);
3. вставляет строку в `attachments` с `user_id` владельца, `experiment_id` / `product_id`, `scope`, именем, MIME, размером и `storage_path`;
4. если вставка не удалась — удаляет уже загруженный объект (компенсация);
5. возвращает `AttachmentMeta` с `storagePath`.

### 6.2. Ограничение: только после первого сохранения

`attachments.experiment_id` — `not null` с внешним ключом. У ещё не созданного эксперимента нет строки в `experiments`, поэтому прикрепить файл нельзя. В редакторе кнопка «Прикрепить файл» заблокирована, пока запись не сохранена; подсказка объясняет почему.

Для файла анализа продукта перед вставкой вызывается `ensureProduct`: `upsert` строки `products` по `experiment_id`. Иначе внешний ключ `(product_id, experiment_id)` не даст вставить вложение.

### 6.3. Скачивание и удаление

- **Скачивание** — `storage.download(path)` авторизованным запросом; полученный `Blob` отдаётся браузеру через `URL.createObjectURL` с исходным именем.
- **Удаление файла** — сначала объект из Storage, затем строка `attachments`; доступно владельцу и `editor`, ошибки показываются в блоке вложений.
- **Удаление записи** — объекты удаляются после каскадного удаления строк (см. §5.4).

### 6.4. Дублирование

Для сохранённой записи:

1. `duplicateExperiment` создаёт копию с новыми id и без `storagePath`;
2. `copyAttachmentFile` копирует каждый объект через `storage.copy` (резервный путь — download + upload);
3. `createExperiment` вставляет копию, её реагенты, продукт и строки `attachments` с новыми путями.

Если какой-то файл скопировать не удалось, копия записи всё равно создаётся, но файл в неё не попадает; пользователь видит предупреждение. Для несохранённого черновика копия создаётся локально и уходит в базу по «Сохранить»; файлов у такого черновика ещё нет.

---

## 7. Авторизация

Кратко о потоке:

| Поток | Что происходит | Код |
|---|---|---|
| Вход | email + пароль → `signInWithPassword` → сессия SDK | `signIn` |
| Регистрация | `signUp` + `emailRedirectTo` → письмо → ссылка → `detectSessionInUrl` → `SIGNED_IN` | `signUp` |
| Google | `signInWithOAuth` → Google → callback Supabase → `redirectTo` → `detectSessionInUrl` → `SIGNED_IN` | `signInWithGoogle` |
| Выход | `signOut` → `SIGNED_OUT` → очистка состояния | `signOut` |

### 7.1. Вход и регистрация

Экран [`LoginScreen.tsx`](./src/components/LoginScreen.tsx) содержит брендинг LabProb (логотип и подзаголовок «Электронный лабораторный журнал»), две вкладки — **«Вход»** и **«Регистрация»** — и общую кнопку **«Войти через Google»**.

- **Вход** вызывает `signIn(email, password)` → `supabase.auth.signInWithPassword`.
- **Регистрация** вызывает `signUp(email, password)` → `supabase.auth.signUp({ email, password, options: { emailRedirectTo } })`. Если `Confirm email` включён, Supabase возвращает пользователя без сессии, и экран показывает «Проверьте вашу почту для подтверждения аккаунта». Если подтверждение выключено, `data.session` уже есть — приложение сразу пускает в журнал.
- Пароль при регистрации — не короче 8 символов (`validateNewPassword`), при входе длина не ограничивается, чтобы старые пароли продолжали работать.
- `Session` приложения — `{ userId, email, name }`; `toSession` берёт `user.id`, `user.email` и имя из `user_metadata` (или email).
- `mapAuthError` переводит ошибки в русский текст: неверные данные, неподтверждённая почта, существующий аккаунт, короткий пароль, выключенная регистрация/провайдер, `redirect_uri_mismatch`, отмена Google, истёкшая ссылка, лимит писем, rate limit, отсутствие сети.

### 7.2. Вход через Google

`signInWithGoogle()` вызывает:

```ts
supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    redirectTo: getAuthRedirectUrl(),
    queryParams: { prompt: 'select_account' },
  },
});
```

`getAuthRedirectUrl()` собирает адрес из `window.location.origin` и `import.meta.env.BASE_URL`:

| Среда | `redirectTo` |
|---|---|
| Прод | `https://srgkekwnew.github.io/eln-journal/` |
| Dev | `http://localhost:5173/eln-journal/` |
| Preview | `http://localhost:4173/eln-journal/` |

`BASE_URL` надёжнее `window.location.pathname`: последний может оказаться `/eln-journal/index.html` или путём будущего маршрута. Адрес возврата должен быть добавлен в Supabase → Authentication → URL Configuration → Redirect URLs, иначе Supabase молча заменит его на Site URL.

Цепочка Google: сайт → Google → `https://<project-ref>.supabase.co/auth/v1/callback` → Supabase → `redirectTo` (GitHub Pages). Поэтому в Google Cloud в **Authorized redirect URIs** указывается callback Supabase, а не адрес сайта.

### 7.3. Восстановление сессии и возврат с почты/Google

При старте `App`:

1. проверяет `isSupabaseConfigured()`;
2. подписывается на `onAuthChange` (`onAuthStateChange`);
3. вызывает `getCurrentSession()`, который сначала ждёт `auth.initialize()`, затем `auth.getSession()`;
4. после этого показывает экран входа или журнал.

В [`src/supabase.ts`](./src/supabase.ts) включён `detectSessionInUrl: true`, поэтому SDK сам разбирает токены из URL после письма или Google и сохраняет сессию. `App` получает `SIGNED_IN` через подписку, а `getCurrentSession` подстраховывает, если событие пришло раньше. `authReady` до завершения инициализации показывает «Проверяю сессию…».

Если возврат пришёл с ошибкой (истёкшая ссылка, отказ Google, неверный redirect URI), `initialize()` возвращает ошибку, `getCurrentSession` очищает параметры из адресной строки и передаёт текст в `App`; экран входа показывает его в красном баннере. Поток `implicit` выбран намеренно: ссылку из письма можно открыть на другом устройстве, тогда как PKCE требует того же браузера.

Supabase-js сам хранит сессию и обновляет токен (`persistSession: true`, `autoRefreshToken: true`), поэтому после F5 вход сохраняется. Своих ключей `eln.v1.session` / `eln.v1.user` приложение не пишет; старые mock-ключи удаляются при старте.

### 7.4. Выход

`signOut()` вызывает `supabase.auth.signOut()`. Подписка `onAuthChange` получает `SIGNED_OUT`, очищает `session`, `experiments`, `draft`, `dirty` и `errors`. Перед выходом при несохранённых правках спрашивается подтверждение.

### 7.5. Авторизация данных

Аутентификацию обеспечивает Supabase Auth, авторизацию — RLS:

- каждая строка `experiments`, `reagents`, `products`, `attachments` принадлежит `user_id`; в `experiment_collaborators` хранится пара «эксперимент — приглашённый пользователь» и роль `viewer`/`editor`;
- чтение разрешено владельцу, `viewer` и `editor`; изменение — владельцу и `editor`; удаление записи и приглашения — только владельцу;
- вложенные таблицы дополнительно защищены составными внешними ключами;
- Storage-политики разрешают чтение владельцу и всем соавторам, запись/удаление — владельцу и `editor`; запись идёт в папку владельца;
- `service_role` в браузере не используется.

Клиент не является доверенной границей: даже если в коде убрать фильтр `.eq('user_id')`, база не отдаст строки без приглашения.

---

## 8. Последовательности

### 8.1. Сохранение нового эксперимента

```mermaid
sequenceDiagram
    actor U as Пользователь
    participant E as ExperimentEditor
    participant A as App.tsx
    participant V as validation.ts
    participant ST as storage.ts
    participant DB as Supabase PostgreSQL

    U->>E: «Сохранить»
    E->>A: onSave()
    A->>V: validateExperiment(draft)
    V-->>A: errors
    alt есть ошибки
        A->>E: setErrors
        E-->>U: красные поля, записи нет
    else ошибок нет
        A->>ST: createExperiment(userId, draft)
        ST->>DB: insert experiments (user_id) ... select id
        DB-->>ST: id, created_at, updated_at
        ST->>DB: insert reagents (position 0…)
        ST->>DB: insert products (если задан)
        ST->>DB: insert attachments (только у копии)
        alt дочерняя вставка упала
            ST->>DB: delete experiment (каскад)
            ST-->>A: error
            A-->>U: баннер, черновик цел
        else всё хорошо
            ST-->>A: сохранённый Experiment
            A->>A: upsert в списке, setDraft, dirty = false
            A-->>U: карточка в списке, метка «не сохранено» исчезла
        end
    end
```

### 8.2. Прикрепление файла

```mermaid
sequenceDiagram
    actor U as Пользователь
    participant AT as Attachments.tsx
    participant A as App.tsx
    participant F as files.ts
    participant SG as Supabase Storage
    participant DB as Supabase PostgreSQL

    U->>AT: выбрать файл
    AT->>AT: size ≤ 25 МБ?
    AT->>A: onAdd(meta, file)
    A->>A: запись сохранена?
    alt черновик не сохранён
        A-->>U: «Сначала сохраните запись»
    else запись есть
        A->>F: uploadAttachment(...)
        F->>SG: upload(owner_id/experiment_id/attachment_id)
        F->>DB: insert attachments (user_id, scope, storage_path)
        alt insert упал
            F->>SG: remove(object)
            F-->>A: error
        else успех
            F-->>A: meta + storagePath
            A->>A: добавить в draft, dirty = true
        end
    end
```

### 8.3. Приглашение соавтора

```mermaid
sequenceDiagram
    actor U as Владелец
    participant SD as ShareDialog.tsx
    participant A as App.tsx
    participant ST as storage.ts
    participant DB as Supabase PostgreSQL

    U->>SD: «Поделиться» → email коллеги и роль
    SD->>SD: validateEmail + выбор роли (editor по умолчанию)
    SD->>ST: shareExperiment(experimentId, email, role)
    ST->>DB: rpc share_experiment(p_experiment_id, p_email, p_role)
    DB->>DB: проверить владельца, роль и найти auth.users по email
    alt пользователь не найден
        DB-->>ST: user_not_found
        ST-->>SD: error
        SD-->>U: красное сообщение
    else найден
        DB->>DB: insert/update experiment_collaborators (role)
        DB-->>ST: ok / updated / already_shared
        ST-->>SD: success
        SD-->>U: зелёное сообщение
    end
```

---

## 9. Ограничения текущей реализации

- **Нужна сеть для данных.** Service Worker кэширует оболочку, но Supabase Auth/PostgREST/Storage не кэшируются: без сети журнал не загружается, сохранение и файлы недоступны. Офлайн-очереди нет.
- **Free-план Supabase может «уснуть».** После простоя проект нужно разбудить в Dashboard; данные не теряются.
- **Нет автоматической миграции** старых данных из `localStorage`/`IndexedDB`. Ключи прошлой версии не читаются; mock-ключи чистятся.
- **Нет сброса пароля, OTP-кода и административных ролей** в интерфейсе: восстановление пароля и управление пользователями делаются в Supabase Dashboard. Роли доступа к совместным записям (`viewer`/`editor`) есть.
- **Совместная работа — без realtime.** Соавтор видит приглашение и изменения только после перезагрузки/повторной загрузки списка; одновременное редактирование разрешается по принципу «последний сохранивший побеждает». Роль меняется повторным приглашением; после смены роли соавтору нужна перезагрузка, чтобы интерфейс обновился. Отзыва доступа через интерфейс нет (только SQL).
- **Нет транзакции на всё сохранение.** Родитель и дочерние строки пишутся последовательными запросами; при сбое возможна частично обновлённая запись. Компенсация есть только для создания.
- **Вложения — после первого сохранения** (см. §6.2).
- **Файлы ≤ 25 МБ**, суммарный объём ограничен квотой проекта Supabase.
- **Структуры только показываются** для соединений PubChem; рисования и загрузки структур из файлов нет.
- **Стехиометрия 1:1**, коэффициенты уравнения не учитываются.
- **E2E-smoke есть, но OAuth и почта в нём не автоматизированы:** Playwright проверяет вход по паролю и CRUD; регистрацию, письмо и Google проходят вручную.

---

## 10. Соответствие PRD и что осталось

### 10.1. Что изменилось при переходе на Supabase

| Было | Стало |
|---|---|
| `localStorage` `eln.v1.experiments` | таблицы `experiments`, `reagents`, `products`, `attachments`, `experiment_collaborators` |
| `IndexedDB` `eln-files` | бакет `attachments` + таблица `attachments` |
| mock-вход, три вкладки, сессия в `localStorage` | Supabase Auth: вход, регистрация с письмом, Google OAuth, сессия SDK |
| все записи «ничьи» | `user_id`, RLS и приглашения соавторов |
| сборка мусора файлов при старте | удаление объектов вместе с записью/файлом |
| вложения до сохранения | только после первого сохранения |
| дублирование как черновик | сохранённая запись копируется сразу, файлы — через Storage |

### 10.2. Что осталось за пределами v1

См. §5 PRD: сброс пароля, OTP-код, административные роли, realtime, офлайн, импорт старых данных, экспорт, рисование структур, шаблоны и проекты. Совместная работа через приглашения и роли доступа `viewer`/`editor` входят в v1; realtime и одновременное редактирование без перезагрузки — нет.

### 10.3. Мелочи, которые стоит знать

- В интерфейсе продукта единицы выхода — только «г» и «мг»; в модели и базе допустимы `g` / `mg` / `kg`.
- Сортировка списка — только по `updated_at` (новые сверху).
- Размер миниатюры структуры в PRD — 64×64; в `DESIGN.md` — 72×72.
- `isBase`, `density`, `volume`, `concentration` остаются зарезервированными: читаются, хранятся, но в расчётах и UI не используются.
- Мобильная граница — `768 px` (`md` в Tailwind): на `767 px` ещё одна панель, на `768 px` уже две. Список в двухпанельном режиме — `320 px`.
- Service Worker и манифест генерируются только в `vite build`; `vite dev` их не отдаёт. Для проверки PWA нужен `preview` или GitHub Pages.

Актуальная точка истины по устройству — этот документ; по требованиям — [`PRD.md`](./PRD.md). При следующем изменении поведения сначала правится PRD (см. [`AGENTS.md`](./AGENTS.md)).
