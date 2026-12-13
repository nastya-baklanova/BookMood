import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

const backend = vi.hoisted(() => ({ library: {}, session: null, listener: null }));
const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), remove: vi.fn(), authenticate: vi.fn() }));
vi.mock('../src/reviews.js', () => ({ readReviews: api.read, saveReview: api.save, deleteReview: api.remove }));
vi.mock('../src/account.js', () => ({
  getSession: async () => backend.session,
  onAuthChange: (listener) => { backend.listener = listener; return () => { backend.listener = null; }; },
  authenticate: api.authenticate,
  signOut: async () => { backend.session = null; backend.listener?.(null); },
  authMessage: () => 'Не удалось выполнить вход или регистрацию.',
}));
beforeEach(() => {
  backend.library = {}; backend.session = null; backend.listener = null;
  api.read.mockReset().mockImplementation(async () => structuredClone(backend.library));
  api.save.mockReset().mockImplementation(async (_id, book, review) => {
    backend.library[book] = review; return review;
  });
  api.remove.mockReset().mockImplementation(async (_id, book) => { delete backend.library[book]; });
  api.authenticate.mockReset().mockImplementation(async ({ registering }) => {
    if (registering) return { session: null };
    backend.session = { user: { id: 'user-a', email: 'reader@example.com' } };
    backend.listener?.(backend.session);
    return { session: backend.session };
  });
});

const libraryKey = 'bookmood:library';
const sessionKey = 'bookmood:mock-session';
const pride = 'Гордость и предубеждение';
const alice = 'Алиса в Стране чудес';
const existing = {
  '1342': { rating: 4, tags: ['романтичная'], comment: 'Прежний комментарий' },
  '11': { rating: 5, tags: ['загадочная'], comment: 'Вторая запись' },
};

function seedLibrary(signedIn = true) {
  localStorage.setItem(libraryKey, JSON.stringify(existing));
  backend.library = structuredClone(existing);
  if (signedIn) backend.session = { user: { id: 'user-a', email: 'reader@example.com' } };
}

function storedLibrary() {
  return backend.library;
}

async function signIn(user, email = 'reader@example.com') {
  await user.type(screen.getByLabelText('Email *'), email);
  await user.type(screen.getByLabelText('Пароль *'), 'demo-password');
  await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

async function openLibrary(user) {
  await waitFor(() => expect(screen.queryByText('Проверка входа…')).not.toBeInTheDocument());
  await waitFor(() => expect(screen.queryByText('Загрузка библиотеки…')).not.toBeInTheDocument());
  await user.click(screen.getByRole('tab', { name: 'Моя библиотека' }));
  return screen.getByRole('tabpanel', { name: 'Моя библиотека' });
}

async function closeDialog(user) {
  await user.click(screen.getByRole('button', { name: 'Закрыть' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

async function applyFilter(user, category, option) {
  await user.click(screen.getByRole('button', { name: /^Фильтр/ }));
  const menu = await screen.findByRole('dialog', { name: 'Фильтр' });
  await user.click(within(menu).getByRole('button', { name: category, exact: true }));
  await user.click(within(menu).getByRole('button', { name: option, exact: true }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

describe('Supabase: вход, выход и гостевой режим', () => {
  it('проверяет обязательные поля и email, входит без сохранения пароля, восстанавливает сессию', async () => {
    seedLibrary(false);
    const user = userEvent.setup();
    const view = render(<App />);
    const guestPanel = await openLibrary(user);
    expect(within(guestPanel).queryByRole('button', { name: new RegExp(pride) })).not.toBeInTheDocument();
    await user.click(within(guestPanel).getByRole('button', { name: 'Войти', exact: true }));
    await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
    expect(screen.getByText('Введите email.')).toBeVisible();
    expect(screen.getByText('Введите пароль.')).toBeVisible();
    await user.type(screen.getByLabelText('Email *'), 'invalid');
    await user.type(screen.getByLabelText('Пароль *'), '   ');
    await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
    expect(screen.getByText('Введите email в формате name@example.com.')).toBeVisible();
    expect(localStorage.getItem(sessionKey)).toBeNull();
    await user.clear(screen.getByLabelText('Email *'));
    await user.clear(screen.getByLabelText('Пароль *'));
    await signIn(user);
    expect(await screen.findByText('reader@example.com')).toBeVisible();
    expect(within(screen.getByRole('tabpanel')).getByRole('button', { name: new RegExp(pride) })).toBeVisible();
    expect(localStorage.getItem(libraryKey)).toBe(JSON.stringify(existing));
    expect(localStorage.getItem(sessionKey)).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('demo-password');
    view.unmount();
    render(<App />);
    expect(await screen.findByText('reader@example.com')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Выйти' }));
    expect(await screen.findByText('Гость')).toBeVisible();
    expect(storedLibrary()).toEqual(existing);
    const panel = await openLibrary(user);
    expect(within(panel).queryByRole('list')).not.toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Войти', exact: true }));
    await signIn(user);
    expect(storedLibrary()).toEqual(existing);
    expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem')).toHaveLength(2);
  });

  it('предлагает вход при выборе книги гостем и закрывает форму без изменения данных', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Гость');
    await user.click(screen.getByRole('button', { name: new RegExp(pride) }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Вход', exact: true })).toBeVisible());
    await user.type(screen.getByLabelText('Пароль *'), 'temporary');
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(localStorage.length).toBe(0);
    await user.click(screen.getByRole('button', { name: new RegExp(pride) }));
    expect(screen.getByLabelText('Пароль *')).toHaveValue('');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('сообщает об ошибке входа Supabase', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Гость');
    await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
    await user.type(screen.getByLabelText('Email *'), 'reader@example.com');
    await user.type(screen.getByLabelText('Пароль *'), 'demo');
    api.authenticate.mockRejectedValueOnce(new Error('Network failed'));
    await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось выполнить вход');
    expect(localStorage.getItem(sessionKey)).toBeNull();
  });
});

describe('записи библиотеки', () => {
  it('находит книгу, требует оценку, сохраняет отзыв и восстанавливает его после повторного монтирования', async () => {
    backend.session = { user: { id: 'user-a', email: 'reader@example.com' } };
    const user = userEvent.setup();
    const view = render(<App />);
    await user.type(screen.getByRole('searchbox'), '  ГОРДОСТЬ  ');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: new RegExp(pride) }));
    expect(screen.getByRole('button', { name: 'Сохранить' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: '4 из 5' }));
    await user.click(screen.getByRole('checkbox', { name: 'уютная', exact: true }));
    await user.click(screen.getByRole('checkbox', { name: 'романтичная', exact: true }));
    await user.type(screen.getByLabelText('Впечатления'), '  Очень понравилось  ');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(storedLibrary()).toEqual({
      '1342': { rating: 4, tags: ['уютная', 'романтичная'], comment: 'Очень понравилось' },
    });
    const panel = screen.getByRole('tabpanel', { name: 'Моя библиотека' });
    expect(within(panel).getByRole('img', { name: 'Оценка 4 из 5' })).toBeVisible();
    expect(within(panel).queryByText('Очень понравилось')).not.toBeInTheDocument();
    view.unmount();
    render(<App />);
    const restored = await openLibrary(user);
    await user.click(within(restored).getByRole('button', { name: new RegExp(pride) }));
    await waitFor(() => expect(screen.getByText('Очень понравилось')).toBeVisible());
  });

  it('отменяет редактирование и обновляет запись без дублей, сохраняя остальные книги', async () => {
    seedLibrary();
    const user = userEvent.setup();
    render(<App />);
    const panel = await openLibrary(user);
    await user.click(within(panel).getByRole('button', { name: new RegExp(pride) }));
    await user.click(screen.getByRole('button', { name: 'Редактировать' }));
    await user.click(screen.getByRole('radio', { name: '2 из 5' }));
    await user.clear(screen.getByLabelText('Впечатления'));
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(storedLibrary()).toEqual(existing);
    await waitFor(() => expect(screen.getByText('Прежний комментарий')).toBeVisible());
    await user.click(screen.getByRole('button', { name: 'Редактировать' }));
    expect(screen.getByLabelText('Впечатления')).toHaveValue('Прежний комментарий');
    await user.click(screen.getByRole('radio', { name: '2 из 5' }));
    await user.click(screen.getByRole('checkbox', { name: 'романтичная', exact: true }));
    await user.clear(screen.getByLabelText('Впечатления'));
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Редактировать' })).toBeVisible());
    expect(storedLibrary()).toEqual({ '1342': { rating: 2, tags: [], comment: '' }, '11': existing['11'] });
    await closeDialog(user);
    expect(within(panel).getAllByRole('listitem')).toHaveLength(2);
  });

  it('заменяет фильтры по жанру, настроению и точной оценке, сбрасывает их', async () => {
    seedLibrary();
    const user = userEvent.setup();
    render(<App />);
    const panel = await openLibrary(user);
    await applyFilter(user, 'Жанр', 'Любовный роман');
    expect(within(panel).getByRole('button', { name: new RegExp(pride) })).toBeVisible();
    expect(within(panel).queryByRole('button', { name: new RegExp(alice) })).not.toBeInTheDocument();
    await applyFilter(user, 'Настроение', 'загадочная');
    expect(within(panel).getByRole('button', { name: new RegExp(alice) })).toBeVisible();
    expect(within(panel).queryByRole('button', { name: new RegExp(pride) })).not.toBeInTheDocument();
    await applyFilter(user, 'Оценка', 'Оценка 4 из 5');
    expect(within(panel).getAllByRole('listitem')).toHaveLength(1);
    expect(within(panel).getByRole('button', { name: new RegExp(pride) })).toBeVisible();
    await applyFilter(user, 'Оценка', 'Оценка 1 из 5');
    expect(screen.getByText('По этому фильтру ничего не найдено.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Сбросить' }));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(2);
    expect(storedLibrary()).toEqual(existing);
  });

  it('отменяет удаление и удаляет только подтверждённую запись с сохранением результата', async () => {
    seedLibrary();
    const user = userEvent.setup();
    const view = render(<App />);
    const panel = await openLibrary(user);
    await user.click(within(panel).getByRole('button', { name: new RegExp(pride) }));
    await user.click(screen.getByRole('button', { name: 'Удалить из библиотеки' }));
    await waitFor(() => expect(screen.getByRole('group', { name: /Удалить «Гордость/ })).toBeVisible());
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(storedLibrary()).toEqual(existing);
    await user.click(screen.getByRole('button', { name: 'Удалить из библиотеки' }));
    await user.click(screen.getByRole('button', { name: 'Удалить', exact: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(storedLibrary()).toEqual({ '11': existing['11'] });
    expect(within(panel).queryByRole('button', { name: new RegExp(pride) })).not.toBeInTheDocument();
    view.unmount();
    render(<App />);
    const restored = await openLibrary(user);
    expect(within(restored).getAllByRole('listitem')).toHaveLength(1);
    expect(within(restored).getByRole('button', { name: new RegExp(alice) })).toBeVisible();
  });

  it('показывает ошибку сохранения и оставляет прежнюю библиотеку', async () => {
    seedLibrary();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Машина времени/ }));
    await user.click(screen.getByRole('radio', { name: '3 из 5' }));
    api.save.mockRejectedValueOnce(new Error('Network failed'));
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сохранить запись');
    expect(storedLibrary()).toEqual(existing);
  });

  it('показывает ошибку удаления и оставляет все данные при отказе хранилища', async () => {
    seedLibrary();
    const user = userEvent.setup();
    render(<App />);
    const panel = await openLibrary(user);
    await user.click(within(panel).getByRole('button', { name: new RegExp(pride) }));
    await user.click(screen.getByRole('button', { name: 'Удалить из библиотеки' }));
    api.remove.mockRejectedValueOnce(new Error('Network failed'));
    await user.click(screen.getByRole('button', { name: 'Удалить', exact: true }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить запись');
    expect(storedLibrary()).toEqual(existing);
  });
});

describe('регистрация и изоляция состояния интерфейса', () => {
  it('проверяет длину пароля и ожидает подтверждение email без автоматического входа', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Гость');
    await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
    await user.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
    await user.type(screen.getByLabelText('Email *'), 'new@example.com');
    await user.type(screen.getByLabelText('Пароль *'), 'short');
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }));
    expect(api.authenticate).not.toHaveBeenCalled();
    expect(screen.getByText('Пароль должен содержать не менее 8 символов.')).toBeVisible();
    await user.clear(screen.getByLabelText('Пароль *'));
    await user.type(screen.getByLabelText('Пароль *'), 'LongPassword!');
    await user.click(screen.getByRole('button', { name: 'Зарегистрироваться' }));
    expect(await screen.findByText(/Проверьте почту:/)).toBeVisible();
    expect(api.authenticate).toHaveBeenCalledWith({ email: 'new@example.com', password: 'LongPassword!', registering: true });
    expect(screen.getByLabelText('Пароль *')).toHaveValue('');
    expect(screen.getByText('Гость')).toBeInTheDocument();
  });

  it('при смене пользователя не показывает старые записи и игнорирует запоздалый ответ', async () => {
    const { act } = await import('@testing-library/react');
    let resolveOld;
    backend.session = { user: { id: 'user-a', email: 'a@example.com' } };
    api.read.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce({});
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('a@example.com');
    await waitFor(() => expect(api.read).toHaveBeenCalledWith('user-a'));
    await act(async () => {
      backend.session = { user: { id: 'user-b', email: 'b@example.com' } };
      backend.listener(backend.session);
    });
    await waitFor(() => expect(api.read).toHaveBeenCalledWith('user-b'));
    await act(async () => { resolveOld(existing); });
    await openLibrary(user);
    expect(screen.getByText('В библиотеке пока нет записей. Выберите прочитанную книгу в каталоге.')).toBeVisible();
    expect(screen.queryByText('Прежний комментарий')).not.toBeInTheDocument();
  });
});

describe('безопасное состояние при сбое загрузки', () => {
  it('не показывает legacy-записи и не открывает отзыв при отказе облачной базы', async () => {
    seedLibrary();
    api.read.mockRejectedValueOnce(new Error('Offline'));
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить библиотеку');
    await user.click(screen.getByRole('button', { name: new RegExp(pride) }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await openLibrary(user);
    expect(screen.queryByText('В библиотеке пока нет записей. Выберите прочитанную книгу в каталоге.')).not.toBeInTheDocument();
    expect(localStorage.getItem(libraryKey)).toBe(JSON.stringify(existing));
  });
});
