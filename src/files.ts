import { getSupabase } from './supabase';
import type { AttachmentMeta } from './types';

/** Ограничение размера одного вложения (PRD, раздел 11). */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/** Приватный бакет Supabase Storage (см. supabase/03_storage.sql). */
export const ATTACHMENTS_BUCKET = 'attachments';

interface ErrorLike {
  message?: string;
  statusCode?: string | number;
  error?: string;
}

/**
 * Путь объекта: <owner_id>/<experiment_id>/<attachment_id>.
 * Файлы соавторов тоже лежат в папке владельца — так владелец может их
 * скачать и удалить, а после удаления записи не остаются сироты.
 */
export function attachmentPath(
  ownerId: string,
  experimentId: string,
  attachmentId: string,
): string {
  return `${ownerId}/${experimentId}/${attachmentId}`;
}

/** Переводит ошибку Storage/PostgREST в понятное сообщение. */
export function mapStorageError(
  error: ErrorLike | null | undefined,
  fallback = 'Не удалось выполнить операцию с файлом. Попробуйте ещё раз.',
): string {
  if (!error) return fallback;

  const message = `${error.message ?? ''} ${error.error ?? ''}`.toLowerCase();
  const status = String(error.statusCode ?? '');

  if (message.includes('bucket not found')) {
    return 'Бакет attachments не создан. Примените supabase/03_storage.sql';
  }
  if (message.includes('payload too large') || message.includes('maximum allowed size')) {
    return 'Файл больше 25 МБ — выберите файл меньше';
  }
  if (
    message.includes('failed to fetch') ||
    message.includes('fetch failed') ||
    message.includes('network') ||
    message.includes('timed out')
  ) {
    return 'Нет связи с сервером Supabase. Проверьте интернет и повторите';
  }
  if (
    message.includes('unauthorized') ||
    message.includes('row-level security') ||
    message.includes('permission denied') ||
    status === '401' ||
    status === '403'
  ) {
    return 'Нет доступа к файлу. Войдите заново';
  }
  if (message.includes('not found') || status === '404') {
    return 'Файл не найден в хранилище';
  }

  return fallback;
}

interface UploadInput {
  /** Владелец эксперимента: он же первый сегмент пути и user_id строки. */
  ownerId: string;
  experimentId: string;
  productId: string | null;
  scope: 'experiment' | 'product';
  meta: AttachmentMeta;
  file: Blob;
}

/**
 * Загружает файл в Storage и сразу создаёт строку в attachments.
 * При ошибке вставки метаданных удаляет уже загруженный объект.
 */
export async function uploadAttachment(input: UploadInput): Promise<AttachmentMeta> {
  const { ownerId, experimentId, productId, scope, meta, file } = input;

  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('Файл больше 25 МБ — выберите файл меньше');
  }

  const supabase = getSupabase();
  const path = meta.storagePath ?? attachmentPath(ownerId, experimentId, meta.id);

  const { error: uploadError } = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .upload(path, file, {
      contentType: meta.mime || 'application/octet-stream',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(mapStorageError(uploadError, 'Не удалось загрузить файл в Supabase'));
  }

  const { error: insertError } = await supabase.from('attachments').insert({
    id: meta.id,
    user_id: ownerId,
    experiment_id: experimentId,
    product_id: productId,
    scope,
    name: meta.name || 'файл',
    mime: meta.mime || 'application/octet-stream',
    size_bytes: meta.size,
    storage_path: path,
    added_at: meta.addedAt,
  });

  if (insertError) {
    // Компенсация: без строки в attachments файл стал бы сиротой.
    await supabase.storage.from(ATTACHMENTS_BUCKET).remove([path]);
    throw new Error(mapStorageError(insertError, 'Не удалось сохранить метаданные файла'));
  }

  return { ...meta, storagePath: path };
}

/** Скачивает файл из приватного бакета. */
export async function downloadAttachment(meta: AttachmentMeta): Promise<Blob> {
  if (!meta.storagePath) {
    throw new Error('Файл ещё не загружен в хранилище');
  }

  const { data, error } = await getSupabase()
    .storage.from(ATTACHMENTS_BUCKET)
    .download(meta.storagePath);

  if (error) {
    throw new Error(mapStorageError(error, 'Не удалось скачать файл'));
  }
  if (!data) {
    throw new Error('Файл не найден в хранилище');
  }

  return data;
}

/** Удаляет объект из Storage и строку из attachments. */
export async function deleteAttachment(meta: AttachmentMeta): Promise<void> {
  const supabase = getSupabase();

  if (meta.storagePath) {
    const { error: storageError } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .remove([meta.storagePath]);
    if (storageError) {
      throw new Error(mapStorageError(storageError, 'Не удалось удалить файл из хранилища'));
    }
  }

  const { error } = await supabase.from('attachments').delete().eq('id', meta.id);
  if (error) {
    throw new Error(mapStorageError(error, 'Не удалось удалить запись о файле'));
  }
}

/**
 * Копирует объект Storage для дублирования записи.
 * Возвращает путь нового объекта; строку attachments создаст createExperiment.
 */
export async function copyAttachmentFile(input: {
  /** Владелец новой копии — текущий пользователь. */
  ownerId: string;
  experimentId: string;
  source: AttachmentMeta;
  targetId: string;
}): Promise<string> {
  const { ownerId, experimentId, source, targetId } = input;
  if (!source.storagePath) {
    throw new Error('У исходного файла не найден путь в хранилище');
  }

  const supabase = getSupabase();
  const targetPath = attachmentPath(ownerId, experimentId, targetId);

  const { error } = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .copy(source.storagePath, targetPath);

  if (!error) return targetPath;

  // Резервный путь на случай, если copy недоступен: скачать и загрузить заново.
  const blob = await downloadAttachment(source);
  const { error: uploadError } = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .upload(targetPath, blob, {
      contentType: source.mime || 'application/octet-stream',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(mapStorageError(uploadError, 'Не удалось скопировать файл'));
  }

  return targetPath;
}

/** Удаляет объекты эксперимента; ошибки не должны мешать удалить запись. */
export async function deleteExperimentFiles(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return;

  try {
    await getSupabase().storage.from(ATTACHMENTS_BUCKET).remove([...paths]);
  } catch {
    /* объект мог быть уже удалён — запись в базе всё равно важнее */
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
