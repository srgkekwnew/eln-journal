import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import {
  mapAuthError,
  normalizeEmail,
  signIn,
  signOut,
  toSession,
  validateEmail,
  validatePassword,
} from './auth';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  }),
}));

function user(overrides: Partial<User> = {}): User {
  return {
    id: '3f1a2b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b',
    email: 'anna@example.test',
    user_metadata: {},
    app_metadata: {},
    aud: 'authenticated',
    created_at: '2026-11-01T10:00:00.000Z',
    ...overrides,
  } as User;
}

beforeEach(() => {
  mocks.signInWithPassword.mockReset();
  mocks.signOut.mockReset();
});

describe('валидация полей входа', () => {
  it('нормализует email', () => {
    expect(normalizeEmail('  anna@example.test ')).toBe('anna@example.test');
  });

  it('проверяет заполненность и базовый формат email', () => {
    expect(validateEmail('   ')).toBe('Введите email');
    expect(validateEmail('не-почта')).toContain('Проверьте email');
    expect(validateEmail('anna@example.test')).toBeNull();
  });

  it('пароль не должен быть пустым', () => {
    expect(validatePassword('')).toBe('Введите пароль');
    expect(validatePassword('Test1234!')).toBeNull();
  });
});

describe('ошибки Supabase Auth', () => {
  it('объясняет неверные данные', () => {
    expect(mapAuthError({ message: 'Invalid login credentials' })).toBe(
      'Неверный email или пароль',
    );
  });

  it('объясняет неподтверждённую почту', () => {
    expect(mapAuthError({ message: 'Email not confirmed' })).toContain('Почта не подтверждена');
  });

  it('объясняет ограничение попыток', () => {
    expect(mapAuthError({ message: 'Too many requests', status: 429 })).toContain(
      'Слишком много попыток',
    );
  });

  it('объясняет отсутствие сети', () => {
    expect(mapAuthError({ message: 'Failed to fetch' })).toContain('Нет связи с сервером');
  });

  it('не показывает технический текст для неизвестной ошибки', () => {
    expect(mapAuthError({ message: 'some internal postgres detail' })).toBe(
      'Не удалось войти. Попробуйте ещё раз.',
    );
  });

  it('обрабатывает пустую ошибку', () => {
    expect(mapAuthError(null)).toContain('Не удалось войти');
  });
});

describe('сессия приложения', () => {
  it('преобразует пользователя Supabase в сессию', () => {
    expect(toSession(user({ user_metadata: { full_name: '  Анна  ' } }))).toEqual({
      userId: '3f1a2b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b',
      email: 'anna@example.test',
      name: 'Анна',
    });
  });

  it('берёт email как имя, если профиль пуст', () => {
    expect(toSession(user())?.name).toBe('anna@example.test');
  });

  it('не создаёт сессию без пользователя или email', () => {
    expect(toSession(null)).toBeNull();
    expect(toSession(user({ email: undefined }))).toBeNull();
  });
});

describe('signIn / signOut', () => {
  it('возвращает сессию при успешном входе', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: { user: user({ user_metadata: { name: 'Анна' } }) }, user: user() },
      error: null,
    });

    const result = await signIn(' anna@example.test ', 'Test1234!');

    expect(result.error).toBeNull();
    expect(result.session?.email).toBe('anna@example.test');
    expect(result.session?.name).toBe('Анна');
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: 'anna@example.test',
      password: 'Test1234!',
    });
  });

  it('возвращает понятную ошибку при неверном пароле', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'Invalid login credentials' },
    });

    const result = await signIn('anna@example.test', 'wrong');

    expect(result.session).toBeNull();
    expect(result.error).toBe('Неверный email или пароль');
  });

  it('не падает, если Supabase вернул пустую сессию', async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: { session: null }, error: null });

    const result = await signIn('anna@example.test', 'Test1234!');

    expect(result.session).toBeNull();
    expect(result.error).toContain('Не удалось войти');
  });

  it('сообщает об ошибке выхода', async () => {
    mocks.signOut.mockResolvedValue({ error: { message: 'Failed to fetch' } });
    expect(await signOut()).toContain('Нет связи с сервером');
  });

  it('успешный выход возвращает null', async () => {
    mocks.signOut.mockResolvedValue({ error: null });
    expect(await signOut()).toBeNull();
  });
});
