import { beforeEach, describe, it, expect, vi } from 'vitest';
const auth = vi.hoisted(() => ({ getSession: vi.fn(), signUp: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn() }));
vi.mock('../src/supabase.js', () => ({ requireSupabase: () => ({ auth }) }));
import { getSession, authenticate, onAuthChange, signOut, authMessage } from '../src/account.js';
beforeEach(() => { for (const fn of Object.values(auth)) fn.mockReset(); });
describe('Supabase Auth adapter', () => {
  it('восстанавливает сессию SDK, не доверяет старому mock-флагу', async () => {
    localStorage.setItem('bookmood:mock-session', 'active');
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await getSession()).toBeNull();
  });
  it('передаёт email и пароль только Supabase Auth', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: { user: { id: 'a' } } }, error: null });
    await authenticate({ email: 'a@example.com', password: 'secret-password', registering: false });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret-password' });
    expect(localStorage.length).toBe(0);
  });
  it('направляет подтверждение регистрации на адрес текущего приложения', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await authenticate({ email: 'a@example.com', password: 'secret-password', registering: true });
    expect(auth.signUp.mock.calls[0][0].options.emailRedirectTo).toBe('http://localhost:5173/');
  });
  it('пробрасывает ошибки провайдера', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: null, error: new Error('Rejected') });
    await expect(authenticate({})).rejects.toThrow('Rejected');
  });
  it('отписывается от событий Auth', () => {
    const unsubscribe = vi.fn();
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });
    const callback = vi.fn();
    const stop = onAuthChange(callback);
    auth.onAuthStateChange.mock.calls[0][0]('SIGNED_OUT', null);
    expect(callback).toHaveBeenCalledWith(null);
    stop(); expect(unsubscribe).toHaveBeenCalled();
  });
  it('выходит из сессии текущего устройства и сообщает об ошибке', async () => {
    auth.signOut.mockResolvedValue({ error: new Error('Offline') });
    await expect(signOut()).rejects.toThrow('Offline');
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
  it('не выводит в интерфейс сырые технические ошибки и токены', () => {
    expect(authMessage(new Error('secret_token'))).not.toContain('secret_token');
    expect(authMessage({ code: 'invalid_credentials' })).toBe('Неверный email или пароль.');
  });
});
