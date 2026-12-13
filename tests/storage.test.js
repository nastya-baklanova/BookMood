import { describe, expect, it, vi } from 'vitest';
import {
  deleteReview,
  isMockSignedIn,
  readLibrary,
  saveReview,
  setMockSignedIn,
} from '../src/storage.js';

const libraryKey = 'bookmood:library';
const sessionKey = 'bookmood:mock-session';
const first = { rating: 4, tags: ['уютная'], comment: 'Первое впечатление' };
const second = { rating: 5, tags: [], comment: '' };

describe('localStorage библиотеки', () => {
  it('возвращает пустую библиотеку при первом запуске', () => {
    expect(readLibrary()).toEqual({});
  });

  it.each(['{broken', 'null', '[]', '"text"', '42'])(
    'безопасно читает повреждённое или неподходящее значение %s',
    (raw) => {
      localStorage.setItem(libraryKey, raw);
      expect(readLibrary()).toEqual({});
      expect(localStorage.getItem(libraryKey)).toBe(raw);
    },
  );

  it.each([
    null,
    [],
    'review',
    {},
    { ...first, rating: 0 },
    { ...first, rating: 6 },
    { ...first, rating: 2.5 },
    { ...first, rating: '4' },
    { ...first, tags: null },
    { ...first, tags: {} },
    { ...first, tags: [3] },
    { ...first, comment: null },
    { rating: 4, tags: [] },
  ])('пропускает повреждённый отзыв %# и сохраняет корректные', (invalid) => {
    const raw = JSON.stringify({ '1342': first, '11': second, bad: invalid });
    localStorage.setItem(libraryKey, raw);
    expect(readLibrary()).toEqual({ '1342': first, '11': second });
    expect(localStorage.getItem(libraryKey)).toBe(raw);
  });

  it('возвращает пустой объект при недоступном хранилище', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });
    expect(readLibrary()).toEqual({});
    expect(isMockSignedIn()).toBe(false);
  });

  it('сохраняет новые записи и обновляет существующую без дублей', () => {
    setMockSignedIn(true);
    saveReview('1342', first);
    saveReview('11', second);
    const edited = { rating: 2, tags: [], comment: 'Изменено' };
    expect(saveReview('1342', edited)).toEqual({ '1342': edited, '11': second });
    expect(JSON.parse(localStorage.getItem(libraryKey))).toEqual({
      '1342': edited, '11': second,
    });
  });

  it('запрещает гостю сохранять и удалять записи', () => {
    localStorage.setItem(libraryKey, JSON.stringify({ '1342': first }));
    expect(() => saveReview('11', second)).toThrow('Войдите');
    expect(() => deleteReview('1342')).toThrow('Войдите');
    expect(readLibrary()).toEqual({ '1342': first });
  });

  it('удаляет только выбранную запись, оставляя другие ключи хранилища', () => {
    setMockSignedIn(true);
    saveReview('1342', first);
    saveReview('11', second);
    localStorage.setItem('bookmood:library:backup', 'резервная копия');
    expect(deleteReview('1342')).toEqual({ '11': second });
    expect(JSON.parse(localStorage.getItem(libraryKey))).toEqual({ '11': second });
    expect(localStorage.getItem('bookmood:library:backup')).toBe('резервная копия');
    expect(isMockSignedIn()).toBe(true);
    expect(deleteReview('missing')).toEqual({ '11': second });
  });

  it.each(['save', 'delete'])('при ошибке записи %s оставляет прежние данные', (operation) => {
    setMockSignedIn(true);
    saveReview('1342', first);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });
    const action = operation === 'save'
      ? () => saveReview('11', second)
      : () => deleteReview('1342');
    expect(action).toThrow();
    expect(readLibrary()).toEqual({ '1342': first });
  });
});

describe('mock-сессия', () => {
  it('восстанавливает вход из localStorage, а выход сохраняет библиотеку', () => {
    expect(isMockSignedIn()).toBe(false);
    setMockSignedIn(true);
    expect(localStorage.getItem(sessionKey)).toBe('active');
    expect(isMockSignedIn()).toBe(true);
    saveReview('1342', first);
    setMockSignedIn(false);
    expect(isMockSignedIn()).toBe(false);
    expect(localStorage.getItem(sessionKey)).toBeNull();
    expect(readLibrary()).toEqual({ '1342': first });
    setMockSignedIn(true);
    expect(readLibrary()).toEqual({ '1342': first });
  });
});
