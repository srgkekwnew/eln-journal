/**
 * Авторизация через Supabase Auth.
 *
 * Поддерживаются:
 * - вход по email и паролю (`signInWithPassword`);
 * - регистрация с подтверждением почты (`signUp`);
 * - вход через Google (`signInWithOAuth`).
 *
 * Сессию хранит и обновляет сам supabase-js. После возврата с почты или из
 * Google SDK разбирает токены из URL (`detectSessionInUrl` в `supabase.ts`),
 * поэтому `App` получает событие `SIGNED_IN` и показывает журнал.
 * Своих ключей в localStorage приложение не пишет.
 */

import type { Session as SupabaseSession, User } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

/** Прежние ключи mock-входа: удаляем, чтобы старые данные не путали приложение. */
const LEGACY_SESSION_KEY = 'eln.v1.session';
const LEGACY_USER_KEY = 'eln.v1.user';

/** Минимальная длина пароля при регистрации. */
export const MIN_PASSWORD_LENGTH = 8;

/** Параметры URL, которые Supabase оставляет после неудачного возврата. */
const AUTH_CALLBACK_QUERY_KEYS = [
  'error',
  'error_description',
  'error_code',
  'code',
  'state',
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'type',
];

export interface Session {
  /** UUID пользователя в Supabase Auth. */
  userId: string;
  email: string;
  /** Отображаемое имя в шапке (имя из профиля или email). */
  name: string;
}

export interface AuthResult {
  session: Session | null;
  error: string | null;
}

export interface SignUpResult extends AuthResult {
  /**
   * true — письмо отправлено, сессии пока нет.
   * false — Supabase сразу вернул сессию (Confirm email выключен).
   */
  needsConfirmation: boolean;
}

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  details?: { code?: string; error?: string } | null;
}

export function normalizeEmail(value: string): string {
  return value.trim();
}

export function validateEmail(value: string): string | null {
  const email = normalizeEmail(value);
  if (email.length === 0) return 'Введите email';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Проверьте email: например, anna@example.test';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (value.length === 0) return 'Введите пароль';
  return null;
}

/** Проверка пароля для регистрации: минимум 8 символов. */
export function validateNewPassword(value: string): string | null {
  if (value.length === 0) return 'Введите пароль';
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Пароль должен быть не короче ${MIN_PASSWORD_LENGTH} символов`;
  }
  return null;
}

/**
 * Собирает адрес возврата из origin и base-пути Vite.
 *
 * Пример: `https://srgkekwnew.github.io` + `/eln-journal/` →
 * `https://srgkekwnew.github.io/eln-journal/`.
 */
export function buildRedirectUrl(origin: string, base: string): string {
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  let path = (base || '/').trim();
  if (!path.startsWith('/')) path = `/${path}`;
  if (!path.endsWith('/')) path = `${path}/`;
  return `${cleanOrigin}${path}`;
}

/**
 * Адрес, на который Supabase вернёт пользователя после письма или Google.
 *
 * BASE_URL задан в `vite.config.ts` (`/eln-journal/`), поэтому адрес одинаково
 * правильный и на GitHub Pages, и локально. `window.location.pathname` здесь
 * ненадёжен: он может быть `/eln-journal/index.html`.
 */
export function getAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  return buildRedirectUrl(window.location.origin, import.meta.env.BASE_URL || '/');
}

/** Переводит ошибку Supabase Auth в понятное пользователю сообщение. */
export function mapAuthError(
  error: ErrorLike | null | undefined,
  fallback = 'Не удалось войти. Попробуйте ещё раз.',
): string {
  if (!error) return fallback;

  const message = (error.message ?? '').toLowerCase();
  const code = (error.code ?? '').toLowerCase();
  const detailsCode = (error.details?.code ?? '').toLowerCase();
  const detailsError = (error.details?.error ?? '').toLowerCase();

  if (message.includes('invalid login credentials') || code === 'invalid_credentials') {
    return 'Неверный email или пароль';
  }
  if (
    message.includes('email not confirmed') ||
    code === 'email_not_confirmed' ||
    detailsCode === 'email_not_confirmed'
  ) {
    return 'Почта не подтверждена. Подтвердите адрес и попробуйте снова';
  }
  if (
    message.includes('user already registered') ||
    code === 'user_already_exists' ||
    detailsCode === 'user_already_exists'
  ) {
    return 'Аккаунт с таким email уже существует. Войдите с паролем';
  }
  if (message.includes('password should be at least') || code === 'weak_password') {
    return `Пароль слишком короткий. Минимум ${MIN_PASSWORD_LENGTH} символов`;
  }
  if (
    message.includes('signup is disabled') ||
    code === 'signup_disabled' ||
    detailsCode === 'signup_disabled'
  ) {
    return 'Регистрация отключена в Supabase. Включите Email provider в Authentication → Providers';
  }
  if (
    message.includes('provider is not enabled') ||
    code === 'provider_disabled' ||
    detailsCode === 'provider_disabled'
  ) {
    return 'Вход через Google не включён в Supabase. Включите провайдер Google в Authentication → Providers';
  }
  if (
    message.includes('redirect_uri_mismatch') ||
    message.includes('invalid_client') ||
    message.includes('invalid_grant') ||
    message.includes('unable to exchange external code') ||
    message.includes('oauth callback') ||
    detailsCode === 'redirect_uri_mismatch'
  ) {
    return 'Google не принял вход. Проверьте Client ID, Client Secret и Authorized redirect URI в Google Cloud';
  }
  if (
    message.includes('email link is invalid') ||
    message.includes('link is invalid or has expired') ||
    code === 'otp_expired' ||
    detailsCode === 'otp_expired'
  ) {
    return 'Ссылка из письма устарела или уже использована. Зарегистрируйтесь снова, чтобы получить новое письмо';
  }
  if (
    message.includes('access_denied') ||
    code === 'access_denied' ||
    detailsCode === 'access_denied' ||
    detailsError === 'access_denied'
  ) {
    return 'Вход через Google отменён';
  }
  if (
    message.includes('email rate limit') ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_email_send_rate_limit_exceeded'
  ) {
    return 'Слишком много писем. Подождите час и попробуйте снова';
  }
  if (
    message.includes('too many requests') ||
    message.includes('rate limit') ||
    message.includes('for security purposes') ||
    error.status === 429
  ) {
    return 'Слишком много попыток входа. Подождите минуту и повторите';
  }
  if (
    message.includes('failed to fetch') ||
    message.includes('fetch failed') ||
    message.includes('network') ||
    message.includes('timed out')
  ) {
    return 'Нет связи с сервером. Проверьте интернет и повторите';
  }
  if (message.includes('invalid api key') || message.includes('no api key')) {
    return 'Неверный ключ Supabase. Проверьте .env.local и перезапустите dev-сервер';
  }
  if (message.includes('bad oauth state') || message.includes('oauth state')) {
    return 'Сессия входа через Google истекла. Попробуйте ещё раз';
  }
  if (message.includes('email address') && message.includes('invalid')) {
    return 'Проверьте email: например, anna@example.test';
  }

  return fallback;
}

/** Преобразует пользователя Supabase в сессию приложения. */
export function toSession(user: User | null | undefined): Session | null {
  if (!user || !user.id || !user.email) return null;

  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const candidate = metadata?.full_name ?? metadata?.name ?? metadata?.display_name;
  const name = typeof candidate === 'string' && candidate.trim().length > 0 ? candidate.trim() : user.email;

  return {
    userId: user.id,
    email: user.email,
    name,
  };
}

function sessionFromSupabase(session: SupabaseSession | null): Session | null {
  return toSession(session?.user);
}

/** Вход по email и паролю. */
export async function signIn(email: string, password: string): Promise<AuthResult> {
  try {
    const { data, error } = await getSupabase().auth.signInWithPassword({
      email: normalizeEmail(email),
      password,
    });

    if (error) return { session: null, error: mapAuthError(error) };

    const session = sessionFromSupabase(data.session);
    if (!session) {
      return { session: null, error: 'Не удалось войти. Попробуйте ещё раз.' };
    }

    return { session, error: null };
  } catch (error) {
    return { session: null, error: mapAuthError(error as ErrorLike) };
  }
}

/**
 * Регистрация по email и паролю.
 *
 * `emailRedirectTo` нужен, чтобы письмо вело на текущий сайт, а не на адрес
 * из Supabase Site URL. Если в проекте выключен Confirm email, Supabase сразу
 * вернёт сессию — тогда `needsConfirmation` будет false.
 */
export async function signUp(
  email: string,
  password: string,
  redirectTo: string = getAuthRedirectUrl(),
): Promise<SignUpResult> {
  const fallback = 'Не удалось зарегистрироваться. Попробуйте ещё раз.';

  try {
    const { data, error } = await getSupabase().auth.signUp({
      email: normalizeEmail(email),
      password,
      ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {}),
    });

    if (error) return { session: null, needsConfirmation: false, error: mapAuthError(error, fallback) };

    const session = sessionFromSupabase(data.session);
    return { session, needsConfirmation: !session, error: null };
  } catch (error) {
    return { session: null, needsConfirmation: false, error: mapAuthError(error as ErrorLike, fallback) };
  }
}

/**
 * Вход через Google.
 *
 * При успехе браузер уходит на страницу Google, поэтому функция возвращает
 * null. Ошибку (провайдер выключен, неверный Client ID и т. п.) показывает
 * вызывающий экран.
 */
export async function signInWithGoogle(redirectTo: string = getAuthRedirectUrl()): Promise<string | null> {
  const fallback = 'Не удалось войти через Google. Попробуйте ещё раз.';

  try {
    const { error } = await getSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: {
        ...(redirectTo ? { redirectTo } : {}),
        queryParams: { prompt: 'select_account' },
      },
    });

    return error ? mapAuthError(error, fallback) : null;
  } catch (error) {
    return mapAuthError(error as ErrorLike, fallback);
  }
}

/** Выход. Возвращает текст ошибки или null. */
export async function signOut(): Promise<string | null> {
  try {
    const { error } = await getSupabase().auth.signOut();
    return error ? mapAuthError(error) : null;
  } catch (error) {
    return mapAuthError(error as ErrorLike);
  }
}

/**
 * Убирает из адресной строки параметры неудачного возврата с почты/Google,
 * чтобы сообщение не появлялось снова после перезагрузки.
 */
function clearAuthCallbackParams(): void {
  if (typeof window === 'undefined') return;

  try {
    const url = new URL(window.location.href);
    let changed = false;

    if (url.hash) {
      url.hash = '';
      changed = true;
    }

    for (const key of AUTH_CALLBACK_QUERY_KEYS) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }

    if (changed) {
      window.history.replaceState(window.history.state, '', url.toString());
    }
  } catch {
    /* история может быть недоступна — это не мешает показать ошибку */
  }
}

/**
 * Текущая сессия из локального хранилища SDK (без лишней сети).
 *
 * Сначала дожидаемся инициализации: именно она разбирает токены из URL после
 * письма/Google. Если возврат был с ошибкой (истёкшая ссылка, отказ Google),
 * показываем её на экране входа, а не молча оставляем пустую сессию.
 */
export async function getCurrentSession(): Promise<AuthResult> {
  try {
    const auth = getSupabase().auth;

    const { error: initError } = await auth.initialize();
    if (initError) {
      clearAuthCallbackParams();
      return { session: null, error: mapAuthError(initError) };
    }

    const { data, error } = await auth.getSession();
    if (error) return { session: null, error: mapAuthError(error) };
    return { session: sessionFromSupabase(data.session), error: null };
  } catch (error) {
    return { session: null, error: mapAuthError(error as ErrorLike) };
  }
}

/**
 * Подписка на вход/выход/обновление токена.
 * Возвращает функцию отписки.
 */
export function onAuthChange(callback: (session: Session | null) => void): () => void {
  const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
    callback(sessionFromSupabase(session));
  });

  return () => data.subscription.unsubscribe();
}

/** Удаляет ключи прежнего mock-входа и старый ключ с именем. */
export function clearLegacyAuthKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_SESSION_KEY);
    window.localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    /* localStorage может быть недоступен — это не мешает работе */
  }
}
