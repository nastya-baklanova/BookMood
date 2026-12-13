import { describe, it, expect, vi } from 'vitest';
import { createReviews } from '../src/reviews.js';

function client(result = { data: [], error: null }) {
  const query = {};
  for (const name of ['select', 'eq', 'upsert', 'delete', 'single']) query[name] = vi.fn(() => query);
  query.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  return { query, from: vi.fn(() => query) };
}
const review = { rating: 4, tags: ['уютная'], comment: 'Отзыв' };

describe('Supabase reviews repository', () => {
  it('фильтрует запрос по пользователю и отбрасывает повреждённые записи', async () => {
    const db = client({ data: [{ book_id: '1342', ...review }, { book_id: '11', ...review, rating: 9 }], error: null });
    expect(await createReviews(db).read('user-a')).toEqual({ '1342': review });
    expect(db.query.eq).toHaveBeenCalledWith('user_id', 'user-a');
  });
  it('сохраняет по составному ключу владельца и книги', async () => {
    const db = client({ data: { book_id: '1342', ...review }, error: null });
    expect(await createReviews(db).save('user-a', '1342', review)).toEqual(review);
    expect(db.query.upsert).toHaveBeenCalledWith({ user_id: 'user-a', book_id: '1342', ...review }, { onConflict: 'user_id,book_id' });
  });
  it('удаляет только выбранную книгу владельца', async () => {
    const db = client({ data: [{ book_id: '1342' }], error: null });
    await createReviews(db).remove('user-a', '1342');
    expect(db.query.eq.mock.calls).toEqual([['user_id', 'user-a'], ['book_id', '1342']]);
  });
  it('считает удаление нуля строк ошибкой', async () => {
    await expect(createReviews(client()).remove('user-a', '1342')).rejects.toThrow();
  });
  it.each(['read', 'save', 'remove'])('запрещает %s без сессии', async (method) => {
    const db = client();
    await expect(createReviews(db)[method](null, '1342', review)).rejects.toThrow();
    expect(db.from).not.toHaveBeenCalled();
  });
  it.each([{ ...review, rating: 0 }, { ...review, tags: ['invalid'] }, { ...review, comment: null }])('проверяет данные перед отправкой', async (invalid) => {
    const db = client();
    await expect(createReviews(db).save('user-a', '1342', invalid)).rejects.toThrow();
    expect(db.from).not.toHaveBeenCalled();
  });
  it('передаёт отказ RLS в UI, не меняет legacy localStorage', async () => {
    localStorage.setItem('bookmood:library', '{legacy}');
    const db = client({ data: null, error: new Error('RLS') });
    await expect(createReviews(db).save('user-a', '1342', review)).rejects.toThrow('RLS');
    expect(localStorage.getItem('bookmood:library')).toBe('{legacy}');
  });
});
