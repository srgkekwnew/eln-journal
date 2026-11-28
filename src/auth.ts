/**
 * Демонстрационный (mock) вход.
 *
 * Три сценария по лекции: почта и пароль, код из письма, внешний аккаунт (Google).
 * Настоящих проверок нет: личность не подтверждается, письма не отправляются,
 * OAuth не вызывается. Сессия — объект в localStorage, права не разграничиваются.
 */

export type AuthMethod = 'password' | 'email_code' | 'google';

/** Ключ сессии (PRD, раздел 6). */
export const SESSION_KEY = 'eln.v1.session';

/** Прежний ключ: хранил только имя пользователя. Читается для совместимости. */
export const LEGACY_USER_KEY = 'eln.v1.user';

/** Сколько цифр в коде из письма. */
export const CODE_LENGTH = 4;

/** Демо-аккаунт для входа через «Google». */
export const GOOGLE_DEMO_EMAIL = 'user@gmail.com';

export interface Session {
  /** Отображаемое имя в шапке (совпадает с email). */
  user: string;
  email: string;
  method: AuthMethod;
  isAuth: true;
  /** ISO-время входа. */
  loggedInAt: string;
}

const AUTH_METHODS: readonly AuthMethod[] = ['password', 'email_code', 'google'];

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;
type RemovableStorage = Pick<Storage, 'removeItem'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeEmail(value: string): string {
  return value.trim();
}

/** Проверяем только заполненность — по условию задачи mock не валидирует формат. */
export function validateEmail(value: string): string | null {
  if (normalizeEmail(value).length === 0) return 'Введите email';
  return null;
}

export function validatePassword(value: string): string | null {
  if (value.length === 0) return 'Введите пароль';
  return null;
}

/** Код принимается любой, но должен быть ровно 4 цифры. */
export function validateCode(value: string): string | null {
  if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(value.trim())) {
    return `Код должен состоять из ${CODE_LENGTH} цифр`;
  }
  return null;
}

export function createSession(input: {
  email: string;
  method: AuthMethod;
  user?: string;
  now?: Date;
}): Session {
  const email = normalizeEmail(input.email);
  return {
    user: input.user?.trim() || email,
    email,
    method: input.method,
    isAuth: true,
    loggedInAt: (input.now ?? new Date()).toISOString(),
  };
}

export function isAuthMethod(value: unknown): value is AuthMethod {
  return typeof value === 'string' && (AUTH_METHODS as readonly string[]).includes(value);
}

export function isSession(value: unknown): value is Session {
  if (!isRecord(value)) return false;
  return (
    value.isAuth === true &&
    typeof value.user === 'string' &&
    value.user.trim().length > 0 &&
    typeof value.email === 'string' &&
    isAuthMethod(value.method) &&
    typeof value.loggedInAt === 'string'
  );
}

export function readSession(storage?: ReadableStorage): Session | null {
  if (!storage) return null;

  try {
    const raw = storage.getItem(SESSION_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isSession(parsed)) {
        return { ...parsed, user: parsed.user.trim() };
      }
    }
  } catch {
    /* повреждённая сессия — ведём себя как гость, но проверяем старый ключ */
  }

  try {
    const legacy = storage.getItem(LEGACY_USER_KEY);
    const name = legacy?.trim() ?? '';
    if (name.length === 0) return null;

    return {
      user: name,
      email: name.includes('@') ? name : '',
      method: 'password',
      isAuth: true,
      loggedInAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function storeSession(storage: WritableStorage, session: Session): void {
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(storage: RemovableStorage): void {
  storage.removeItem(SESSION_KEY);
  storage.removeItem(LEGACY_USER_KEY);
}
