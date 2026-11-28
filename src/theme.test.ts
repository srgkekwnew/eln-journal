import { describe, expect, it } from 'vitest';
import { readStoredTheme, resolveInitialTheme, storeTheme, toggleTheme } from './theme';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('тема', () => {
  it('читает сохранённую тему', () => {
    expect(readStoredTheme(memoryStorage({ 'eln.v1.theme': 'dark' }))).toBe('dark');
    expect(readStoredTheme(memoryStorage({ 'eln.v1.theme': 'light' }))).toBe('light');
  });

  it('игнорирует неизвестное значение', () => {
    expect(readStoredTheme(memoryStorage({ 'eln.v1.theme': 'neon' }))).toBeNull();
    expect(readStoredTheme(undefined)).toBeNull();
  });

  it('сохраняет тему', () => {
    const storage = memoryStorage();
    storeTheme(storage, 'dark');
    expect(storage.getItem('eln.v1.theme')).toBe('dark');
  });

  it('при отсутствии выбора использует системную настройку', () => {
    expect(resolveInitialTheme(memoryStorage(), true)).toBe('dark');
    expect(resolveInitialTheme(memoryStorage(), false)).toBe('light');
  });

  it('приоритет у сохранённого выбора', () => {
    expect(resolveInitialTheme(memoryStorage({ 'eln.v1.theme': 'light' }), true)).toBe('light');
  });

  it('переключает тему', () => {
    expect(toggleTheme('light')).toBe('dark');
    expect(toggleTheme('dark')).toBe('light');
  });
});
