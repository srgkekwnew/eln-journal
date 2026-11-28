/**
 * Авторизация через Supabase Auth.
 *
 * Вход — только почта и пароль (`signInWithPassword`). Сессию хранит и
 * обновляет сам supabase-js, поэтому после перезагрузки она восстанавливается
 * автоматически. Своих ключей в localStorage приложение не пишет.
 */

import type { Session as SupabaseSession, User } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

/** Прежние ключи mock-входа: удаляем, чтобы старые данные не путали приложение. */
const LEGACY_SESSION_KEY = 'eln.v1.session';
const LEGACY_USER_KEY = 'eln.v1.user';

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

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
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

/** Переводит ошибку Supabase Auth в понятное пользователю сообщение. */
export function mapAuthError(error: ErrorLike | null | undefined): string {
  if (!error) return 'Не удалось войти. Попробуйте ещё раз.';

  const message = (error.message ?? '').toLowerCase();
  const code = (error.code ?? '').toLowerCase();

  if (message.includes('invalid login credentials') || code === 'invalid_credentials') {
    return 'Неверный email или пароль';
  }
  if (message.includes('email not confirmed') || code === 'email_not_confirmed') {
    return 'Почта не подтверждена. Подтвердите адрес и попробуйте снова';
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

  return 'Не удалось войти. Попробуйте ещё раз.';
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

/** Выход. Возвращает текст ошибки или null. */
export async function signOut(): Promise<string | null> {
  try {
    const { error } = await getSupabase().auth.signOut();
    return error ? mapAuthError(error) : null;
  } catch (error) {
    return mapAuthError(error as ErrorLike);
  }
}

/** Текущая сессия из локального хранилища SDK (без сети). */
export async function getCurrentSession(): Promise<AuthResult> {
  try {
    const { data, error } = await getSupabase().auth.getSession();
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
