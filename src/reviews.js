import { books, moods } from './catalog.js';
import { requireSupabase } from './supabase.js';

const bookIds = new Set(books.map((book) => book.id));
export function validReview(review) {
  return review && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
    && Array.isArray(review.tags) && review.tags.every((tag) => moods.includes(tag))
    && typeof review.comment === 'string';
}

// The user filter also prevents accidental broad queries. RLS is the security boundary.
export function createReviews(client) {
  function owner(userId) {
    if (!userId) throw new Error('Войдите, чтобы работать с библиотекой.');
  }
  return {
    async read(userId) {
      owner(userId);
      const { data, error } = await client.from('reviews')
        .select('book_id,rating,tags,comment').eq('user_id', userId);
      if (error) throw error;
      return Object.fromEntries(data.filter((row) => bookIds.has(row.book_id) && validReview(row))
        .map(({ book_id, rating, tags, comment }) => [book_id, { rating, tags, comment }]));
    },
    async save(userId, bookId, review) {
      owner(userId);
      if (!bookIds.has(bookId) || !validReview(review)) throw new Error('Некорректная запись.');
      const { data, error } = await client.from('reviews').upsert({ user_id: userId,
        book_id: bookId, rating: review.rating, tags: review.tags, comment: review.comment },
      { onConflict: 'user_id,book_id' }).select('book_id,rating,tags,comment').single();
      if (error) throw error;
      return { rating: data.rating, tags: data.tags, comment: data.comment };
    },
    async remove(userId, bookId) {
      owner(userId);
      const { data, error } = await client.from('reviews').delete()
        .eq('user_id', userId).eq('book_id', bookId).select('book_id');
      if (error) throw error;
      if (data.length !== 1) throw new Error('Запись не найдена или сессия завершена.');
    },
  };
}
export const readReviews = (id) => createReviews(requireSupabase()).read(id);
export const saveReview = (id, book, review) => createReviews(requireSupabase()).save(id, book, review);
export const deleteReview = (id, book) => createReviews(requireSupabase()).remove(id, book);
