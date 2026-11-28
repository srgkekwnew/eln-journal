-- =============================================================================
--  Электронный лабораторный журнал (ELN) — СХЕМА БАЗЫ ДАННЫХ
--  Файл 1 из 4. Порядок применения: 01_schema.sql → 02_rls.sql → 03_storage.sql → 04_collaboration.sql
--
--  Как применить: Supabase Dashboard → SQL Editor → New query →
--  вставить весь текст файла → кнопка Run (Ctrl+Enter).
--
--  Скрипт идемпотентный: его можно запускать повторно, данные не удаляются
--  и не перезаписываются (create ... if not exists).
--
--  Что получится: 4 базовые таблицы в схеме public.
--  Пятая таблица experiment_collaborators создаётся в 04_collaboration.sql.
--    experiments  — запись опыта (эксперимент)
--    reagents     — строки таблицы реагентов      (experiments 1 → * reagents)
--    products     — целевой продукт и выход       (experiments 1 → 1 products)
--    attachments  — файлы опыта и анализа продукта (2 списка в одной таблице)
--
--  Общие правила этой схемы:
--    * user_id (uuid) есть в КАЖДОЙ таблице и ссылается на auth.users(id).
--      Это владелец строки и основа всех политик RLS (см. 02_rls.sql).
--    * Дочерняя строка привязана к владельцу дважды: составной внешний ключ
--      (experiment_id, user_id) → experiments(id, user_id). Так «навесить»
--      свой реагент на чужой эксперимент невозможно даже при ошибке в коде.
--    * Числа — numeric, а не float: массы и молярные массы нельзя округлять.
--    * Время — timestamptz; дата опыта — date (в приложении строка 'YYYY-MM-DD').
--    * Перечисления — text + CHECK, а не enum: их проще расширять и читать.
--    * Вычисляемые величины (n, теоретический выход, %) в базе НЕ хранятся —
--      это правило проекта (PRD §9): считаем на лету из введённых значений.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. experiments — запись эксперимента
-- -----------------------------------------------------------------------------
-- Соответствие полям приложения (src/types.ts → Experiment):
--   title → title, date → experiment_date, status → status,
--   temperatureC → temperature_c, durationNote → duration_note,
--   solvent → solvent, atmosphere → atmosphere, observations → observations,
--   conclusion → conclusion, createdAt → created_at, updatedAt → updated_at.
-- Массивов reagents / attachments здесь нет: они вынесены в свои таблицы.
-- -----------------------------------------------------------------------------
create table if not exists public.experiments (
  id               uuid primary key default gen_random_uuid(),
  -- Владелец записи. default auth.uid(): клиент может не передавать user_id,
  -- база сама подставит текущего пользователя. Для вставки из SQL Editor
  -- (роль postgres) user_id нужно указывать явно — там auth.uid() пуст.
  user_id          uuid not null default auth.uid()
                     references auth.users (id) on delete cascade,
  title            text not null,
  experiment_date  date not null,
  status           text not null default 'draft',
  temperature_c    numeric,
  duration_note    text not null default '',
  solvent          text not null default '',
  atmosphere       text not null default '',
  observations     text not null default '',
  conclusion       text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- Уникальная пара нужна как цель составных внешних ключей из дочерних таблиц.
  constraint experiments_id_user_id_key unique (id, user_id),
  -- Название: обязательное, не из пробелов, ≤ 200 символов (PRD §12).
  constraint experiments_title_check
    check (char_length(btrim(title)) between 1 and 200),
  constraint experiments_status_check
    check (status in ('draft', 'in_progress', 'done')),
  constraint experiments_temperature_check
    check (temperature_c is null or (temperature_c >= -273.15 and temperature_c <= 3000))
);

comment on table public.experiments is
  'Запись лабораторного журнала: один опыт. Владелец — user_id.';
comment on column public.experiments.experiment_date is
  'Дата опыта (не дата создания записи). В приложении — строка YYYY-MM-DD.';
comment on column public.experiments.updated_at is
  'Обновляется автоматически триггером; по нему сортируется список.';


-- -----------------------------------------------------------------------------
-- 2. reagents — реагенты (строки таблицы реагентов)
-- -----------------------------------------------------------------------------
-- В приложении это массив experiment.reagents. В базе — отдельные строки:
-- порядок задаётся полем position (0..), а не порядком в массиве.
-- -----------------------------------------------------------------------------
create table if not exists public.reagents (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  experiment_id       uuid not null,
  -- Позиция строки в таблице реагентов: 0 — первая. Нужна, чтобы сохранить
  -- порядок после перетаскивания (dnd-kit).
  position            integer not null default 0,
  formula             text not null default '',
  cas                 text not null default '',
  pubchem_cid         integer,
  mass                numeric,
  mass_unit           text not null default 'g',
  molar_mass          numeric,
  density             numeric,
  volume              numeric,
  volume_unit         text not null default 'ml',
  concentration       numeric,
  concentration_unit  text not null default 'mol/l',
  equivalents         numeric,
  is_base             boolean not null default false,
  is_catalyst         boolean not null default false,
  created_at          timestamptz not null default now(),

  -- Владелец реагента обязан совпадать с владельцем эксперимента:
  -- составной FK (experiment_id, user_id) → experiments(id, user_id).
  -- Удаление эксперимента каскадно удаляет его реагенты.
  constraint reagents_experiment_fk
    foreign key (experiment_id, user_id)
    references public.experiments (id, user_id) on delete cascade,

  constraint reagents_position_check check (position >= 0),
  constraint reagents_formula_length_check check (char_length(formula) <= 100),
  constraint reagents_mass_check check (mass is null or mass >= 0),
  constraint reagents_molar_mass_check check (molar_mass is null or molar_mass > 0),
  constraint reagents_equivalents_check check (equivalents is null or equivalents > 0),
  constraint reagents_density_check check (density is null or density >= 0),
  constraint reagents_volume_check check (volume is null or volume >= 0),
  constraint reagents_concentration_check
    check (concentration is null or concentration >= 0),
  constraint reagents_mass_unit_check check (mass_unit in ('g', 'mg', 'kg')),
  constraint reagents_volume_unit_check check (volume_unit in ('ml', 'l')),
  constraint reagents_concentration_unit_check
    check (concentration_unit in ('mol/l', 'mmol/l'))
);

comment on table public.reagents is
  'Реагент в таблице эксперимента. Порядок — position; максимум 10 строк проверяет приложение (PRD §12).';
comment on column public.reagents.density is
  'Зарезервировано: поле есть в модели, но в интерфейсе v1 не редактируется.';
comment on column public.reagents.is_base is
  'Зарезервировано: «опорный» реагент, UI в v1 нет.';


-- -----------------------------------------------------------------------------
-- 3. products — целевой продукт и выход (1:1 с экспериментом)
-- -----------------------------------------------------------------------------
-- В приложении это объект experiment.product или null. Отсутствие строки в
-- таблице = product = null (блок «Результаты и выход» не заполнялся).
-- -----------------------------------------------------------------------------
create table if not exists public.products (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  -- Один продукт на эксперимент: UNIQUE превращает связь в 1:1.
  experiment_id       uuid not null,
  formula             text not null default '',
  cas                 text not null default '',
  pubchem_cid         integer,
  molar_mass          numeric,
  actual_yield        numeric,
  actual_yield_unit   text not null default 'g',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint products_experiment_key unique (experiment_id),
  -- Вторая уникальная пара — цель составного ключа из attachments:
  -- она гарантирует, что файл анализа привязан к продукту СВОЕГО опыта.
  constraint products_id_experiment_key unique (id, experiment_id),
  constraint products_experiment_fk
    foreign key (experiment_id, user_id)
    references public.experiments (id, user_id) on delete cascade,

  constraint products_molar_mass_check check (molar_mass is null or molar_mass > 0),
  constraint products_actual_yield_check check (actual_yield is null or actual_yield >= 0),
  constraint products_actual_yield_unit_check
    check (actual_yield_unit in ('g', 'mg', 'kg'))
);

comment on table public.products is
  'Целевой продукт эксперимента (1:1). Нет строки — продукт не задан.';


-- -----------------------------------------------------------------------------
-- 4. attachments — метаданные файлов
-- -----------------------------------------------------------------------------
-- В приложении два независимых списка файлов:
--   experiment.attachments             → scope = 'experiment', product_id is null
--   experiment.product.productAttachments → scope = 'product', product_id задан
-- В одной таблице они разделены полем scope; CHECK ниже не даёт перепутать.
--
-- Сам файл в базе не хранится: storage_path — путь к объекту в Supabase
-- Storage (бакет attachments), см. 03_storage.sql.
-- -----------------------------------------------------------------------------
create table if not exists public.attachments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  experiment_id uuid not null,
  -- Заполняется только для файлов анализа продукта.
  product_id    uuid,
  scope         text not null default 'experiment',
  name          text not null,
  mime          text not null default 'application/octet-stream',
  size_bytes    bigint not null default 0,
  -- Путь объекта в Storage; соглашение: '<user_id>/<experiment_id>/<attachment_id>'.
  storage_path  text not null,
  added_at      timestamptz not null default now(),

  constraint attachments_experiment_fk
    foreign key (experiment_id, user_id)
    references public.experiments (id, user_id) on delete cascade,
  -- (product_id, experiment_id) → products(id, experiment_id): файл не может
  -- ссылаться на продукт другого опыта. Если product_id = null, FK не проверяется
  -- (правило MATCH SIMPLE) — это и нужно для файлов эксперимента.
  constraint attachments_product_fk
    foreign key (product_id, experiment_id)
    references public.products (id, experiment_id) on delete cascade,

  constraint attachments_scope_check check (scope in ('experiment', 'product')),
  constraint attachments_scope_link_check check (
    (scope = 'experiment' and product_id is null) or
    (scope = 'product' and product_id is not null)
  ),
  -- 25 МБ = 25 * 1024 * 1024 = 26 214 400 байт (PRD §11).
  constraint attachments_size_check
    check (size_bytes >= 0 and size_bytes <= 26214400),
  constraint attachments_storage_path_key unique (storage_path)
);

comment on table public.attachments is
  'Метаданные файла. Содержимое — в Supabase Storage, путь в storage_path.';
comment on column public.attachments.scope is
  'experiment — «Файлы эксперимента», product — «Анализ продукта».';


-- -----------------------------------------------------------------------------
-- 5. Автоматическое обновление updated_at
-- -----------------------------------------------------------------------------
-- Приложение пишет updatedAt само, но база всё равно должна обновлять метку:
-- метка нужна для сортировки списка и не должна зависеть от аккуратности кода.
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'BEFORE UPDATE-триггер: ставит updated_at = now() при любом изменении строки.';

drop trigger if exists experiments_set_updated_at on public.experiments;
create trigger experiments_set_updated_at
  before update on public.experiments
  for each row execute function public.set_updated_at();

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();


-- -----------------------------------------------------------------------------
-- 6. Индексы
-- -----------------------------------------------------------------------------
-- Внешние ключи НЕ создают индексы автоматически, а RLS-политика фильтрует по
-- user_id при каждом запросе — без индекса это чтение всей таблицы.
-- -----------------------------------------------------------------------------
create index if not exists experiments_user_updated_idx
  on public.experiments (user_id, updated_at desc);
create index if not exists experiments_user_status_idx
  on public.experiments (user_id, status);
create index if not exists experiments_user_date_idx
  on public.experiments (user_id, experiment_date desc);

create index if not exists reagents_experiment_position_idx
  on public.reagents (experiment_id, position);
create index if not exists reagents_user_idx
  on public.reagents (user_id);

create index if not exists products_experiment_idx
  on public.products (experiment_id);
create index if not exists products_user_idx
  on public.products (user_id);

create index if not exists attachments_experiment_idx
  on public.attachments (experiment_id);
create index if not exists attachments_product_idx
  on public.attachments (product_id);
create index if not exists attachments_user_idx
  on public.attachments (user_id);


-- =============================================================================
--  Проверка после выполнения (необязательно). Ожидается 4 строки:
--
--    select table_name
--    from information_schema.tables
--    where table_schema = 'public'
--      and table_name in ('experiments', 'reagents', 'products', 'attachments')
--    order by table_name;
--
--  RLS, политики и права доступа выдаёт 02_rls.sql. Не оставляйте проект
--  в промежуточном состоянии: таблицы без RLS сразу попадают в Security Advisor
--  как уязвимость (rls_disabled_in_public), а без явного GRANT Data API их
--  вообще не увидит («permission denied for table»).
-- =============================================================================
