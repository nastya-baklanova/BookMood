import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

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
  if (signedIn) localStorage.setItem(sessionKey, 'active');
}

function storedLibrary() {
  return JSON.parse(localStorage.getItem(libraryKey));
}

async function signIn(user, email = 'reader@example.com') {
  await user.type(screen.getByLabelText('Email *'), email);
  await user.type(screen.getByLabelText('Пароль *'), 'demo-password');
  await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

async function openLibrary(user) {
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

describe('вход, выход и гостевой режим', () => {
  it('проверяет обязательные поля и email, входит без сохранения пароля, восстанавливает сессию', async () => {
    seedLibrary(false);
    const user = userEvent.setup();
    const view = render(<App />);
    const guestPanel = await openLibrary(user);
    expect(within(guestPanel).queryByRole('button', { name: new RegExp(pride) })).not.toBeInTheDocument();
    await user.click(within(guestPanel).getByRole('button', { name: 'Демо-вход' }));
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
    expect(screen.getByText('Демо-профиль активен')).toBeVisible();
    expect(within(screen.getByRole('tabpanel')).getByRole('button', { name: new RegExp(pride) })).toBeVisible();
    expect(Object.keys(localStorage).sort()).toEqual([libraryKey, sessionKey].sort());
    expect(JSON.stringify({ ...localStorage })).not.toContain('demo-password');
    view.unmount();
    render(<App />);
    expect(screen.getByText('Демо-профиль активен')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Выйти' }));
    expect(screen.getByText('Гость')).toBeVisible();
    expect(storedLibrary()).toEqual(existing);
    const panel = await openLibrary(user);
    expect(within(panel).queryByRole('list')).not.toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Демо-вход' }));
    await signIn(user, 'another@example.com');
    expect(storedLibrary()).toEqual(existing);
    expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem')).toHaveLength(2);
  });

  it('предлагает вход при выборе книги гостем и закрывает форму без изменения данных', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: new RegExp(pride) }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Демо-вход' })).toBeVisible());
    await user.type(screen.getByLabelText('Пароль *'), 'temporary');
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(localStorage.length).toBe(0);
    await user.click(screen.getByRole('button', { name: new RegExp(pride) }));
    expect(screen.getByLabelText('Пароль *')).toHaveValue('');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('сообщает об ошибке сохранения демо-сессии', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Демо-вход' }));
    await user.type(screen.getByLabelText('Email *'), 'reader@example.com');
    await user.type(screen.getByLabelText('Пароль *'), 'demo');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });
    await user.click(screen.getByRole('button', { name: 'Войти', exact: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось сохранить демо-сессию');
    expect(localStorage.getItem(sessionKey)).toBeNull();
  });
});

describe('записи библиотеки', () => {
  it('находит книгу, требует оценку, сохраняет отзыв и восстанавливает его после повторного монтирования', async () => {
    localStorage.setItem(sessionKey, 'active');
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
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });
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
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });
    await user.click(screen.getByRole('button', { name: 'Удалить', exact: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось удалить запись');
    expect(storedLibrary()).toEqual(existing);
  });
});
