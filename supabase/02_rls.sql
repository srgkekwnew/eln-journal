-- =============================================================================
--  Электронный лабораторный журнал (ELN) — БЕЗОПАСНОСТЬ (RLS)
--  Файл 2 из 4. Применять ПОСЛЕ 01_schema.sql.
--  Для совместной работы затем примените 04_collaboration.sql: он заменяет
--  политики experiments/reagents/products/attachments на «владелец или соавтор».
--
--  Что делает этот скрипт:
--    1) включает Row Level Security на всех четырёх таблицах;
--    2) выдаёт роли authenticated права на таблицы (GRANT) — без этого Data API
--       вообще не увидит таблицы (см. пояснение в разделе 2);
--    3) создаёт по 4 политики на каждую таблицу (SELECT / INSERT / UPDATE / DELETE),
--       разрешающие работу только со строками, где user_id = auth.uid().
--
--  Главное, что нужно понять про RLS:
--    * RLS — это фильтр на уровне базы. Браузер получает только те строки,
--      которые разрешила политика; «спрятать» чужие данные в коде не нужно.
--    * Ключ из .env (publishable/anon) — публичный, его видит любой. Защищают
--      не ключ, а политики: без политики запрос вернёт 0 строк.
--    * Пока RLS выключен, таблица открыта любому, у кого есть ключ проекта.
--      Поэтому 01_schema.sql и 02_rls.sql применяют друг за другом.
--    * `for insert` проверяет WITH CHECK, `for update` — и USING (какие строки
--      можно менять), и WITH CHECK (какими они станут после изменения).
--      Поэтому сменить user_id у своей строки на чужой нельзя.
--    * `(select auth.uid())` вместо `auth.uid()`: функция вызывается один раз
--      на запрос, а не на каждую строку — заметно быстрее на больших таблицах.
--      Это официальная рекомендация Supabase по производительности RLS.
--    * Роль `service_role` (секретный ключ, только на сервере) обходит RLS.
--      В браузер секретный ключ класть нельзя.
--
--  Скрипт идемпотентный: политики пересоздаются (drop policy if exists),
--  данные не затрагиваются.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Включаем RLS на всех таблицах
-- -----------------------------------------------------------------------------
-- Важно: Supabase НЕ включает RLS автоматически для таблиц, созданных через
-- SQL Editor (в Table Editor — да, там есть переключатель). Поэтому явный ALTER.
alter table public.experiments enable row level security;
alter table public.reagents    enable row level security;
alter table public.products    enable row level security;
alter table public.attachments enable row level security;

-- Политик для роли anon здесь нет вообще: неавторизованный запрос получит
-- 0 строк (и не сможет вставить). Это ожидаемое поведение, а не ошибка.


-- -----------------------------------------------------------------------------
-- 2. Права на таблицы (GRANT) — обязательный шаг
-- -----------------------------------------------------------------------------
-- С 30 октября 2026 Supabase больше не выдаёт роли anon/authenticated права на
-- новые таблицы схемы public автоматически (breaking change, discussion #45329).
-- Без явного GRANT клиент получит ошибку «permission denied for table» (код 42501)
-- ещё ДО того, как начнут действовать политики: порядок проверок — сначала права,
-- потом RLS. Поэтому grant обязателен, даже если политики написаны идеально.
--
-- Разрешаем только чтение и изменение (select/insert/update/delete) роли
-- authenticated — той, под которой работает вошедший пользователь.
-- Роли anon прав не даём: неавторизованное приложение не должно видеть ничего.
-- sequential/identity-колонок у нас нет (id — uuid), поэтому права на
-- последовательности не нужны. role service_role (секретный ключ) не упоминается:
-- он обходит RLS и в браузере не используется.
-- -----------------------------------------------------------------------------
grant select, insert, update, delete
  on public.experiments, public.reagents, public.products, public.attachments
  to authenticated;

-- Доступ к самой схеме тоже выдаём явно: без USAGE на схему public права на
-- таблицы бесполезны. Обычно это уже выдано по умолчанию, повторный grant
-- ничего не ломает.
grant usage on schema public to authenticated;

revoke all on public.experiments, public.reagents, public.products, public.attachments
  from anon;


-- -----------------------------------------------------------------------------
-- 3. experiments
-- -----------------------------------------------------------------------------
drop policy if exists "experiments_select_own" on public.experiments;
create policy "experiments_select_own"
  on public.experiments
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "experiments_insert_own" on public.experiments;
create policy "experiments_insert_own"
  on public.experiments
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "experiments_update_own" on public.experiments;
create policy "experiments_update_own"
  on public.experiments
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "experiments_delete_own" on public.experiments;
create policy "experiments_delete_own"
  on public.experiments
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);


-- -----------------------------------------------------------------------------
-- 4. reagents
-- -----------------------------------------------------------------------------
-- Проверки `user_id = auth.uid()` достаточно: составной внешний ключ из
-- 01_schema.sql не даёт создать реагент с владельцем, отличным от владельца
-- эксперимента. То есть «свой реагент в чужом опыте» невозможен и на уровне
-- данных, и на уровне политики.
-- -----------------------------------------------------------------------------
drop policy if exists "reagents_select_own" on public.reagents;
create policy "reagents_select_own"
  on public.reagents
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "reagents_insert_own" on public.reagents;
create policy "reagents_insert_own"
  on public.reagents
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "reagents_update_own" on public.reagents;
create policy "reagents_update_own"
  on public.reagents
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "reagents_delete_own" on public.reagents;
create policy "reagents_delete_own"
  on public.reagents
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);


-- -----------------------------------------------------------------------------
-- 5. products
-- -----------------------------------------------------------------------------
drop policy if exists "products_select_own" on public.products;
create policy "products_select_own"
  on public.products
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "products_insert_own" on public.products;
create policy "products_insert_own"
  on public.products
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "products_update_own" on public.products;
create policy "products_update_own"
  on public.products
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "products_delete_own" on public.products;
create policy "products_delete_own"
  on public.products
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);


-- -----------------------------------------------------------------------------
-- 6. attachments
-- -----------------------------------------------------------------------------
drop policy if exists "attachments_select_own" on public.attachments;
create policy "attachments_select_own"
  on public.attachments
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "attachments_insert_own" on public.attachments;
create policy "attachments_insert_own"
  on public.attachments
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "attachments_update_own" on public.attachments;
create policy "attachments_update_own"
  on public.attachments
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "attachments_delete_own" on public.attachments;
create policy "attachments_delete_own"
  on public.attachments
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);


-- =============================================================================
--  ПРОВЕРКА (необязательно)
--
--  1) RLS включён на всех четырёх таблицах — ожидается 4 строки, rls = true:
--
--     select c.relname as table_name, c.relrowsecurity as rls
--     from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--     where n.nspname = 'public'
--       and c.relname in ('experiments', 'reagents', 'products', 'attachments')
--     order by c.relname;
--
--  2) Политики — ожидается 16 строк (4 таблицы × 4 действия):
--
--     select tablename, policyname, cmd
--     from pg_policies
--     where schemaname = 'public'
--       and tablename in ('experiments', 'reagents', 'products', 'attachments')
--     order by tablename, cmd;
--
--  3) Права роли authenticated — ожидается 16 строк
--     (4 таблицы × 4 привилегии), у anon прав быть не должно:
--
--     select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
--     from information_schema.role_table_grants
--     where table_schema = 'public'
--       and table_name in ('experiments', 'reagents', 'products', 'attachments')
--       and grantee in ('anon', 'authenticated')
--     group by table_name, grantee
--     order by table_name, grantee;
--
--  4) Проверить изоляцию «как пользователь» — см. раздел 7 в SUPABASE_SETUP.md
--     (в SQL Editor запросы идут от роли postgres, которая обходит RLS,
--     поэтому обычный select там ничего не доказывает).
-- =============================================================================
