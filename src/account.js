import { requireSupabase } from './supabase.js';

export async function getSession() {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthChange(callback) {
  const { data } = requireSupabase().auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

export async function authenticate({ email, password, registering }) {
  const auth = requireSupabase().auth;
  const result = registering
    ? await auth.signUp({ email, password, options: {
      emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
    } })
    : await auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
  return result.data;
}

export async function signOut() {
  const { error } = await requireSupabase().auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export function authMessage(error) {
  if (error?.message === 'Подключение Supabase не настроено.') return error.message;
  if (error?.code === 'invalid_credentials') return 'Неверный email или пароль.';
  if (error?.code === 'email_not_confirmed') return 'Подтвердите email по ссылке из письма.';
  if (error?.code === 'user_already_exists') return 'Не удалось зарегистрироваться. Попробуйте войти.';
  if (error?.status === 429 || error?.code?.includes('rate_limit')) return 'Слишком много попыток. Попробуйте позже.';
  if (error?.code === 'weak_password') return 'Пароль не соответствует требованиям безопасности.';
  return 'Не удалось выполнить вход или регистрацию. Проверьте соединение и попробуйте снова.';
}
