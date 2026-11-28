export type Theme = 'light' | 'dark';

export const THEME_KEY = 'eln.v1.theme';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export function readStoredTheme(storage?: ReadableStorage): Theme | null {
  if (!storage) return null;
  try {
    const value = storage.getItem(THEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function storeTheme(storage: WritableStorage, theme: Theme): void {
  try {
    storage.setItem(THEME_KEY, theme);
  } catch {
    /* приватный режим — тема просто не сохранится */
  }
}

export function resolveInitialTheme(
  storage: ReadableStorage | undefined,
  prefersDark: boolean,
): Theme {
  return readStoredTheme(storage) ?? (prefersDark ? 'dark' : 'light');
}

export function toggleTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

export function applyTheme(theme: Theme, root?: HTMLElement): void {
  const element = root ?? (typeof document === 'undefined' ? null : document.documentElement);
  if (!element) return;

  element.classList.toggle('dark', theme === 'dark');
  element.style.colorScheme = theme;
}
