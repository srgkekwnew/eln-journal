import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readStoredTheme,
  resolveInitialTheme,
  startThemeTransition,
  storeTheme,
  THEME_TRANSITION_MS,
  toggleTheme,
} from './theme';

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
  afterEach(() => {
    vi.useRealTimers();
  });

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

  it('включает и вовремя снимает класс плавного перехода', () => {
    vi.useFakeTimers();
    const classes = new Set<string>();
    const root = {
      classList: {
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
      },
    } as unknown as HTMLElement;

    const stop = startThemeTransition(root);
    expect(classes.has('theme-transition')).toBe(true);

    vi.advanceTimersByTime(THEME_TRANSITION_MS);
    expect(classes.has('theme-transition')).toBe(false);
    stop();
  });

  it('досрочная отмена снимает класс и не оставляет таймер', () => {
    vi.useFakeTimers();
    const classes = new Set<string>();
    const root = {
      classList: {
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
      },
    } as unknown as HTMLElement;

    const stop = startThemeTransition(root);
    stop();
    expect(classes.has('theme-transition')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
