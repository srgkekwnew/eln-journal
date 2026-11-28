-- =============================================================================
--  Электронный лабораторный журнал (ELN) — ХРАНИЛИЩЕ ФАЙЛОВ (Supabase Storage)
--  Файл 3 из 4. Применять после 01_schema.sql → 02_rls.sql.
--  Создаёт приватный бакет attachments и политики Storage.
--  Для совместной работы затем примените 04_collaboration.sql: он заменяет
--  политики Storage на «владелец или соавтор» и путь в папке владельца.
--
--  Зачем: таблица public.attachments хранит только метаданные (имя, размер,
--  MIME, storage_path). Сами файлы (спектры, фото установки) лежат в бакете
--  Storage — так база не разрастается до гигабайтов.
--
--  Соглашение о путях:  <owner_id>/<experiment_id>/<attachment_id>
--  Первый сегмент пути = владелец файла; по нему работают политики ниже.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Приватный бакет attachments
-- -----------------------------------------------------------------------------
-- public = false: файл нельзя открыть по прямой ссылке — только скачать
-- авторизованным запросом (createSignedUrl).
-- file_size_limit = 26 214 400 байт = 25 МБ (тот же лимит, что в PRD §11).
-- on conflict do nothing — повторный запуск скрипта не ломается.
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 26214400)
on conflict (id) do nothing;


-- -----------------------------------------------------------------------------
-- 2. Политики на объекты бакета (RLS в Storage включать не нужно —
--    storage.objects уже защищён, политики Supabase включает сам)
-- -----------------------------------------------------------------------------
-- storage.foldername(name) — массив папок пути; [1] — первый сегмент,
-- то есть наш <user_id>. Пользователь работает только в своей «папке».

drop policy if exists "attachments_read_own" on storage.objects;
create policy "attachments_read_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "attachments_upload_own" on storage.objects;
create policy "attachments_upload_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "attachments_update_own" on storage.objects;
create policy "attachments_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "attachments_delete_own" on storage.objects;
create policy "attachments_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- =============================================================================
--  Если при выполнении этого файла появилась ошибка
--  «must be owner of table objects» — значит, у роли SQL Editor нет прав
--  на таблицы схемы storage. Тогда то же самое проще сделать мышкой:
--    Storage → Create bucket → name: attachments, Public: OFF,
--    file size limit: 25 MB (если поле есть) → Save.
--    Storage → Policies → New policy → For full customization →
--    выбрать политики Select / Insert / Update / Delete с условием
--    (storage.foldername(name))[1] = auth.uid()::text.
--  Это эквивалент кода выше, ошибки в базе не будет — просто другой путь.
-- =============================================================================
