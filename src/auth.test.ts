import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import {
  buildRedirectUrl,
  getCurrentSession,
  mapAuthError,
  normalizeEmail,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  toSession,
  validateEmail,
  validateNewPassword,
  validatePassword,
} from './auth';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  initialize: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
      signInWithOAuth: mocks.signInWithOAuth,
      signOut: mocks.signOut,
      initialize: mocks.initialize,
      getSession: mocks.getSession,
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
  mocks.signUp.mockReset();
  mocks.signInWithOAuth.mockReset();
  mocks.signOut.mockReset();
  mocks.initialize.mockReset();
  mocks.getSession.mockReset();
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

  it('пароль для входа не должен быть пустым', () => {
    expect(validatePassword('')).toBe('Введите пароль');
    expect(validatePassword('Test1234!')).toBeNull();
  });

  it('пароль для регистрации — минимум 8 символов', () => {
    expect(validateNewPassword('')).toBe('Введите пароль');
    expect(validateNewPassword('1234567')).toContain('8 символов');
    expect(validateNewPassword('12345678')).toBeNull();
  });
});

describe('адрес возврата', () => {
  it('собирает прод-адрес GitHub Pages', () => {
    expect(buildRedirectUrl('https://srgkekwnew.github.io', '/eln-journal/')).toBe(
      'https://srgkekwnew.github.io/eln-journal/',
    );
  });

  it('собирает локальный адрес и добавляет завершающий слэш', () => {
    expect(buildRedirectUrl('http://localhost:5173/', '/eln-journal')).toBe(
      'http://localhost:5173/eln-journal/',
    );
  });

  it('работает с корневым base', () => {
    expect(buildRedirectUrl('http://localhost:4173', '/')).toBe('http://localhost:4173/');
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

  it('объясняет существующий аккаунт', () => {
    expect(mapAuthError({ message: 'User already registered' })).toContain('уже существует');
  });

  it('объясняет короткий пароль', () => {
    expect(mapAuthError({ message: 'Password should be at least 6 characters' })).toContain(
      '8 символов',
    );
  });

  it('объясняет выключенную регистрацию', () => {
    expect(mapAuthError({ message: 'Signup is disabled' })).toContain('Регистрация отключена');
  });

  it('объясняет выключенный Google-провайдер', () => {
    expect(mapAuthError({ message: 'Provider is not enabled' })).toContain('Google не включён');
  });

  it('объясняет ошибку redirect URI', () => {
    expect(mapAuthError({ message: 'redirect_uri_mismatch' })).toContain('Authorized redirect URI');
  });

  it('объясняет отмену входа через Google', () => {
    expect(mapAuthError({ message: 'access_denied' })).toContain('отменён');
  });

  it('объясняет истёкшую ссылку из письма', () => {
    expect(mapAuthError({ message: 'Email link is invalid or has expired' })).toContain('устарела');
  });

  it('распознаёт код ошибки возврата в details', () => {
    expect(
      mapAuthError({
        message: 'Error in URL with unspecified error_description',
        details: { code: 'otp_expired', error: 'access_denied' },
      }),
    ).toContain('устарела');
  });

  it('отличает лимит писем от лимита попыток входа', () => {
    expect(mapAuthError({ message: 'Email rate limit exceeded' })).toContain('Слишком много писем');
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

  it('использует переданный запасной текст', () => {
    expect(mapAuthError({ message: 'unknown' }, 'Не удалось зарегистрироваться.')).toBe(
      'Не удалось зарегистрироваться.',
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

describe('signUp', () => {
  it('передаёт emailRedirectTo и просит проверить почту', async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null, user: user() }, error: null });

    const result = await signUp(
      ' anna@example.test ',
      'Test1234!',
      'https://srgkekwnew.github.io/eln-journal/',
    );

    expect(result.error).toBeNull();
    expect(result.session).toBeNull();
    expect(result.needsConfirmation).toBe(true);
    expect(mocks.signUp).toHaveBeenCalledWith({
      email: 'anna@example.test',
      password: 'Test1234!',
      options: { emailRedirectTo: 'https://srgkekwnew.github.io/eln-journal/' },
    });
  });

  it('сразу возвращает сессию, если Confirm email выключен', async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: { user: user() }, user: user() },
      error: null,
    });

    const result = await signUp('anna@example.test', 'Test1234!', 'http://localhost:5173/eln-journal/');

    expect(result.needsConfirmation).toBe(false);
    expect(result.session?.email).toBe('anna@example.test');
  });

  it('объясняет, что аккаунт уже существует', async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'User already registered' },
    });

    const result = await signUp('anna@example.test', 'Test1234!', 'http://localhost:5173/eln-journal/');

    expect(result.session).toBeNull();
    expect(result.needsConfirmation).toBe(false);
    expect(result.error).toContain('уже существует');
  });
});

describe('Google OAuth', () => {
  it('передаёт провайдера и адрес возврата', async () => {
    mocks.signInWithOAuth.mockResolvedValue({
      data: { provider: 'google', url: 'https://example.test' },
      error: null,
    });

    const error = await signInWithGoogle('https://srgkekwnew.github.io/eln-journal/');

    expect(error).toBeNull();
    expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://srgkekwnew.github.io/eln-journal/',
        queryParams: { prompt: 'select_account' },
      },
    });
  });

  it('возвращает понятную ошибку, если провайдер выключен', async () => {
    mocks.signInWithOAuth.mockResolvedValue({
      data: { provider: 'google', url: null },
      error: { message: 'Provider is not enabled' },
    });

    const error = await signInWithGoogle('https://srgkekwnew.github.io/eln-journal/');

    expect(error).toContain('Google не включён');
  });
});

describe('getCurrentSession', () => {
  it('дожидается initialize и возвращает сессию из URL', async () => {
    mocks.initialize.mockResolvedValue({ error: null });
    mocks.getSession.mockResolvedValue({
      data: { session: { user: user({ user_metadata: { full_name: 'Анна' } }) } },
      error: null,
    });

    const result = await getCurrentSession();

    expect(mocks.initialize).toHaveBeenCalledTimes(1);
    expect(result.session?.name).toBe('Анна');
    expect(result.error).toBeNull();
  });

  it('показывает ошибку истёкшей ссылки из письма', async () => {
    mocks.initialize.mockResolvedValue({
      error: { message: 'Email link is invalid or has expired', code: 'otp_expired' },
    });

    const result = await getCurrentSession();

    expect(result.session).toBeNull();
    expect(result.error).toContain('устарела');
  });

  it('возвращает null, если сессии нет', async () => {
    mocks.initialize.mockResolvedValue({ error: null });
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });

    const result = await getCurrentSession();

    expect(result.session).toBeNull();
    expect(result.error).toBeNull();
  });
});
