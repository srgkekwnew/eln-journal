/** Ограничение размера одного вложения (PRD, раздел 11). */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

const DB_NAME = 'eln-files';
const STORE_NAME = 'files';
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Браузер не поддерживает локальное хранилище файлов'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть хранилище файлов'));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();

  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = run(transaction.objectStore(STORE_NAME));

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Ошибка хранилища файлов'));
    transaction.oncomplete = () => database.close();
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Операция с файлами отменена'));
    };
  });
}

export async function putFile(id: string, blob: Blob): Promise<void> {
  await withStore('readwrite', (store) => store.put(blob, id));
}

export async function getFile(id: string): Promise<Blob | null> {
  const blob = await withStore<Blob | undefined>('readonly', (store) => store.get(id));
  return blob ?? null;
}

export async function deleteFile(id: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(id));
}

export async function deleteFiles(ids: readonly string[]): Promise<void> {
  await Promise.all(ids.map((id) => deleteFile(id)));
}

/** Удаляет файлы, не привязанные ни к одной записи журнала (сборка мусора). */
export async function pruneFiles(keepIds: readonly string[]): Promise<number> {
  const keys = await withStore<IDBValidKey[]>('readonly', (store) => store.getAllKeys());
  const keep = new Set(keepIds);
  const orphans = keys.map(String).filter((key) => !keep.has(key));

  await deleteFiles(orphans);
  return orphans.length;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
