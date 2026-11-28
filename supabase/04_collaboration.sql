-- =============================================================================
--  Электронный лабораторный журнал (ELN) — СОВМЕСТНАЯ РАБОТА
--  Файл 4. Применять после 01_schema.sql → 02_rls.sql → 03_storage.sql.
--
--  Что делает:
--    1) создаёт таблицу experiment_collaborators;
--    2) добавляет RLS-политики «владелец ИЛИ соавтор» для experiments,
--       reagents, products, attachments;
--    3) запрещает менять владельца эксперимента;
--    4) добавляет RPC share_experiment(experiment_id, email) — безопасный
--       поиск пользователя по email без доступа браузера к auth.users;
--    5) обновляет политики Storage: файлы соавторов лежат в папке владельца.
--
--  Скрипт идемпотентный: повторный запуск не ломает данные.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Таблица соавторов
-- -----------------------------------------------------------------------------
-- user_id — приглашённый пользователь, а не владелец эксперимента.
-- Владелец по-прежнему хранится в experiments.user_id.
create table if not exists public.experiment_collaborators (
  id            uuid primary key default gen_random_uuid(),
  experiment_id uuid not null
                  references public.experiments (id) on delete cascade,
  user_id       uuid not null
                  references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),

  -- Один и тот же пользователь не может быть приглашён дважды.
  constraint experiment_collaborators_experiment_user_key
    unique (experiment_id, user_id)
);

comment on table public.experiment_collaborators is
  'Соавторы эксперимента: user_id получает доступ к experiment_id. Владелец — experiments.user_id.';
comment on column public.experiment_collaborators.user_id is
  'Приглашённый пользователь (не владелец). Удаление пользователя убирает приглашение.';

-- Уникальный индекс (experiment_id, user_id) уже покрывает поиск по эксперименту.
-- Отдельный индекс нужен для запроса «все эксперименты, где я соавтор».
create index if not exists experiment_collaborators_user_idx
  on public.experiment_collaborators (user_id);

alter table public.experiment_collaborators enable row level security;

grant select, insert, delete
  on public.experiment_collaborators
  to authenticated;

revoke all on public.experiment_collaborators from anon;


-- -----------------------------------------------------------------------------
-- 2. Вспомогательные функции
-- -----------------------------------------------------------------------------
-- security definer + search_path = '': функции обходят RLS внутри себя,
-- поэтому политика experiments не рекурсивно обращается к самой себе.
-- Снаружи каждая функция возвращает только boolean для текущего auth.uid().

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

revoke all on function public.is_experiment_owner(uuid) from PUBLIC;
revoke all on function public.is_experiment_owner(uuid) from anon;
grant execute on function public.is_experiment_owner(uuid) to authenticated;


create or replace function public.can_access_experiment(p_experiment_id uuid)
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
        )
      )
  );
$$;

comment on function public.can_access_experiment(uuid) is
  'true, если текущий пользователь — владелец или соавтор эксперимента.';

revoke all on function public.can_access_experiment(uuid) from PUBLIC;
revoke all on function public.can_access_experiment(uuid) from anon;
grant execute on function public.can_access_experiment(uuid) to authenticated;


-- Проверка доступа к объекту Storage по пути <owner_id>/<experiment_id>/<file>.
-- Для чтения и удаления достаточно доступа к эксперименту.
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

-- Для записи дополнительно требуем, чтобы первый сегмент пути был папкой
-- владельца эксперимента. Так соавтор не может писать в чужую папку.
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
      and public.can_access_experiment(e.id)
  );
$$;

revoke all on function public.can_access_experiment_path(text) from PUBLIC;
revoke all on function public.can_access_experiment_path(text) from anon;
grant execute on function public.can_access_experiment_path(text) to authenticated;

revoke all on function public.can_write_experiment_path(text) from PUBLIC;
revoke all on function public.can_write_experiment_path(text) from anon;
grant execute on function public.can_write_experiment_path(text) to authenticated;


-- -----------------------------------------------------------------------------
-- 3. Политики таблицы experiment_collaborators
-- -----------------------------------------------------------------------------
drop policy if exists "experiment_collaborators_select" on public.experiment_collaborators;
create policy "experiment_collaborators_select"
  on public.experiment_collaborators
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_experiment_owner(experiment_id)
  );

-- Напрямую через Data API приглашать может только владелец.
-- Приложение использует RPC share_experiment, но политика закрывает обход.
drop policy if exists "experiment_collaborators_insert" on public.experiment_collaborators;
create policy "experiment_collaborators_insert"
  on public.experiment_collaborators
  for insert
  to authenticated
  with check (
    public.is_experiment_owner(experiment_id)
    and user_id <> (select auth.uid())
  );

drop policy if exists "experiment_collaborators_delete" on public.experiment_collaborators;
create policy "experiment_collaborators_delete"
  on public.experiment_collaborators
  for delete
  to authenticated
  using (public.is_experiment_owner(experiment_id));

-- UPDATE-политики нет: у приглашения нет изменяемых полей.


-- -----------------------------------------------------------------------------
-- 4. Политики experiments
-- -----------------------------------------------------------------------------
-- Чтение и редактирование: владелец или соавтор.
-- Удаление: только владелец.
-- Вставка: только своя запись.
-- Смена владельца запрещена триггером ниже.

drop policy if exists "experiments_select_own" on public.experiments;
drop policy if exists "experiments_select_access" on public.experiments;
create policy "experiments_select_access"
  on public.experiments
  for select
  to authenticated
  using (public.can_access_experiment(id));

drop policy if exists "experiments_insert_own" on public.experiments;
drop policy if exists "experiments_insert_owner" on public.experiments;
create policy "experiments_insert_owner"
  on public.experiments
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "experiments_update_own" on public.experiments;
drop policy if exists "experiments_update_access" on public.experiments;
create policy "experiments_update_access"
  on public.experiments
  for update
  to authenticated
  using (public.can_access_experiment(id))
  with check (public.can_access_experiment(id));

drop policy if exists "experiments_delete_own" on public.experiments;
drop policy if exists "experiments_delete_owner" on public.experiments;
create policy "experiments_delete_owner"
  on public.experiments
  for delete
  to authenticated
  using (user_id = (select auth.uid()));


-- Запрет смены владельца. Без этого соавтор мог бы через UPDATE
-- переписать experiments.user_id на себя и «забрать» запись.
create or replace function public.prevent_experiment_owner_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Нельзя изменить владельца эксперимента'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists experiments_owner_immutable on public.experiments;
create trigger experiments_owner_immutable
  before update of user_id on public.experiments
  for each row execute function public.prevent_experiment_owner_change();


-- -----------------------------------------------------------------------------
-- 5. Политики дочерних таблиц
-- -----------------------------------------------------------------------------
-- user_id дочерней строки — всегда владелец эксперимента.
-- Составной FK (experiment_id, user_id) → experiments(id, user_id)
-- физически не даёт подставить чужого владельца. Поэтому RLS проверяет
-- только доступ к эксперименту; отдельная проверка user_id не нужна.

-- reagents
drop policy if exists "reagents_select_own" on public.reagents;
drop policy if exists "reagents_select_access" on public.reagents;
create policy "reagents_select_access"
  on public.reagents
  for select
  to authenticated
  using (public.can_access_experiment(experiment_id));

drop policy if exists "reagents_insert_own" on public.reagents;
drop policy if exists "reagents_insert_access" on public.reagents;
create policy "reagents_insert_access"
  on public.reagents
  for insert
  to authenticated
  with check (public.can_access_experiment(experiment_id));

drop policy if exists "reagents_update_own" on public.reagents;
drop policy if exists "reagents_update_access" on public.reagents;
create policy "reagents_update_access"
  on public.reagents
  for update
  to authenticated
  using (public.can_access_experiment(experiment_id))
  with check (public.can_access_experiment(experiment_id));

drop policy if exists "reagents_delete_own" on public.reagents;
drop policy if exists "reagents_delete_access" on public.reagents;
create policy "reagents_delete_access"
  on public.reagents
  for delete
  to authenticated
  using (public.can_access_experiment(experiment_id));

-- products
drop policy if exists "products_select_own" on public.products;
drop policy if exists "products_select_access" on public.products;
create policy "products_select_access"
  on public.products
  for select
  to authenticated
  using (public.can_access_experiment(experiment_id));

drop policy if exists "products_insert_own" on public.products;
drop policy if exists "products_insert_access" on public.products;
create policy "products_insert_access"
  on public.products
  for insert
  to authenticated
  with check (public.can_access_experiment(experiment_id));

drop policy if exists "products_update_own" on public.products;
drop policy if exists "products_update_access" on public.products;
create policy "products_update_access"
  on public.products
  for update
  to authenticated
  using (public.can_access_experiment(experiment_id))
  with check (public.can_access_experiment(experiment_id));

drop policy if exists "products_delete_own" on public.products;
drop policy if exists "products_delete_access" on public.products;
create policy "products_delete_access"
  on public.products
  for delete
  to authenticated
  using (public.can_access_experiment(experiment_id));

-- attachments
drop policy if exists "attachments_select_own" on public.attachments;
drop policy if exists "attachments_select_access" on public.attachments;
create policy "attachments_select_access"
  on public.attachments
  for select
  to authenticated
  using (public.can_access_experiment(experiment_id));

drop policy if exists "attachments_insert_own" on public.attachments;
drop policy if exists "attachments_insert_access" on public.attachments;
create policy "attachments_insert_access"
  on public.attachments
  for insert
  to authenticated
  with check (public.can_access_experiment(experiment_id));

drop policy if exists "attachments_update_own" on public.attachments;
drop policy if exists "attachments_update_access" on public.attachments;
create policy "attachments_update_access"
  on public.attachments
  for update
  to authenticated
  using (public.can_access_experiment(experiment_id))
  with check (public.can_access_experiment(experiment_id));

drop policy if exists "attachments_delete_own" on public.attachments;
drop policy if exists "attachments_delete_access" on public.attachments;
create policy "attachments_delete_access"
  on public.attachments
  for delete
  to authenticated
  using (public.can_access_experiment(experiment_id));


-- -----------------------------------------------------------------------------
-- 6. RPC: приглашение по email
-- -----------------------------------------------------------------------------
-- Браузер не может читать auth.users. Эта функция делает это на сервере,
-- проверяет, что вызывающий — владелец эксперимента, и возвращает код статуса.
-- Email нигде не возвращается и не логируется.
create or replace function public.share_experiment(
  p_experiment_id uuid,
  p_email text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_owner  uuid;
  v_target uuid;
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_rows   integer := 0;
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

  insert into public.experiment_collaborators (experiment_id, user_id)
  values (p_experiment_id, v_target)
  on conflict (experiment_id, user_id) do nothing;

  get diagnostics v_rows = row_count;

  if v_rows > 0 then
    return 'ok';
  end if;

  return 'already_shared';
end;
$$;

comment on function public.share_experiment(uuid, text) is
  'Приглашает зарегистрированного пользователя по email. Возвращает ok / user_not_found / already_shared / self / not_owner / not_found / invalid_email / not_authenticated.';

revoke all on function public.share_experiment(uuid, text) from PUBLIC;
revoke all on function public.share_experiment(uuid, text) from anon;
grant execute on function public.share_experiment(uuid, text) to authenticated;


-- -----------------------------------------------------------------------------
-- 7. Storage: доступ к файлам совместного эксперимента
-- -----------------------------------------------------------------------------
-- Путь: <owner_id>/<experiment_id>/<attachment_id>.
-- Читать может владелец и соавтор; писать соавтор может только в папку
-- владельца; удалять — владелец и соавтор.
-- Благодаря пути в папке владельца он может удалить все файлы даже после
-- удаления строки experiments: первый сегмент пути всё ещё равен его uid.

drop policy if exists "attachments_read_own" on storage.objects;
drop policy if exists "attachments_read_access" on storage.objects;
create policy "attachments_read_access"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'attachments'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or public.can_access_experiment_path(name)
    )
  );

drop policy if exists "attachments_upload_own" on storage.objects;
drop policy if exists "attachments_upload_access" on storage.objects;
create policy "attachments_upload_access"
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

drop policy if exists "attachments_update_own" on storage.objects;
drop policy if exists "attachments_update_access" on storage.objects;
create policy "attachments_update_access"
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

drop policy if exists "attachments_delete_own" on storage.objects;
drop policy if exists "attachments_delete_access" on storage.objects;
create policy "attachments_delete_access"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'attachments'
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or public.can_access_experiment_path(name)
    )
  );
