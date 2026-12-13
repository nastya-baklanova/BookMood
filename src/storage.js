const libraryKey = 'bookmood:library';
const sessionKey = 'bookmood:mock-session';

function isValidReview(review) {
  return review !== null
    && typeof review === 'object'
    && !Array.isArray(review)
    && Number.isInteger(review.rating)
    && review.rating >= 1
    && review.rating <= 5
    && Array.isArray(review.tags)
    && review.tags.every((tag) => typeof tag === 'string')
    && typeof review.comment === 'string';
}

export function readLibrary() {
  try {
    const entries = JSON.parse(localStorage.getItem(libraryKey));
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(entries).filter(([, review]) => isValidReview(review)),
    );
  } catch {
    return {};
  }
}

export function saveReview(bookId, review) {
  if (!isMockSignedIn()) {
    throw new Error('Войдите в демо-профиль, чтобы сохранить отзыв.');
  }
  const entries = { ...readLibrary(), [bookId]: review };
  localStorage.setItem(libraryKey, JSON.stringify(entries));
  return entries;
}

export function deleteReview(bookId) {
  if (!isMockSignedIn()) {
    throw new Error('Войдите в демо-профиль, чтобы удалить запись.');
  }
  const entries = { ...readLibrary() };
  delete entries[bookId];
  localStorage.setItem(libraryKey, JSON.stringify(entries));
  return entries;
}

export function isMockSignedIn() {
  try {
    return localStorage.getItem(sessionKey) === 'active';
  } catch {
    return false;
  }
}

export function setMockSignedIn(signedIn) {
  if (signedIn) {
    localStorage.setItem(sessionKey, 'active');
  } else {
    localStorage.removeItem(sessionKey);
  }
}
