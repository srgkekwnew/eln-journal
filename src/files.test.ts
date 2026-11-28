import { describe, expect, it } from 'vitest';
import { MAX_ATTACHMENT_BYTES, formatBytes } from './files';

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
});
