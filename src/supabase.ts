import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Клиент Supabase.
 *
 * Адрес и публичный ключ берутся из `.env.local` (см. SUPABASE_SETUP.md).
 * Ключ `publishable`/`anon` попадает в бандл — это нормально: доступ к данным
 * ограничивают политики RLS, а не секретность ключа. Секретный ключ
 * (`sb_secret_...` / `service_role`) в браузер класть нельзя.
 *
 * Клиент создаётся лениво: при отсутствии переменных приложение показывает
 * понятное сообщение, а не падает белым экраном ещё до первого рендера.
 */

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const SUPABASE_CONFIG_ERROR =
  'Не настроено подключение к Supabase. Заполните VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в .env.local и перезапустите dev-сервер.';

export function isSupabaseConfigured(): boolean {
  return url.length > 0 && anonKey.length > 0;
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(SUPABASE_CONFIG_ERROR);
  }

  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        // Сессия хранится SDK и восстанавливается после перезагрузки страницы.
        persistSession: true,
        autoRefreshToken: true,
        // Вход только по паролю: разбор токена из URL не нужен.
        detectSessionInUrl: false,
      },
    });
  }

  return client;
}
