import { describe, expect, it } from 'vitest';
import {
  ATTACHMENTS_BUCKET,
  MAX_ATTACHMENT_BYTES,
  attachmentPath,
  formatBytes,
  mapStorageError,
} from './files';

describe('formatBytes', () => {
  it('показывает байты', () => {
    expect(formatBytes(512)).toBe('512 Б');
  });

  it('показывает килобайты', () => {
    expect(formatBytes(2048)).toBe('2.0 КБ');
  });

  it('показывает мегабайты', () => {
    expect(formatBytes(25 * 1024 * 1024)).toBe('25.0 МБ');
  });

  it('возвращает прочерк для некорректных значений', () => {
    expect(formatBytes(Number.NaN)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('ограничение вложений', () => {
  it('равно 25 МБ', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(25 * 1024 * 1024);
  });

  it('бакет называется attachments', () => {
    expect(ATTACHMENTS_BUCKET).toBe('attachments');
  });
});

describe('путь в Supabase Storage', () => {
  it('строится как owner_id/experiment_id/attachment_id', () => {
    expect(attachmentPath('owner-1', 'exp-1', 'file-1')).toBe('owner-1/exp-1/file-1');
  });

  it('всегда ставит владельца первым сегментом пути', () => {
    const path = attachmentPath('owner-1', 'exp-1', 'file-1');
    expect(path.split('/')[0]).toBe('owner-1');
  });
});

describe('ошибки Storage', () => {
  it('подсказывает применить 03_storage.sql, если бакета нет', () => {
    expect(mapStorageError({ message: 'Bucket not found' })).toContain('03_storage.sql');
  });

  it('объясняет превышение размера', () => {
    expect(mapStorageError({ message: 'Payload too large' })).toContain('25 МБ');
  });

  it('объясняет отсутствие сети', () => {
    expect(mapStorageError({ message: 'Failed to fetch' })).toContain('Нет связи с сервером');
  });

  it('объясняет отказ доступа', () => {
    expect(mapStorageError({ message: 'Unauthorized', statusCode: 403 })).toContain(
      'Нет доступа к файлу',
    );
  });

  it('использует запасной текст', () => {
    expect(mapStorageError({ message: 'unknown' }, 'Свой текст')).toBe('Свой текст');
  });
});
