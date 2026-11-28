-- =============================================================================
--  Электронный лабораторный журнал (ELN) — ИСПРАВЛЕНИЕ RLS ПОСЛЕ 05_roles.sql
--  Файл 6. Применять после 01_schema.sql → 02_rls.sql → 03_storage.sql
--  → 04_collaboration.sql → 05_roles.sql.
--
--  Зачем нужен этот файл:
--    после 05_roles.sql часть запросов от имени владельца начала получать
--    403 Forbidden. 06_fix_roles.sql делает полный сброс прав и политик:
--      1) пересоздаёт функции доступа так, чтобы владелец получал доступ
--         безусловно (auth.uid() = experiments.user_id);
--      2) заново создаёт все политики experiments/reagents/products/attachments
--         и experiment_collaborators;
--      3) возвращает GRANT'ы роли authenticated — без них Data API отдаёт 403
--         ещё до проверки RLS;
--      4) явно включает RLS на всех пяти таблицах.
--
--  Скрипт идемпотентный: его можно применять повторно.
--  ВАЖНО: после 06 не применяйте 04/05 повторно — они вернут старые политики.
--  Если всё же применили 04/05, снова примените 06_fix_roles.sql.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Права на схему и таблицы (лечит 403 «permission denied for table»)
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated;

grant select, insert, update, delete
  on public.experiments, public.reagents, public.products, public.attachments
  to authenticated;

grant select, insert, delete
  on public.experiment_collaborators
  to authenticated;

revoke all
  on public.experiments, public.reagents, public.products, public.attachments,
     public.experiment_collaborators
  from anon;


-- -----------------------------------------------------------------------------
-- 2. Функции доступа
-- -----------------------------------------------------------------------------
-- security definer + search_path = '' — функции обходят RLS внутри себя,
-- поэтому политики не рекурсивно обращаются к самим таблицам.

create or replace function public.is_experiment_owner(p_experiment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.experiments e
    where e.id = p_experiment_id
      and e.user_id = (select auth.uid())
  );
$$;

comment on function public.is_experiment_owner(uuid) is
  'true, если текущий пользователь — владелец эксперимента.';

create or replace function public.can_access_experiment(p_experiment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    -- Владелец: доступ безусловно.
    exists (
      select 1
      from public.experiments e
      where e.id = p_experiment_id
        and e.user_id = (select auth.uid())
    )
    -- Любой приглашённый соавтор: viewer или editor.
    or exists (
      select 1
      from public.experiment_collaborators c
      where c.experiment_id = p_experiment_id
        and c.user_id = (select auth.uid())
    );
$$;

comment on function public.can_access_experiment(uuid) is
  'true, если текущий пользователь — владелец или любой соавтор эксперимента.';

create or replace function public.can_edit_experiment(p_experiment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    -- Владелец: true без каких-либо дополнительных условий.
    exists (
      select 1
      from public.experiments e
      where e.id = p_experiment_id
        and e.user_id = (select auth.uid())
    )
    -- Соавтор с ролью editor.
    or exists (
      select 1
      from public.experiment_collaborators c
      where c.experiment_id = p_experiment_id
        and c.user_id = (select auth.uid())
        and c.role = 'editor'
    );
$$;

comment on function public.can_edit_experiment(uuid) is
  'true, если текущий пользователь — владелец или соавтор с ролью editor.';

create or replace function public.can_access_experiment_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.experiments e
    where e.id::text = split_part(p_name, '/', 2)
      and public.can_access_experiment(e.id)
  );
$$;

create or replace function public.can_write_experiment_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.experiments e
    where e.id::text = split_part(p_name, '/', 2)
      and e.user_id::text = split_part(p_name, '/', 1)
      and public.can_edit_experiment(e.id)
  );
$$;

-- Сбрасываем и заново выдаём EXECUTE: без него политика, вызывающая функцию,
-- тоже может дать 403.
revoke all on function public.is_experiment_owner(uuid) from PUBLIC;
revoke all on function public.is_experiment_owner(uuid) from anon;
grant execute on function public.is_experiment_owner(uuid) to authenticated;

revoke all on function public.can_access_experiment(uuid) from PUBLIC;
revoke all on function public.can_access_experiment(uuid) from anon;
grant execute on function public.can_access_experiment(uuid) to authenticated;

revoke all on function public.can_edit_experiment(uuid) from PUBLIC;
revoke all on function public.can_edit_experiment(uuid) from anon;
grant execute on function public.can_edit_experiment(uuid) to authenticated;

revoke all on function public.can_access_experiment_path(text) from PUBLIC;
revoke all on function public.can_access_experiment_path(text) from anon;
grant execute on function public.can_access_experiment_path(text) to authenticated;

revoke all on function public.can_write_experiment_path(text) from PUBLIC;
revoke all on function public.can_write_experiment_path(text) from anon;
grant execute on function public.can_write_experiment_path(text) to authenticated;


-- -----------------------------------------------------------------------------
-- 3. Явно включаем RLS на всех таблицах
-- -----------------------------------------------------------------------------
alter table public.experiments            enable row level security;
alter table public.reagents               enable row level security;
alter table public.products               enable row level security;
alter table public.attachments            enable row level security;
alter table public.experiment_collaborators enable row level security;


-- -----------------------------------------------------------------------------
-- 4. experiments
-- -----------------------------------------------------------------------------
drop policy if exists "experiments_select_own" on public.experiments;
drop policy if exists "experiments_select_access" on public.experiments;
drop policy if exists "experiments_select_roles" on public.experiments;
create policy "experiments_select_access"
  on public.experiments
  for select
  to authenticated
  using (public.can_access_experiment(id));

drop policy if exists "experiments_insert_own" on public.experiments;
drop policy if exists "experiments_insert_owner" on public.experiments;
drop policy if exists "experiments_insert_roles" on public.experiments;
create policy "experiments_insert_owner"
  on public.experiments
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "experiments_update_own" on public.experiments;
drop policy if exists "experiments_update_access" on public.experiments;
drop policy if exists "experiments_update_editor" on public.experiments;
drop policy if exists "experiments_update_roles" on public.experiments;
create policy "experiments_update_editor"
  on public.experiments
  for update
  to authenticated
  using (public.can_edit_experiment(id))
  with check (public.can_edit_experiment(id));

drop policy if exists "experiments_delete_own" on public.experiments;
drop policy if exists "experiments_delete_owner" on public.experiments;
drop policy if exists "experiments_delete_roles" on public.experiments;
create policy "experiments_delete_owner"
  on public.experiments
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);


-- -----------------------------------------------------------------------------
-- 5. reagents
-- -----------------------------------------------------------------------------
drop policy if exists "reagents_select_own" on public.reagents;
drop policy if exists "reagents_select_access" on public.reagents;
drop policy if exists "reagents_select_roles" on public.reagents;
create policy "reagents_select_access"
  on public.reagents
  for select
  to authenticated
  using (public.can_access_experiment(experiment_id));

drop policy if exists "reagents_insert_own" on public.reagents;
drop policy if exists "reagents_insert_access" on public.reagents;
drop policy if exists "reagents_insert_editor" on public.reagents;
drop policy if exists "reagents_insert_roles" on public.reagents;
create policy "reagents_insert_editor"
  on public.reagents
  for insert
  to authenticated
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "reagents_update_own" on public.reagents;
drop policy if exists "reagents_update_access" on public.reagents;
drop policy if exists "reagents_update_editor" on public.reagents;
drop policy if exists "reagents_update_roles" on public.reagents;
create policy "reagents_update_editor"
  on public.reagents
  for update
  to authenticated
  using (public.can_edit_experiment(experiment_id))
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "reagents_delete_own" on public.reagents;
drop policy if exists "reagents_delete_access" on public.reagents;
drop policy if exists "reagents_delete_editor" on public.reagents;
drop policy if exists "reagents_delete_roles" on public.reagents;
create policy "reagents_delete_editor"
  on public.reagents
  for delete
  to authenticated
  using (public.can_edit_experiment(experiment_id));


-- -----------------------------------------------------------------------------
-- 6. products
-- -----------------------------------------------------------------------------
drop policy if exists "products_select_own" on public.products;
drop policy if exists "products_select_access" on public.products;
drop policy if exists "products_select_roles" on public.products;
create policy "products_select_access"
  on public.products
  for select
  to authenticated
  using (public.can_access_experiment(experiment_id));

drop policy if exists "products_insert_own" on public.products;
drop policy if exists "products_insert_access" on public.products;
drop policy if exists "products_insert_editor" on public.products;
drop policy if exists "products_insert_roles" on public.products;
create policy "products_insert_editor"
  on public.products
  for insert
  to authenticated
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "products_update_own" on public.products;
drop policy if exists "products_update_access" on public.products;
drop policy if exists "products_update_editor" on public.products;
drop policy if exists "products_update_roles" on public.products;
create policy "products_update_editor"
  on public.products
  for update
  to authenticated
  using (public.can_edit_experiment(experiment_id))
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "products_delete_own" on public.products;
drop policy if exists "products_delete_access" on public.products;
drop policy if exists "products_delete_editor" on public.products;
drop policy if exists "products_delete_roles" on public.products;
create policy "products_delete_editor"
  on public.products
  for delete
  to authenticated
  using (public.can_edit_experiment(experiment_id));


-- -----------------------------------------------------------------------------
-- 7. attachments (метаданные файлов)
-- -----------------------------------------------------------------------------
drop policy if exists "attachments_select_own" on public.attachments;
drop policy if exists "attachments_select_access" on public.attachments;
drop policy if exists "attachments_select_roles" on public.attachments;
create policy "attachments_select_access"
  on public.attachments
  for select
  to authenticated
  using (public.can_access_experiment(experiment_id));

drop policy if exists "attachments_insert_own" on public.attachments;
drop policy if exists "attachments_insert_access" on public.attachments;
drop policy if exists "attachments_insert_editor" on public.attachments;
drop policy if exists "attachments_insert_roles" on public.attachments;
create policy "attachments_insert_editor"
  on public.attachments
  for insert
  to authenticated
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "attachments_update_own" on public.attachments;
drop policy if exists "attachments_update_access" on public.attachments;
drop policy if exists "attachments_update_editor" on public.attachments;
drop policy if exists "attachments_update_roles" on public.attachments;
create policy "attachments_update_editor"
  on public.attachments
  for update
  to authenticated
  using (public.can_edit_experiment(experiment_id))
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "attachments_delete_own" on public.attachments;
drop policy if exists "attachments_delete_access" on public.attachments;
drop policy if exists "attachments_delete_editor" on public.attachments;
drop policy if exists "attachments_delete_roles" on public.attachments;
create policy "attachments_delete_editor"
  on public.attachments
  for delete
  to authenticated
  using (public.can_edit_experiment(experiment_id));


-- -----------------------------------------------------------------------------
-- 8. experiment_collaborators
-- -----------------------------------------------------------------------------
drop policy if exists "experiment_collaborators_select" on public.experiment_collaborators;
drop policy if exists "experiment_collaborators_select_own" on public.experiment_collaborators;
drop policy if exists "experiment_collaborators_select_access" on public.experiment_collaborators;
create policy "experiment_collaborators_select"
  on public.experiment_collaborators
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_experiment_owner(experiment_id)
  );

drop policy if exists "experiment_collaborators_insert" on public.experiment_collaborators;
drop policy if exists "experiment_collaborators_insert_own" on public.experiment_collaborators;
drop policy if exists "experiment_collaborators_insert_access" on public.experiment_collaborators;
create policy "experiment_collaborators_insert"
  on public.experiment_collaborators
  for insert
  to authenticated
  with check (
    public.is_experiment_owner(experiment_id)
    and user_id <> (select auth.uid())
  );

drop policy if exists "experiment_collaborators_delete" on public.experiment_collaborators;
drop policy if exists "experiment_collaborators_delete_own" on public.experiment_collaborators;
drop policy if exists "experiment_collaborators_delete_access" on public.experiment_collaborators;
create policy "experiment_collaborators_delete"
  on public.experiment_collaborators
  for delete
  to authenticated
  using (public.is_experiment_owner(experiment_id));

-- UPDATE-политики нет: роль меняется через RPC share_experiment
-- (security definer), а не прямым UPDATE из браузера.


-- -----------------------------------------------------------------------------
-- 9. Сброс кэша схемы PostgREST
-- -----------------------------------------------------------------------------
notify pgrst, 'reload schema';


-- =============================================================================
--  ПРОВЕРКА (выполнить в SQL Editor после применения)
-- =============================================================================
-- 1) RLS включён на пяти таблицах — ожидается 5 строк, rls = true:
--
--   select c.relname, c.relrowsecurity as rls
--   from pg_class c
--   join pg_namespace n on n.oid = c.relnamespace
--   where n.nspname = 'public'
--     and c.relname in ('experiments', 'reagents', 'products', 'attachments',
--                       'experiment_collaborators')
--   order by c.relname;
--
-- 2) Политики — ожидается 4 + 4 + 4 + 4 + 3 = 19 политик:
--
--   select tablename, policyname, cmd
--   from pg_policies
--   where schemaname = 'public'
--   order by tablename, cmd;
--
-- 3) Права authenticated — у 4 таблиц по 4 привилегии, у collaborators —
--    select/insert/delete:
--
--   select table_name, grantee,
--          string_agg(privilege_type, ', ' order by privilege_type) as privileges
--   from information_schema.role_table_grants
--   where table_schema = 'public'
--     and table_name in ('experiments', 'reagents', 'products', 'attachments',
--                        'experiment_collaborators')
--     and grantee in ('anon', 'authenticated')
--   group by table_name, grantee
--   order by table_name, grantee;
--
-- 4) Проверка владельца:
--    войдите в приложение Анной и сохраните/перезагрузите запись — 403 быть
--    не должно. Затем проверьте viewer/editor по инструкции SUPABASE_SETUP §7.3.
--
-- 5) Проверка функций от имени владельца:
--
--   begin;
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"UUID-ВЛАДЕЛЬЦА","role":"authenticated"}';
--   select public.can_access_experiment('UUID-ЭКСПЕРИМЕНТА') as can_read,
--          public.can_edit_experiment('UUID-ЭКСПЕРИМЕНТА') as can_edit;
--   -- ожидается: can_read = true, can_edit = true
--   rollback;
-- =============================================================================
