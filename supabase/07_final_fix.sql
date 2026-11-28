-- =============================================================================
--  Электронный лабораторный журнал (ELN) — ФИНАЛЬНОЕ ИСПРАВЛЕНИЕ RLS
--  Файл 7. Применять после 01_schema.sql → 02_rls.sql → 03_storage.sql
--  → 04_collaboration.sql → 05_roles.sql → 06_fix_roles.sql.
--
--  Что делает:
--    1) удаляет ВСЕ политики у experiments, reagents, products, attachments
--       и experiment_collaborators;
--    2) создаёт максимально простые политики БЕЗ функций — только прямые
--       подзапросы и auth.uid();
--    3) заново выдаёт GRANT'ы роли authenticated;
--    4) явно включает RLS на всех пяти таблицах;
--    5) сбрасывает кэш схемы PostgREST.
--
--  Почему это должно убрать 403:
--    политики больше не вызывают security definer функции, поэтому нет
--    рекурсии и нет зависимости от EXECUTE-прав на функции. Подзапрос к
--    experiment_collaborators безопасен: у этой таблицы политика только
--    «своя строка» (user_id = auth.uid()), без обращения к experiments.
--
--  Скрипт идемпотентный.
--  ВАЖНО: после 07 не применяйте 04/05/06 повторно — они вернут старые
--  политики. Если применили — снова примените 07_final_fix.sql.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Права на схему и таблицы
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated;

-- На всякий случай: права на все таблицы схемы public.
grant select, insert, update, delete
  on all tables in schema public
  to authenticated;

revoke all
  on public.experiments, public.reagents, public.products, public.attachments,
     public.experiment_collaborators
  from anon;


-- -----------------------------------------------------------------------------
-- 2. Удаляем ВСЕ существующие политики на пяти таблицах
-- -----------------------------------------------------------------------------
-- Не перечисляем имена вручную: после 02/04/05/06 могли остаться разные
-- варианты (`*_own`, `*_access`, `*_editor`). Удаляем всё, что есть.
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'experiments',
        'reagents',
        'products',
        'attachments',
        'experiment_collaborators'
      )
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      r.policyname,
      r.schemaname,
      r.tablename
    );
  end loop;
end $$;


-- -----------------------------------------------------------------------------
-- 3. Явно включаем RLS
-- -----------------------------------------------------------------------------
alter table public.experiments              enable row level security;
alter table public.reagents                 enable row level security;
alter table public.products                 enable row level security;
alter table public.attachments              enable row level security;
alter table public.experiment_collaborators enable row level security;


-- -----------------------------------------------------------------------------
-- 4. experiments
-- -----------------------------------------------------------------------------
-- Владелец или любой соавтор (viewer/editor) может читать.
create policy "experiments_select_access"
  on public.experiments
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
    )
  );

-- Создавать можно только свою запись.
create policy "experiments_insert_owner"
  on public.experiments
  for insert
  to authenticated
  with check (user_id = auth.uid());

-- Владелец или editor может изменять.
create policy "experiments_update_editor"
  on public.experiments
  for update
  to authenticated
  using (
    user_id = auth.uid()
    or id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  )
  with check (
    user_id = auth.uid()
    or id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

-- Удалять может только владелец.
create policy "experiments_delete_owner"
  on public.experiments
  for delete
  to authenticated
  using (user_id = auth.uid());


-- -----------------------------------------------------------------------------
-- 5. reagents
-- -----------------------------------------------------------------------------
create policy "reagents_select_access"
  on public.reagents
  for select
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
    )
  );

create policy "reagents_insert_editor"
  on public.reagents
  for insert
  to authenticated
  with check (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

create policy "reagents_update_editor"
  on public.reagents
  for update
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  )
  with check (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

create policy "reagents_delete_editor"
  on public.reagents
  for delete
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );


-- -----------------------------------------------------------------------------
-- 6. products
-- -----------------------------------------------------------------------------
create policy "products_select_access"
  on public.products
  for select
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
    )
  );

create policy "products_insert_editor"
  on public.products
  for insert
  to authenticated
  with check (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

create policy "products_update_editor"
  on public.products
  for update
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  )
  with check (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

create policy "products_delete_editor"
  on public.products
  for delete
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );


-- -----------------------------------------------------------------------------
-- 7. attachments (метаданные файлов)
-- -----------------------------------------------------------------------------
create policy "attachments_select_access"
  on public.attachments
  for select
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
    )
  );

create policy "attachments_insert_editor"
  on public.attachments
  for insert
  to authenticated
  with check (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

create policy "attachments_update_editor"
  on public.attachments
  for update
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  )
  with check (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );

create policy "attachments_delete_editor"
  on public.attachments
  for delete
  to authenticated
  using (
    experiment_id in (
      select id
      from public.experiments
      where user_id = auth.uid()
    )
    or experiment_id in (
      select experiment_id
      from public.experiment_collaborators
      where user_id = auth.uid()
        and role = 'editor'
    )
  );


-- -----------------------------------------------------------------------------
-- 8. experiment_collaborators
-- -----------------------------------------------------------------------------
-- Ключевой момент для устранения рекурсии:
--   * политика SELECT — только «своя строка», без обращения к experiments;
--   * INSERT/DELETE-политик нет: приглашения создаются и меняются только через
--     RPC share_experiment (security definer), который сам проверяет владельца.
create policy "experiment_collaborators_select_own"
  on public.experiment_collaborators
  for select
  to authenticated
  using (user_id = auth.uid());


-- -----------------------------------------------------------------------------
-- 9. Сброс кэша схемы PostgREST
-- -----------------------------------------------------------------------------
notify pgrst, 'reload schema';


-- =============================================================================
--  ПРОВЕРКА (выполнить в SQL Editor после применения)
-- =============================================================================
-- 1) Политики — ожидается 4 + 4 + 4 + 4 + 1 = 17:
--
--   select tablename, policyname, cmd
--   from pg_policies
--   where schemaname = 'public'
--     and tablename in ('experiments', 'reagents', 'products', 'attachments',
--                       'experiment_collaborators')
--   order by tablename, cmd;
--
-- 2) RLS включён на пяти таблицах:
--
--   select c.relname, c.relrowsecurity as rls
--   from pg_class c
--   join pg_namespace n on n.oid = c.relnamespace
--   where n.nspname = 'public'
--     and c.relname in ('experiments', 'reagents', 'products', 'attachments',
--                       'experiment_collaborators')
--   order by c.relname;
--
-- 3) Проверка владельца (подставьте UUID владельца и UUID эксперимента):
--
--   begin;
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"UUID-ВЛАДЕЛЬЦА","role":"authenticated"}';
--
--   select count(*) from public.experiments;
--   select count(*) from public.experiments
--   where id = 'UUID-ЭКСПЕРИМЕНТА';
--
--   rollback;
--   -- ожидается: владелец видит свою запись, без 403.
-- =============================================================================
