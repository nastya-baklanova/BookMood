import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// A missing configuration must never silently fall back to the shared demo profile.
export const supabase = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true,
    detectSessionInUrl: true, storageKey: 'bookmood:supabase-auth' },
}) : null;

export function requireSupabase() {
  if (!supabase) throw new Error('Подключение Supabase не настроено.');
  return supabase;
}
