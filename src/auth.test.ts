import { describe, expect, it } from 'vitest';
import {
  CODE_LENGTH,
  GOOGLE_DEMO_EMAIL,
  LEGACY_USER_KEY,
  SESSION_KEY,
  clearSession,
  createSession,
  isSession,
  normalizeEmail,
  readSession,
  storeSession,
  validateCode,
  validateEmail,
  validatePassword,
} from './auth';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    raw: () => map,
  };
}

describe('валидация mock-входа', () => {
  it('email проверяется только на заполненность', () => {
    expect(validateEmail('   ')).toBe('Введите email');
    expect(validateEmail('не-почта')).toBeNull();
    expect(validateEmail('anna@example.test')).toBeNull();
  });

  it('пароль не должен быть пустым', () => {
    expect(validatePassword('')).toBe('Введите пароль');
    expect(validatePassword('что угодно')).toBeNull();
  });

  it('код принимается только из нужного числа цифр', () => {
    expect(validateCode('1234')).toBeNull();
    expect(validateCode(`12${'3'.repeat(CODE_LENGTH)}`)).toContain(String(CODE_LENGTH));
    expect(validateCode('123')).toContain(String(CODE_LENGTH));
    expect(validateCode('12a4')).toContain(String(CODE_LENGTH));
  });

  it('нормализует email', () => {
    expect(normalizeEmail('  anna@example.test ')).toBe('anna@example.test');
  });
});

describe('сессия входа', () => {
  it('сохраняет и читает объект сессии', () => {
    const storage = memoryStorage();
    expect(readSession(storage)).toBeNull();

    const session = createSession({
      email: ' anna@example.test ',
      method: 'password',
      now: new Date('2026-11-15T10:00:00.000Z'),
    });
    storeSession(storage, session);

    expect(readSession(storage)).toEqual({
      user: 'anna@example.test',
      email: 'anna@example.test',
      method: 'password',
      isAuth: true,
      loggedInAt: '2026-11-15T10:00:00.000Z',
    });
  });

  it('три сценария дают разные method и правильного пользователя', () => {
    const password = createSession({ email: 'anna@example.test', method: 'password' });
    const code = createSession({ email: 'anna@example.test', method: 'email_code' });
    const google = createSession({ email: GOOGLE_DEMO_EMAIL, method: 'google' });

    expect(password.method).toBe('password');
    expect(code.method).toBe('email_code');
    expect(google.method).toBe('google');
    expect(google.user).toBe('user@gmail.com');
  });

  it('очищает сессию и старый ключ имени', () => {
    const storage = memoryStorage();
    storeSession(storage, createSession({ email: 'anna@example.test', method: 'password' }));
    storage.setItem(LEGACY_USER_KEY, 'Мария');

    clearSession(storage);

    expect(readSession(storage)).toBeNull();
    expect(storage.raw().has(SESSION_KEY)).toBe(false);
    expect(storage.raw().has(LEGACY_USER_KEY)).toBe(false);
  });

  it('игнорирует повреждённый JSON вместо падения', () => {
    const storage = memoryStorage({ [SESSION_KEY]: '{не json' });
    expect(readSession(storage)).toBeNull();
  });

  it('не считает сессией объект без isAuth', () => {
    expect(isSession({ user: 'anna', email: 'anna', method: 'password', loggedInAt: 'x' })).toBe(
      false,
    );
    expect(isSession(null)).toBe(false);
    expect(isSession('anna')).toBe(false);
  });

  it('подхватывает старый ключ eln.v1.user', () => {
    const storage = memoryStorage({ [LEGACY_USER_KEY]: '  Мария  ' });
    const session = readSession(storage);

    expect(session?.user).toBe('Мария');
    expect(session?.isAuth).toBe(true);
    expect(session?.method).toBe('password');
  });
});
