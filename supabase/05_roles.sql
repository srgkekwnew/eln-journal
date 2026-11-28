-- =============================================================================
--  Электронный лабораторный журнал (ELN) — РОЛИ СОВМЕСТНОГО ДОСТУПА
--  Файл 5. Применять после 01_schema.sql → 02_rls.sql → 03_storage.sql
--  → 04_collaboration.sql.
--
--  Что делает:
--    1) добавляет experiment_collaborators.role ('viewer' | 'editor');
--    2) вводит can_edit_experiment(): владелец или соавтор с ролью editor;
--    3) оставляет SELECT всем соавторам (viewer и editor), а изменение
--       существующих experiments/reagents/products/attachments и запись
--       файлов в Storage разрешает только владельцу и editor; создавать свои
--       эксперименты по-прежнему может любой authenticated (он становится
--       владельцем), а удалять саму запись — только владелец;
--    4) обновляет RPC share_experiment(..., p_role) и позволяет менять роль
--       повторным приглашением.
--
--  Скрипт идемпотентный: повторный запуск не ломает данные.
--  Старые приглашения после миграции получают role = 'editor', то есть
--  сохраняют то поведение, которое было до появления ролей.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Роль соавтора
-- -----------------------------------------------------------------------------
-- Добавляем колонку без NOT NULL, чтобы скрипт можно было безопасно
-- перезапустить даже после частично применённой миграции.
alter table public.experiment_collaborators
  add column if not exists role text;

-- Существующие приглашения становятся editor: поведение не меняется.
update public.experiment_collaborators
  set role = 'editor'
  where role is null;

alter table public.experiment_collaborators
  alter column role set default 'editor';

alter table public.experiment_collaborators
  alter column role set not null;

alter table public.experiment_collaborators
  drop constraint if exists experiment_collaborators_role_check;

alter table public.experiment_collaborators
  add constraint experiment_collaborators_role_check
  check (role in ('viewer', 'editor'));

comment on column public.experiment_collaborators.role is
  'Уровень доступа: viewer — только чтение, editor — чтение и запись. Владелец всегда имеет полный доступ.';


-- -----------------------------------------------------------------------------
-- 2. Вспомогательные функции
-- -----------------------------------------------------------------------------
-- security definer + search_path = '': функции обходят RLS внутри себя,
-- поэтому политика experiments не рекурсивно обращается к самой себе.
-- Снаружи каждая функция возвращает только boolean для текущего auth.uid().

create or replace function public.can_edit_experiment(p_experiment_id uuid)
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
      and (
        e.user_id = (select auth.uid())
        or exists (
          select 1
          from public.experiment_collaborators c
          where c.experiment_id = e.id
            and c.user_id = (select auth.uid())
            and c.role = 'editor'
        )
      )
  );
$$;

comment on function public.can_edit_experiment(uuid) is
  'true, если текущий пользователь — владелец или соавтор с ролью editor.';

revoke all on function public.can_edit_experiment(uuid) from PUBLIC;
revoke all on function public.can_edit_experiment(uuid) from anon;
grant execute on function public.can_edit_experiment(uuid) to authenticated;


-- Проверка записи в Storage по пути <owner_id>/<experiment_id>/<file>.
-- Теперь «писать» может владелец и editor; viewer — только читать
-- (для чтения остаётся can_access_experiment_path из 04_collaboration.sql).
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

comment on function public.can_write_experiment_path(text) is
  'true, если текущий пользователь — владелец или editor и путь лежит в папке владельца эксперимента.';

revoke all on function public.can_write_experiment_path(text) from PUBLIC;
revoke all on function public.can_write_experiment_path(text) from anon;
grant execute on function public.can_write_experiment_path(text) to authenticated;


-- -----------------------------------------------------------------------------
-- 3. Политики experiments
-- -----------------------------------------------------------------------------
-- SELECT не меняем: experiments_select_access из 04_collaboration.sql
-- разрешает владельцу, viewer и editor.
-- INSERT — только своя запись, DELETE — только владелец (как и раньше).
-- UPDATE — теперь только владелец или editor.

drop policy if exists "experiments_update_access" on public.experiments;
drop policy if exists "experiments_update_editor" on public.experiments;
create policy "experiments_update_editor"
  on public.experiments
  for update
  to authenticated
  using (public.can_edit_experiment(id))
  with check (public.can_edit_experiment(id));


-- -----------------------------------------------------------------------------
-- 4. Политики дочерних таблиц
-- -----------------------------------------------------------------------------
-- SELECT-политики *_access из 04_collaboration.sql оставляем как есть:
-- viewer должен читать реагенты, продукт и метаданные файлов.
-- INSERT/UPDATE/DELETE — только владелец или editor.

-- reagents
drop policy if exists "reagents_insert_access" on public.reagents;
drop policy if exists "reagents_insert_editor" on public.reagents;
create policy "reagents_insert_editor"
  on public.reagents
  for insert
  to authenticated
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "reagents_update_access" on public.reagents;
drop policy if exists "reagents_update_editor" on public.reagents;
create policy "reagents_update_editor"
  on public.reagents
  for update
  to authenticated
  using (public.can_edit_experiment(experiment_id))
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "reagents_delete_access" on public.reagents;
drop policy if exists "reagents_delete_editor" on public.reagents;
create policy "reagents_delete_editor"
  on public.reagents
  for delete
  to authenticated
  using (public.can_edit_experiment(experiment_id));

-- products
drop policy if exists "products_insert_access" on public.products;
drop policy if exists "products_insert_editor" on public.products;
create policy "products_insert_editor"
  on public.products
  for insert
  to authenticated
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "products_update_access" on public.products;
drop policy if exists "products_update_editor" on public.products;
create policy "products_update_editor"
  on public.products
  for update
  to authenticated
  using (public.can_edit_experiment(experiment_id))
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "products_delete_access" on public.products;
drop policy if exists "products_delete_editor" on public.products;
create policy "products_delete_editor"
  on public.products
  for delete
  to authenticated
  using (public.can_edit_experiment(experiment_id));

-- attachments (метаданные файлов)
drop policy if exists "attachments_insert_access" on public.attachments;
drop policy if exists "attachments_insert_editor" on public.attachments;
create policy "attachments_insert_editor"
  on public.attachments
  for insert
  to authenticated
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "attachments_update_access" on public.attachments;
drop policy if exists "attachments_update_editor" on public.attachments;
create policy "attachments_update_editor"
  on public.attachments
  for update
  to authenticated
  using (public.can_edit_experiment(experiment_id))
  with check (public.can_edit_experiment(experiment_id));

drop policy if exists "attachments_delete_access" on public.attachments;
drop policy if exists "attachments_delete_editor" on public.attachments;
create policy "attachments_delete_editor"
  on public.attachments
  for delete
  to authenticated
  using (public.can_edit_experiment(experiment_id));


-- -----------------------------------------------------------------------------
-- 5. Storage: чтение — всем соавторам, запись и удаление — editor
-- -----------------------------------------------------------------------------
-- Путь: <owner_id>/<experiment_id>/<attachment_id>.
-- SELECT-политика attachments_read_access из 04_collaboration.sql остаётся:
-- viewer может скачивать файлы, но не менять их.

drop policy if exists "attachments_upload_access" on storage.objects;
drop policy if exists "attachments_upload_editor" on storage.objects;
create policy "attachments_upload_editor"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'attachments'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or public.can_write_experiment_path(name)
    )
  );

drop policy if exists "attachments_update_access" on storage.objects;
drop policy if exists "attachments_update_editor" on storage.objects;
create policy "attachments_update_editor"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'attachments'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or public.can_write_experiment_path(name)
    )
  )
  with check (
    bucket_id = 'attachments'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or public.can_write_experiment_path(name)
    )
  );

drop policy if exists "attachments_delete_access" on storage.objects;
drop policy if exists "attachments_delete_editor" on storage.objects;
create policy "attachments_delete_editor"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'attachments'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or public.can_write_experiment_path(name)
    )
  );


-- -----------------------------------------------------------------------------
-- 6. RPC: приглашение по email с ролью
-- -----------------------------------------------------------------------------
-- Старую двухаргументную версию удаляем: иначе PostgREST может не выбрать
-- перегрузку. Новую можно вызывать и с двумя аргументами — p_role по умолчанию
-- 'editor', поэтому старый клиент продолжит работать.
drop function if exists public.share_experiment(uuid, text);

create or replace function public.share_experiment(
  p_experiment_id uuid,
  p_email text,
  p_role text default 'editor'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller        uuid := (select auth.uid());
  v_owner         uuid;
  v_target        uuid;
  v_email         text := lower(btrim(coalesce(p_email, '')));
  v_role          text := lower(btrim(coalesce(p_role, 'editor')));
  v_existing_role text;
begin
  if v_caller is null then
    return 'not_authenticated';
  end if;

  if v_email = '' or position('@' in v_email) < 2 then
    return 'invalid_email';
  end if;

  select e.user_id
    into v_owner
  from public.experiments e
  where e.id = p_experiment_id;

  if v_owner is null then
    return 'not_found';
  end if;

  if v_owner <> v_caller then
    return 'not_owner';
  end if;

  if v_role not in ('viewer', 'editor') then
    return 'invalid_role';
  end if;

  select u.id
    into v_target
  from auth.users u
  where lower(u.email) = v_email
  limit 1;

  if v_target is null then
    return 'user_not_found';
  end if;

  if v_target = v_owner then
    return 'self';
  end if;

  select c.role
    into v_existing_role
  from public.experiment_collaborators c
  where c.experiment_id = p_experiment_id
    and c.user_id = v_target;

  -- Приглашения ещё нет — создаём с выбранной ролью.
  if not found then
    insert into public.experiment_collaborators (experiment_id, user_id, role)
    values (p_experiment_id, v_target, v_role);
    return 'ok';
  end if;

  -- Приглашение уже есть и роль та же — ничего не меняем.
  if v_existing_role = v_role then
    return 'already_shared';
  end if;

  -- Повторное приглашение с другой ролью меняет уровень доступа.
  update public.experiment_collaborators
    set role = v_role
  where experiment_id = p_experiment_id
    and user_id = v_target;

  return 'updated';
end;
$$;

comment on function public.share_experiment(uuid, text, text) is
  'Приглашает зарегистрированного пользователя по email с ролью viewer/editor. Повторное приглашение меняет роль. Возвращает ok / updated / already_shared / invalid_role / user_not_found / self / not_owner / not_found / invalid_email / not_authenticated.';

revoke all on function public.share_experiment(uuid, text, text) from PUBLIC;
revoke all on function public.share_experiment(uuid, text, text) from anon;
grant execute on function public.share_experiment(uuid, text, text) to authenticated;


-- -----------------------------------------------------------------------------
-- 7. Сброс кэша схемы PostgREST
-- -----------------------------------------------------------------------------
-- Чтобы Supabase сразу увидел новую колонку, RPC и политики.
notify pgrst, 'reload schema';
