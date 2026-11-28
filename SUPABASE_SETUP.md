# Подключение Supabase — база, вход и Google OAuth

> **Для кого этот файл.** Для того, кто раньше не работал с Supabase и хочет пройти путь «пустой аккаунт → рабочая база с защитой строк» без магии. Все шаги — руками, через сайт Supabase, с проверкой после каждого этапа.

> **Что делает этот шаг.** Готовит **базу данных**: пять таблиц, внешние ключи, Row Level Security, приватный бакет Storage и двух тестовых пользователей. Там же — настройка **регистрации с подтверждением почты и входа через Google** (§11). Приложение уже подключено к этому проекту: записи и файлы хранятся в Supabase, вход идёт через Supabase Auth. Инструкция остаётся актуальной для нового проекта или для повторной проверки.

---

## 1. Что уже создано и что дальше

| Файл | Что это |
|---|---|
| [`supabase/01_schema.sql`](./supabase/01_schema.sql) | Таблицы `experiments`, `reagents`, `products`, `attachments`, внешние ключи, ограничения, индексы, триггер `updated_at` |
| [`supabase/02_rls.sql`](./supabase/02_rls.sql) | Права (`GRANT`) и базовый Row Level Security: политики `SELECT` / `INSERT` / `UPDATE` / `DELETE` «только свои строки»; `04_collaboration.sql` расширяет их до «владелец или соавтор», `05_roles.sql` добавляет роли `viewer`/`editor` |
| [`supabase/03_storage.sql`](./supabase/03_storage.sql) | **Обязательный:** приватный бакет `attachments` для файлов и политики Storage. Без него загрузка вложений вернёт ошибку |
| [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql) | **Для совместной работы:** таблица `experiment_collaborators`, RLS «владелец или соавтор», RPC приглашения по email и доступ к файлам соавторов |
| [`supabase/05_roles.sql`](./supabase/05_roles.sql) | **Роли доступа:** колонка `experiment_collaborators.role` (`viewer`/`editor`), RLS «чтение всем соавторам, запись — editor», RPC `share_experiment` с `p_role` |
| [`supabase/06_fix_roles.sql`](./supabase/06_fix_roles.sql) | **Исправление 403 после 05:** полный сброс функций, GRANT'ов и политик доступа; применять только если после `05_roles.sql` владелец получает 403 |
| [`supabase/07_final_fix.sql`](./supabase/07_final_fix.sql) | **Финальное исправление 403:** удаляет все политики и создаёт простые политики без функций, только с прямыми подзапросами и `auth.uid()` |
| [`.env.example`](./.env.example) | Шаблон переменных окружения (хранится в git) |
| [`.env.local`](./.env.local) | Ваши реальные значения (в git не попадает) |
| `SUPABASE_SETUP.md` | Этот файл |

Дальше по порядку: создать проект → узнать адрес и ключ → прописать их в `.env.local` → применить SQL → создать двух пользователей → проверить, что RLS разделяет данные → настроить Email и Google (§11).

---

## 2. Создать проект в Supabase Dashboard

Понадобится: браузер, аккаунт на [supabase.com](https://supabase.com) (можно войти через GitHub или Google), 20–30 минут. Ничего устанавливать не нужно — всё делается в браузере.

**Шаг 1.** Откройте <https://supabase.com/dashboard> и войдите. При первом входе Supabase попросит создать **организацию** (Organization): имя любое (например, `eln`), план — **Free**, остальное по умолчанию → **Create organization**.

**Шаг 2.** Кнопка **New project** (на странице организации или на главной).

**Шаг 3.** Заполните форму:

| Поле | Что указать |
|---|---|
| **Organization** | ваша организация |
| **Project name** | `eln-journal` (латиницей, без пробелов) |
| **Database Password** | нажмите **Generate a password** и **сохраните его в менеджер паролей**. В браузерном приложении этот пароль не нужен, но без него нельзя подключиться к базе напрямую и нельзя восстановить доступ. Сменить потом: Settings → Database → Reset database password |
| **Region** | ближайший к вам, для Москвы — **Central EU (Frankfurt)** (`eu-central-1`). Регион потом не меняется: проще пересоздать проект |
| **Plan** | Free |

**Шаг 4.** **Create new project** и подождите 1–2 минуты, пока проект готовится (Provisioning). Откроется страница проекта.

**Шаг 5. Проверка.** Слева видно меню: **Table Editor**, **SQL Editor**, **Database**, **Authentication**, **Storage**, **Settings**. Всё, что нам нужно, находится здесь.

> **Про бесплатный план.** Проект на Free «засыпает» после примерно недели без запросов. Проснуться: зайти в проект, нажать **Restore project**, подождать пару минут. Данные при этом не теряются, но перед защитой лучше не оставлять проект спящим.

---

## 3. Как устроена база (короткое объяснение перед применением)

### 3.1. Пять таблиц и связи

```mermaid
erDiagram
    AUTH_USERS ||--o{ EXPERIMENTS : "user_id"
    AUTH_USERS ||--o{ EXPERIMENT_COLLABORATORS : "user_id"
    EXPERIMENTS ||--o{ EXPERIMENT_COLLABORATORS : "experiment_id"
    EXPERIMENTS ||--o{ REAGENTS : "1 : N, position"
    EXPERIMENTS ||--o| PRODUCTS : "1 : 1"
    EXPERIMENTS ||--o{ ATTACHMENTS : "scope = experiment"
    PRODUCTS ||--o{ ATTACHMENTS : "scope = product"

    EXPERIMENTS {
        uuid id PK
        uuid user_id FK "→ auth.users"
        text title
        date experiment_date
        text status "draft / in_progress / done"
        numeric temperature_c
        text observations
        text conclusion
        timestamptz created_at
        timestamptz updated_at
    }

    REAGENTS {
        uuid id PK
        uuid user_id FK
        uuid experiment_id FK
        integer position "порядок строки"
        text formula
        text cas
        integer pubchem_cid
        numeric mass
        numeric molar_mass
        numeric equivalents
        boolean is_catalyst
    }

    PRODUCTS {
        uuid id PK
        uuid user_id FK
        uuid experiment_id FK "UNIQUE"
        numeric molar_mass
        numeric actual_yield
        text actual_yield_unit
    }

    ATTACHMENTS {
        uuid id PK
        uuid user_id FK
        uuid experiment_id FK
        uuid product_id FK "для спектров"
        text scope "experiment / product"
        text name
        bigint size_bytes
        text storage_path
    }

    EXPERIMENT_COLLABORATORS {
        uuid id PK
        uuid experiment_id FK
        uuid user_id FK "приглашённый"
        timestamptz created_at
    }
```

Пятая таблица `experiment_collaborators` хранит приглашения: `experiment_id` → `experiments(id)`, `user_id` → `auth.users(id)`, уникальная пара. Владельцем записи остаётся `experiments.user_id`.

Как модель приложения соотносится с таблицами:

| В приложении (см. [`ARCHITECTURE.md`](./ARCHITECTURE.md), §2) | В базе |
|---|---|
| `Experiment.reagents[]` — массив внутри записи | таблица `reagents`, у каждой строки `experiment_id` и `position` |
| `Experiment.product` — объект или `null` | таблица `products`, строка есть → продукт задан, строки нет → `null` |
| `Experiment.attachments[]` | `attachments` с `scope = 'experiment'` |
| `Product.productAttachments[]` | `attachments` с `scope = 'product'` и заполненным `product_id` |
| `AttachmentMeta.id` + `storagePath` | `attachments.id` + путь к файлу в Storage (`storage_path`) |

### 3.2. Пять решений, которые стоит понимать

1. **`user_id` есть в каждой базовой таблице.** Не только у `experiments`. У `reagents`, `products`, `attachments` это всегда владелец эксперимента; доступ к ним проверяется через `experiment_id` и `can_access_experiment`. В `experiment_collaborators` `user_id` — приглашённый. Ссылка `user_id → auth.users(id)` с `on delete cascade`: удалили пользователя в Authentication → вместе с ним ушли его записи и приглашения.

2. **Составные внешние ключи защищают от «своего реагента в чужом опыте».** У `reagents` не просто `experiment_id → experiments(id)`, а `(experiment_id, user_id) → experiments(id, user_id)`. База физически не даст создать строку, у которой владелец не совпадает с владельцем эксперимента, — даже если в коде потом будет ошибка. То же у `products` и `attachments`; у вложения ещё и `(product_id, experiment_id) → products(id, experiment_id)`, чтобы спектр нельзя было привязать к продукту другого опыта.

3. **`position` вместо порядка массива.** Перетаскивание реагентов (dnd-kit) должно сохраняться, а в реляционной таблице «порядок строк» — понятие условное. Поэтому номер строки лежит в поле.

4. **`numeric`, а не `float`.** Массы и молярные массы нельзя округлять: `0.1 + 0.2` во `float` даёт `0.30000000000000004`. `numeric` хранит десятичное значение точно.

5. **Вычисляемые величины не хранятся.** Моли `n`, теоретический выход, выход в процентах и «лимитирующий реагент» считаются на лету (`src/calculations.ts`), как и раньше: в базе только введённые пользователем значения. Это правило проекта (PRD §9), и оно не меняется при переезде на сервер.

Дополнительно: перечисления (`status`, единицы измерения, `scope`) сделаны как `text` + `CHECK`, а не как `enum` — такой список проще дополнить одной командой и он читается глазами в Table Editor.

### 3.3. Что именно проверяет база

| Правило | Где закреплено |
|---|---|
| Название не пустое и ≤ 200 символов | `experiments_title_check` |
| Статус — только `draft` / `in_progress` / `done` | `experiments_status_check` |
| Температура в диапазоне −273.15…3000 °C | `experiments_temperature_check` |
| `mass ≥ 0`, `molarMass > 0`, `equivalents > 0` | `reagents_*_check` |
| Формула ≤ 100 символов | `reagents_formula_length_check` |
| Файл ≤ 25 МБ | `attachments_size_check` (26 214 400 байт) |
| Владелец строки = владелец эксперимента | составные внешние ключи |
| Чтение — владелец и соавторы, запись — владелец и editor | политики RLS |
| Владельца эксперимента нельзя изменить | триггер `experiments_owner_immutable` |

Лимит «не больше 10 реагентов» оставлен приложению: в базе это проверяется неудобно (нужен триггер), а сообщение «Не больше 10 реагентов в одной записи» пользователь должен видеть в интерфейсе, а не в виде ошибки Postgres.

---

## 4. Где взять `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY`

Это две строки, по которым приложение понимает, **куда** и **под каким публичным ключом** обращаться.

**Шаг 1.** В проекте Supabase откройте **Settings** (шестерёнка внизу слева) → **API Keys**. Если такого пункта нет, ищите **Data API** / **API** — в разных версиях дашборда раздел называется по-разному.

**Шаг 2. Адрес проекта (`VITE_SUPABASE_URL`).** Он же **Project URL** — в разделе **Settings → Data API** (или в диалоге **Connect** в шапке проекта). Вид:

```text
https://abcdefghijklmno.supabase.co
```

Копируйте **без завершающего слэша**.

**Шаг 3. Публичный ключ (`VITE_SUPABASE_ANON_KEY`).** В **Settings → API Keys** это **Publishable key**, вид `sb_publishable_xxxxxxxxxxxx`. На старых проектах и в старых инструкциях тот же ключ называется **anon public** — длинная строка, начинающаяся на `eyJ...`.

Что выбрать:

| Ключ | Брать? | Почему |
|---|---|---|
| **Publishable** (`sb_publishable_...`) | **да**, если есть | новый формат, рекомендуется Supabase |
| **anon public** (`eyJ...`) | да, если publishable нет | тот же уровень доступа; Supabase отключит legacy-ключи только в начале 2027 года |
| **Secret** (`sb_secret_...`) / **service_role** | **нет, никогда** | обходит RLS: попав в браузер, отдаст любому все данные проекта |

> **Почему публичный ключ можно показывать.** Он не даёт доступа к данным сам по себе: он лишь говорит «это клиент проекта». Что именно увидит и сможет изменить вошедший пользователь, решают политики RLS из `02_rls.sql`. Поэтому «ключ лежит в JS-бандле» — это норма, а «ключ лежит в бандле, а политик нет» — авария.

**Шаг 4.** Откройте в редакторе файл [`.env.local`](./.env.local) в корне проекта (он уже создан) и впишите значения:

```dotenv
VITE_SUPABASE_URL=https://abcdefghijklmno.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxxxxxxxxxxxxxx
```

Правила, на которых легко споткнуться:

- **без кавычек**, без пробелов вокруг `=`, без `;` в конце;
- имя переменной — ровно `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` (Vite отдаёт в браузер только переменные с префиксом `VITE_`);
- адрес — **без** `/` на конце и **без** `/rest/v1`;
- `.env.local` в git не попадает — это проверено в [`.gitignore`](./.gitignore). Файл `.env.example` нужен, чтобы другой человек знал, какие переменные заполнить;
- Vite читает `.env.local` **только при запуске**. После правки перезапустите dev-сервер (`Ctrl+C`, затем `.\run.cmd dev`).

**Шаг 5. Проверка.** В файле нет пустых значений, нет слова «ВАШ», ключ начинается на `sb_publishable_` или `eyJ`. После заполнения перезапустите dev-сервер: приложение читает эти переменные при старте.

---

## 5. Применить SQL-скрипты

**Шаг 1.** В левом меню проекта — **SQL Editor** → **New query** (или `Ctrl+E`).

**Шаг 2.** Откройте [`supabase/01_schema.sql`](./supabase/01_schema.sql) в любом редакторе, выделите **весь** текст (`Ctrl+A`), скопируйте и вставьте в окно SQL Editor. Нажмите **Run** (или `Ctrl+Enter`).

**Шаг 3.** Ожидаемый результат: зелёное **Success. No rows returned**. Если появилось красное сообщение — не запускайте второй файл, сначала разберитесь (см. §9).

**Шаг 4.** Новый запрос (**New query**) → вставьте целиком [`supabase/02_rls.sql`](./supabase/02_rls.sql) → **Run** → снова **Success. No rows returned**.

**Шаг 5.** Новый запрос → [`supabase/03_storage.sql`](./supabase/03_storage.sql) → **Run** → **Success. No rows returned**.

**Шаг 6.** Новый запрос → [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql) → **Run** → **Success. No rows returned**.

**Шаг 6б.** Новый запрос → [`supabase/05_roles.sql`](./supabase/05_roles.sql) → **Run** → **Success. No rows returned**.

**Шаг 7. Проверка сразу в трёх местах:**

- **Table Editor** (слева): в схеме `public` появились пять таблиц — `experiments`, `reagents`, `products`, `attachments`, `experiment_collaborators`;
- у каждой таблицы стоит пометка **RLS enabled** (замочек / надпись `RLS`);
- **Database → Policies** (или **Authentication → Policies** в некоторых версиях): **19 политик в `public`** (4 + 4 + 4 + 4 + 3) и **4 политики Storage** для бакета `attachments`.

Порядок важен: `02_rls.sql` включает защиту, `03_storage.sql` создаёт бакет, `04_collaboration.sql` включает соавторов, `05_roles.sql` добавляет роли. Если повторно применить `04_collaboration.sql`, он вернёт старые политики — после него снова примените `05_roles.sql`. Не оставляйте проект в промежуточном состоянии.

> **Скрипты можно запускать повторно.** Все четыре написаны идемпотентно: `create table if not exists`, `drop policy if exists`, `create index if not exists`. Данные при повторном запуске не удаляются и не перезаписываются.

> **Альтернатива для продвинутых.** То же самое делается через Supabase CLI (`supabase link`, `supabase db push`), если положить файлы в `supabase/migrations/`. Для задания достаточно SQL Editor — не усложняйте.

---

## 6. Создать двух тестовых пользователей

Нам нужны два настоящих пользователя Supabase Auth: на них проверяется, что один не видит данные другого. Почта на домене `example.test` — зарезервированный домен, письма никуда не уйдут, и это правильно: мы не хотим рассылать ничего настоящего.

**Шаг 1.** Левое меню → **Authentication** → **Users**.

**Шаг 2.** Кнопка **Add user** → **Create new user**.

**Шаг 3.** Заполните:

| Поле | Значение |
|---|---|
| **Email** | `anna@example.test` |
| **Password** | `Test1234!` (9 символов; в проекте стоит минимум 8) |
| **Auto Confirm User** | **включить** (переключатель должен быть активен) |

Почему важен **Auto Confirm User**: без него пользователь создаётся неподтверждённым, и вход вернёт ошибку *«Email not confirmed»*. Письмо с подтверждением на `example.test` не придёт никогда.

**Шаг 4.** **Create user**. В списке появился пользователь, статус — **Confirmed**.

**Шаг 5.** Повторите шаги 2–4 для второго пользователя:

| Email | Password | Зачем |
|---|---|---|
| `anna@example.test` | `Test1234!` | первый пользователь |
| `boris@example.test` | `Test1234!` | второй, для проверки изоляции |

**Шаг 6 (важно для регистрации).** Оставьте подтверждение почты **включённым**: **Authentication → Sign In / Providers → Email** → **Confirm email** должен быть **включён** → **Save**. Именно в этом режиме приложение показывает «Проверьте вашу почту для подтверждения аккаунта». Если подтверждение выключить, `signUp` сразу вернёт сессию и человек попадёт в журнал без письма. Подробная настройка Email и Google — в §11.

**Шаг 7. Скопируйте UUID обоих пользователей.** В таблице Users есть колонка **UID** (или откройте пользователя — там будет `id`). Они понадобятся в §7, чтобы «примерить» роль пользователя. UUID выглядит так: `3f1a2b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b`.

> **Это настоящие аккаунты.** Пароль `Test1234!` годится только для учебного проекта с тестовыми данными. Если в проекте появятся реальные записи — заведите нормальные пароли и не публикуйте их.

---

## 7. Проверить, что RLS действительно разделяет данные

### 7.1. Почему обычный `select` в SQL Editor ничего не доказывает

SQL Editor подключается к базе ролью `postgres`, а у неё есть атрибут `BYPASSRLS`: **она обходит политики**. Поэтому запрос `select * from experiments;` в SQL Editor покажет строки всех пользователей, даже если политики идеальны. Проверять надо «из-под пользователя».

### 7.2. Способ А — кнопка Role в SQL Editor

В новой версии SQL Editor в панели над запросом есть переключатель **Role** (по умолчанию `postgres`). Нажмите его → **Authenticated** → выберите пользователя (например, `anna@example.test`) → **Run**. Запрос выполнится от имени этого пользователя, с его `auth.uid()`, и вы увидите ровно то, что увидит приложение.

Если такого переключателя нет — способ Б.

### 7.3. Способ Б — «примерить» пользователя через SQL

Это тот же механизм, который использует сама кнопка Role: внутри транзакции переключаем роль на `authenticated` и подставляем JWT-claims пользователя. `auth.uid()` читает `sub` из `request.jwt.claims`.

**Подготовка: по одной записи каждому пользователю.** Выполните в SQL Editor (роль `postgres`, поэтому `user_id` указываем явно — `auth.uid()` здесь пуст, и значение по умолчанию не сработает):

```sql
-- Вставляем по одному опыту каждому тестовому пользователю.
insert into public.experiments (user_id, title, experiment_date)
select id, 'Синтез аспирина (Анна)', current_date
from auth.users
where email = 'anna@example.test';

insert into public.experiments (user_id, title, experiment_date)
select id, 'Опыт Бориса', current_date
from auth.users
where email = 'boris@example.test';
```

> Если вставка сообщает `INSERT 0 0` — строк не добавлено: email не совпадает с созданным в §6 (проверьте `Authentication → Users`).

**Проверка 1 — чтение от имени Анны.** Подставьте **UUID Анны** из §6 (в кавычках, в формате UUID). Блок нужно выполнить **целиком, одной транзакцией**: `set local` действует только до конца транзакции, поэтому если запускать строки по одной, роль «сбросится» и проверка ничего не покажет.

```sql
begin;

-- Дальше все запросы идут от имени вошедшего пользователя.
set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-АННЫ","role":"authenticated"}';

-- 1. Кто я для базы (должен вернуться UUID Анны):
select auth.uid() as "я";

-- 2. Сколько записей я вижу. Ожидается 1 — только своя.
select count(*) as "вижу записей" from public.experiments;

rollback;
```

Ожидается: сначала UUID Анны, затем `1`. Если вернулось `2` — политика не работает (проверьте, что `02_rls.sql` выполнен полностью). Если вернулось `0` — запись не вставилась на предыдущем шаге или UUID подставлен от другого пользователя.

**Проверка 2 — попытка записать «за Бориса».** Это отдельный блок: он специально заканчивается ошибкой.

```sql
begin;

set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-АННЫ","role":"authenticated"}';

-- Ожидается ОШИБКА:
-- new row violates row-level security policy for table "experiments"
insert into public.experiments (user_id, title, experiment_date)
values ('UUID-БОРИСА', 'Подлог', current_date);

rollback;
```

Ошибка `new row violates row-level security policy` — **это успех**: политика не дала записать строку от чужого имени. Из-за ошибки `rollback;` в том же запуске, скорее всего, уже не выполнится, и SQL Editor может написать `current transaction is aborted`. Выполните `rollback;` **отдельным запросом** — и транзакция закроется. Строка «Подлог» в базе не появится: транзакция прервана.

**Проверка 3 — глазами анонима:**

```sql
begin;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select count(*) from public.experiments;   -- ожидается: permission denied for table experiments
rollback;
```

Аноним не должен видеть вообще ничего: у роли `anon` нет ни прав на таблицы, ни политик.

**Проверка 4 — совместный доступ.** Сначала от имени Анны пригласите Бориса (подставьте UUID эксперимента Анны и email Бориса):

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-АННЫ","role":"authenticated"}';

select public.share_experiment('UUID-ЭКСПЕРИМЕНТА-АННЫ', 'boris@example.test', 'viewer');
-- ожидается: ok (или updated, если приглашение уже было)

commit;
```

Затем от имени Бориса проверьте, что он видит запись Анны (у Бориса есть и своя запись из подготовки выше):

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-БОРИСА","role":"authenticated"}';

select count(*) as "вижу запись Анны"
from public.experiments
where title = 'Синтез аспирина (Анна)';
-- ожидается: 1 (запись Анны, которой с ним поделились)

select count(*) as "всего вижу"
from public.experiments;
-- ожидается: 2 (своя запись + запись Анны)

rollback;

-- Проверка 5 — viewer не может изменить запись.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-БОРИСА","role":"authenticated"}';

update public.experiments
set title = title
where id = 'UUID-ЭКСПЕРИМЕНТА-АННЫ';
-- ожидается: UPDATE 0 (RLS не даёт viewer писать)

rollback;

-- Проверка 6 — повторное приглашение меняет роль на editor.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-АННЫ","role":"authenticated"}';

select public.share_experiment('UUID-ЭКСПЕРИМЕНТА-АННЫ', 'boris@example.test', 'editor');
-- ожидается: updated

commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"UUID-БОРИСА","role":"authenticated"}';

update public.experiments
set title = title
where id = 'UUID-ЭКСПЕРИМЕНТА-АННЫ';
-- ожидается: UPDATE 1 (editor может писать)

rollback;
```

Если `share_experiment` вернула `user_not_found` — проверьте email в `Authentication → Users`. Если Борис видит `0` — не выполнен `04_collaboration.sql` или `05_roles.sql` либо приглашение не создалось. После проверки удалите тестовую запись — приглашение уйдёт каскадом.

**Уборка.** Тестовые записи можно оставить для ручной проверки в приложении или удалить:

```sql
delete from public.experiments
where title in ('Синтез аспирина (Анна)', 'Опыт Бориса');
```

Удаление эксперимента каскадно уберёт его реагенты, продукт и вложения — внешние ключи с `on delete cascade`.

### 7.4. Что означают ошибки (краткая шпаргалка)

| Сообщение | Что значит | Что делать |
|---|---|---|
| `permission denied for table experiments` | нет `GRANT` — не выполнен `02_rls.sql` (или выполнен частично) | выполнить `02_rls.sql` целиком |
| `new row violates row-level security policy` | `user_id` в запросе ≠ `auth.uid()` | проверить, что вошли под нужным пользователем, и не передавать чужой `user_id` |
| `select` вернул `[]`, хотя строки есть | политика `SELECT` отфильтровала всё: строки чужие либо `auth.uid()` пуст (не вошли) | войти заново, проверить `auth.uid()` |
| `relation "public.experiments" does not exist` | не выполнен `01_schema.sql` или скрипт применён в другом проекте | сверить URL проекта в `.env.local` и в дашборде |
| `function public.share_experiment does not exist` | не выполнен `04_collaboration.sql` | применить `04_collaboration.sql`, затем `05_roles.sql` |
| `column experiment_collaborators.role does not exist` | не выполнен `05_roles.sql` | применить `05_roles.sql` целиком |
| 403 Forbidden после `05_roles.sql` | политики и GRANT'ы рассинхронизированы | применить `06_fix_roles.sql` целиком |
| 403 Forbidden остаётся после `06_fix_roles.sql` | рекурсия/сложные функции в политиках или остались старые политики | применить `07_final_fix.sql` целиком |
| Соавтор не видит запись | нет строки в `experiment_collaborators` или не выполнены `04`/`05` | проверить приглашение, политики `04` и `05` |

---

## 8. Файлы: бакет `attachments` (обязательный шаг)

Без этого раздела приложение работает с записями, но **не сможет загружать файлы**: таблица `attachments` ссылается на объект в Storage, а политики бакета проверяют владельца.

Что он делает:

- создаёт **приватный** бакет `attachments` (`public = false`, лимит 25 МБ на файл);
- путь строится как `<owner_id>/<experiment_id>/<attachment_id>`; владелец читает, загружает и удаляет все файлы; соавтор с ролью `editor` — читает, загружает (в папку владельца) и удаляет; `viewer` — только читает. Политики обновляются в `04_collaboration.sql` и `05_roles.sql`.

**Как применить.** SQL Editor → новый запрос → [`supabase/03_storage.sql`](./supabase/03_storage.sql) → **Run**. Затем обязательно примените [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql) (чтение и запись соавторов) и [`supabase/05_roles.sql`](./supabase/05_roles.sql) (запись и удаление только для `editor`).

Если SQL вернул ошибку **«must be owner of table objects»**, значит, у роли SQL Editor нет прав на таблицы схемы `storage`. Тогда то же самое делается мышкой:

1. **Storage** → **New bucket** → имя `attachments`, **Public bucket — выключено** → **Create bucket**;
2. **Storage → Policies → New policy** → четыре политики (Select / Insert / Update / Delete) по условиям из [`supabase/04_collaboration.sql`](./supabase/04_collaboration.sql) и [`supabase/05_roles.sql`](./supabase/05_roles.sql): владелец и соавтор читают, владелец и `editor` пишут и удаляют, `viewer` — только читает.

Оба пути эквивалентны — выберите тот, который у вас работает.

---

## 9. Если что-то не работает

| Симптом | Причина | Решение |
|---|---|---|
| В SQL Editor: `syntax error at or near ...` | скопирован не весь файл или обрезался комментарий | `Ctrl+A` в файле, скопировать целиком, вставить заново |
| `type "auth.users" does not exist` | скрипт применён не в проекте Supabase (например, в локальном Postgres) | применять только в SQL Editor проекта Supabase |
| `permission denied to create extension` | не нужно: `gen_random_uuid()` встроен в PostgreSQL 13+ | ничего не делать, расширения не требуются |
| В Table Editor нет таблиц | `01_schema.sql` не выполнен или выполнен в другом проекте | проверить имя проекта в шапке дашборда, выполнить скрипт заново |
| У таблиц нет пометки RLS | не выполнен `02_rls.sql` | выполнить его целиком |
| `permission denied for table ...` из приложения | нет прав роли `authenticated` | выполнить `02_rls.sql` (там `GRANT`) |
| `Invalid API key` | в `.env.local` ключ от другого проекта или лишние кавычки/пробелы | сверить URL и ключ в Settings → API Keys |
| `supabaseUrl is required` | `.env.local` пуст или dev-сервер не перезапущен | заполнить файл, `Ctrl+C`, снова `.\run.cmd dev` |
| Вход: `Email not confirmed` | у пользователя не включён **Auto Confirm User** | удалить пользователя и создать заново с включённым переключателем, либо подтвердить вручную в карточке пользователя |
| Вход: `Invalid login credentials` | нет такого пользователя или неверный пароль | сверить email/пароль в Authentication → Users |
| `Password should be at least 8 characters` | слишком короткий пароль | взять пароль от 8 символов |
| Вход: `Email rate limit exceeded` | встроенный почтовый сервис Supabase ограничивает отправку | подождать (обычно до часа), проверить Authentication → Logs; для реальных пользователей подключить SMTP (§11.6) |
| `redirect_uri_mismatch` в Google | в Google Cloud указан не тот redirect URI | вставить ровно `https://xmkkhgxxuevqtwbzsnlh.supabase.co/auth/v1/callback`, без слэша и без пути сайта (§11.4) |
| `Provider is not enabled` | провайдер Google выключен в Supabase | Authentication → Sign In / Providers → Google → Enable → Save (§11.5) |
| После Google вернуло на `localhost`, хотя открыт прод | в Supabase не разрешён прод-адрес или Site URL указывает на localhost | Authentication → URL Configuration: Site URL и Redirect URLs — прод-адрес из §11.2 |
| После ссылки из письма снова экран входа | не задеплоена сборка с `detectSessionInUrl`, ссылка истекла или шаблон письма ведёт не туда | проверить сборку, запросить новое письмо, вернуть `{{ .ConfirmationURL }}` в шаблоне (§11.3) |
| Письмо не приходит | спам, лимит встроенной почты, неверный шаблон или SMTP | проверить «Спам», Authentication → Logs, шаблон Confirm signup, при необходимости SMTP |
| Проект «не отвечает» после недели простоя | Free-план усыпил проект | **Restore project**, подождать 1–2 минуты |
| `duplicate key value violates unique constraint "attachments_storage_path_key"` | два файла получили одинаковый `storage_path` | путь должен включать `attachment_id` (он уникален) |
| `insert or update on table "attachments" violates foreign key constraint` | `experiment_id` / `product_id` не существует или принадлежит другому пользователю | сначала создать эксперимент, затем вложение |
| `current transaction is aborted, commands ignored until end of transaction block` | в прошлом запуске была ошибка (например, ожидаемая в §7.3), транзакция осталась открытой | выполните отдельным запросом `rollback;` |
| Приложение: «Не настроено подключение к Supabase» | пустые `VITE_SUPABASE_*` или dev-сервер не перезапущен | заполнить `.env.local`, `Ctrl+C`, снова `.\run.cmd dev` |
| Приложение: «Бакет attachments не создан» | не выполнен `03_storage.sql` | применить скрипт или создать бакет вручную по §8 |
| Приложение: «Сначала сохраните запись, затем прикрепляйте файлы» | у нового черновика ещё нет `experiment_id` | нажать «Сохранить», затем повторить загрузку |
| Приложение: «Нет доступа к данным. Войдите заново» | истекла сессия или не выполнен `02_rls.sql` | выйти и войти снова; проверить RLS и `GRANT` |

---

## 10. Что уже подключено в приложении

База и Storage используются кодом; отдельного «следующего шага» больше нет. Что проверить после настройки проекта:

1. **Клиент** — [`src/supabase.ts`](./src/supabase.ts) читает `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` из `.env.local`; после правки env перезапустите `.\run.cmd dev`.
2. **Вход** — [`src/auth.ts`](./src/auth.ts): `signInWithPassword`, `signUp`, `signInWithGoogle`, `getSession`, `onAuthStateChange`, `signOut`, `initialize`. Сессия восстанавливается после F5 и после возврата с почты/Google (`detectSessionInUrl`).
3. **Данные** — [`src/storage.ts`](./src/storage.ts): вложенный `select` экспериментов с реагентами, продуктом и вложениями; создание/обновление/удаление с учётом внешних ключей. Приглашение соавтора — `shareExperiment(experimentId, email, role)` → RPC `share_experiment(..., p_role)`; `loadExperiments` возвращает и свои, и совместные записи, а `sharedRole` берётся из `experiment_collaborators.role` через RLS.
4. **Файлы** — [`src/files.ts`](./src/files.ts): `storage.from('attachments').upload(...)`, `download`, `remove`; метаданные — в таблице `attachments`.
5. **Изоляция и совместная работа** — второй пользователь не видит записи первого, пока владелец не пригласит его через «Поделиться». После приглашения он видит бейдж `Shared: Edit` или `Shared: View`: `editor` редактирует, `viewer` только читает и дублирует.
6. **Документы** — [`PRD.md`](./PRD.md), [`ARCHITECTURE.md`](./ARCHITECTURE.md), [`README.md`](./README.md), [`AGENTS.md`](./AGENTS.md).

Если приложение пишет «Не настроено подключение к Supabase», проверьте `.env.local` и перезапуск dev-сервера. Если файл не загружается — проверьте, что применён `03_storage.sql` и бакет `attachments` существует.

---

## 11. Регистрация, подтверждение почты и Google OAuth

Этот раздел нужен, чтобы на сайте работали обе вкладки — «Вход» и «Регистрация» — и кнопка «Войти через Google». Настройка делается один раз; после неё менять код не нужно.

### 11.1. Что должно быть включено

| Что | Где | Значение |
|---|---|---|
| Email provider | Authentication → Sign In / Providers → Email | включён |
| Confirm email | там же | **включён** |
| Minimum password length | там же, если есть | **8** |
| Site URL | Authentication → URL Configuration | `https://srgkekwnew.github.io/eln-journal/` |
| Redirect URLs | там же | прод + localhost (см. §11.2) |
| Google provider | Authentication → Sign In / Providers → Google | включён, Client ID и Secret заполнены |

### 11.2. URL Configuration — самый важный шаг

1. Откройте **Authentication → URL Configuration**.
2. **Site URL**:
   ```text
   https://srgkekwnew.github.io/eln-journal/
   ```
3. **Redirect URLs** — добавьте по одной, каждую через **Add URL**:
   ```text
   https://srgkekwnew.github.io/eln-journal/
   http://localhost:5173/eln-journal/
   http://localhost:4173/eln-journal/
   ```
4. **Save**.

Почему это критично: если адреса возврата нет в списке, Supabase **молча** заменит его на Site URL. Если Site URL остался `localhost`, после Google на проде человек окажется на localhost — именно та проблема, которой мы избегаем в коде.

Адреса сайта — **с завершающим слэшем**. Callback Supabase, наоборот, без слэша в конце.

### 11.3. Email provider и письмо подтверждения

1. **Authentication → Sign In / Providers → Email**.
2. Включите **Enable Email provider**.
3. Включите **Confirm email**.
4. Если есть **Minimum password length** — поставьте **8**.
5. **Save**.
6. Откройте **Authentication → Emails** (или **Email Templates**) → **Confirm signup**.
7. Убедитесь, что ссылка использует **`{{ .ConfirmationURL }}`**, а не `{{ .SiteURL }}`. Стандартный шаблон уже правильный; не заменяйте ссылку на самодельный маршрут `/auth/confirm` — приложение его не обслуживает.
8. При желании переведите текст письма на русский, ссылку не меняйте.

> Если Confirm email выключить, регистрация будет сразу пускать в журнал, а сообщение «Проверьте вашу почту» не появится. Код обрабатывает оба режима, но сценарий с письмом требует включённого Confirm email.

### 11.4. Google Cloud Console

1. Откройте [Google Cloud Console](https://console.cloud.google.com/) и создайте проект **LabProb** (или выберите существующий).
2. Откройте [Google Auth Platform](https://console.cloud.google.com/auth/overview).
3. **Branding:** название `LabProb`, email поддержки и контакт разработчика. Если появится поле **Authorized domains**, добавьте `srgkekwnew.github.io` (без `https://` и без пути).
4. **Audience:** `External`. Пока статус `Testing`, добавьте свой Google-аккаунт в **Test users**. Когда всё заработает — **Publish app**.
5. **Data Access (Scopes):** добавьте `openid`; `.../auth/userinfo.email` и `.../auth/userinfo.profile` обычно уже есть. Лишние scopes не добавляйте.
6. Откройте **Clients** → **Create client** (или **Create Credentials → OAuth client ID**).
7. **Application type:** `Web application`; **Name:** `LabProb Web`.
8. **Authorized JavaScript origins** — по одной:
   ```text
   https://srgkekwnew.github.io
   http://localhost:5173
   http://localhost:4173
   ```
9. **Authorized redirect URIs** — ровно одна строка:
   ```text
   https://xmkkhgxxuevqtwbzsnlh.supabase.co/auth/v1/callback
   ```
10. **Create**, скопируйте **Client ID** и **Client Secret**. Секрет показывается один раз; если потеряли — создайте новый client.

**Не вставляйте в Authorized redirect URIs адрес сайта** `https://srgkekwnew.github.io/eln-journal/`. Google возвращает пользователя в Supabase, а уже Supabase — на сайт:

```text
сайт → Google → https://xmkkhgxxuevqtwbzsnlh.supabase.co/auth/v1/callback
→ Supabase → https://srgkekwnew.github.io/eln-journal/
```

### 11.5. Google provider в Supabase

1. **Authentication → Sign In / Providers → Google**.
2. Включите **Enable Google provider**.
3. Вставьте **Client ID** и **Client Secret** из Google Cloud.
4. Сверьте **Callback URL (for OAuth)** с тем, что вставили в Google Cloud:
   ```text
   https://xmkkhgxxuevqtwbzsnlh.supabase.co/auth/v1/callback
   ```
5. **Save**.

### 11.6. Почта для реальных пользователей (необязательно)

Встроенный почтовый сервис Supabase удобен для тестов, но имеет жёсткие лимиты и часто попадает в спам. Для реальных коллег:

1. **Authentication → Emails → SMTP Settings**.
2. Подключите Resend, Brevo, SendGrid или свой SMTP.
3. Укажите отправителя и отправьте тестовое письмо.

### 11.7. Как проверить

1. Локально: `.\run.cmd dev` → `http://localhost:5173/eln-journal/`.
2. Вкладка «Регистрация» → новый email и пароль от 8 символов → «Зарегистрироваться» → сообщение «Проверьте вашу почту…».
3. Письмо → ссылка → должен открыться журнал, а адрес — остаться `localhost:5173/eln-journal/`.
4. F5 → сессия сохраняется.
5. «Выйти» → «Войти через Google» → выбор аккаунта → возврат на `localhost:5173/eln-journal/` → журнал.
6. Прод: то же самое после деплоя, но адрес — `https://srgkekwnew.github.io/eln-journal/`.
7. Supabase → **Authentication → Users**: новый пользователь появился; у Google-пользователя provider = google.
8. Второй пользователь не видит записи первого (RLS).

---
## Приложение А. Карта полей: приложение → база

Используется в маппинге `snake_case ↔ camelCase` в [`src/storage.ts`](./src/storage.ts).

### `experiments`

| Поле в `src/types.ts` | Колонка в базе | Примечание |
|---|---|---|
| `id` | `id` | UUID; приложение уже генерирует UUID через `crypto.randomUUID()` |
| `ownerId` | `user_id` | владелец; `default auth.uid()`, соавтор передаёт владельца явно |
| `isShared` | — | не хранится: вычисляется в приложении как «владелец не я» |
| `sharedRole` | `experiment_collaborators.role` | `viewer` / `editor`; `null` у своей записи |
| `title` | `title` | ≤ 200 символов |
| `date` | `experiment_date` | `date`; в JSON — строка `YYYY-MM-DD` |
| `status` | `status` | `draft` / `in_progress` / `done` |
| `temperatureC` | `temperature_c` | `numeric`, nullable |
| `durationNote` | `duration_note` | `text` |
| `solvent` | `solvent` | `text` |
| `atmosphere` | `atmosphere` | `text` |
| `observations` | `observations` | `text` |
| `conclusion` | `conclusion` | `text` |
| `reagents[]` | таблица `reagents` | связь по `experiment_id` |
| `product` | таблица `products` | нет строки → `null` |
| `attachments[]` | таблица `attachments` | `scope = 'experiment'` |
| `createdAt` | `created_at` | `timestamptz` |
| `updatedAt` | `updated_at` | обновляется триггером |

### `reagents`

| Поле | Колонка | Примечание |
|---|---|---|
| `id` | `id` | UUID |
| — | `user_id`, `experiment_id` | владелец и родитель |
| — | `position` | порядок строки после перетаскивания |
| `formula` | `formula` | ≤ 100 символов |
| `cas` | `cas` | текст как есть (формат проверяет приложение) |
| `pubchemCid` | `pubchem_cid` | `integer`, nullable |
| `mass` | `mass` | `numeric`, ≥ 0 |
| `massUnit` | `mass_unit` | `g` / `mg` / `kg` |
| `molarMass` | `molar_mass` | `numeric`, > 0 |
| `density`, `volume`, `volumeUnit`, `concentration`, `concentrationUnit` | одноимённые колонки | зарезервированы, в интерфейсе v1 не редактируются |
| `equivalents` | `equivalents` | `numeric`, > 0 |
| `isBase` | `is_base` | зарезервировано |
| `isCatalyst` | `is_catalyst` | исключается из стехиометрии |

### `products`

| Поле | Колонка | Примечание |
|---|---|---|
| `id` | `id` | UUID |
| — | `user_id`, `experiment_id` | `experiment_id` уникален (связь 1:1) |
| `formula`, `cas`, `pubchemCid`, `molarMass` | `formula`, `cas`, `pubchem_cid`, `molar_mass` | |
| `actualYield` | `actual_yield` | `numeric`, ≥ 0 |
| `actualYieldUnit` | `actual_yield_unit` | `g` / `mg` / `kg` |
| `productAttachments[]` | таблица `attachments` | `scope = 'product'`, заполнен `product_id` |

### `attachments` (`AttachmentMeta`)

| Поле | Колонка | Примечание |
|---|---|---|
| `id` | `id` | UUID; он же часть `storage_path` |
| — | `user_id`, `experiment_id`, `product_id`, `scope` | принадлежность |
| `name` | `name` | исходное имя файла |
| `mime` | `mime` | MIME-тип |
| `size` | `size_bytes` | `bigint`, ≤ 26 214 400 |
| `addedAt` | `added_at` | `timestamptz` |
| — | `storage_path` | путь к файлу в Storage |

---

## Приложение Б. Полезные ссылки

- Row Level Security — <https://supabase.com/docs/guides/database/postgres/row-level-security>
- API-ключи (publishable / secret / legacy) — <https://supabase.com/docs/guides/getting-started/api-keys>
- Почему новые таблицы не видны Data API без `GRANT` — <https://github.com/orgs/supabase/discussions/45329>
- Управление пользователями — <https://supabase.com/docs/guides/auth/users>
- Storage и доступ к файлам — <https://supabase.com/docs/guides/storage>
