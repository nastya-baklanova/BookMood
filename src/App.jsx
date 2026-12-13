import React, { useEffect, useRef, useState } from 'react';
import { books, moods } from './catalog.js';
import { deleteReview, readReviews, saveReview } from './reviews.js';
import { getSession, onAuthChange, signOut } from './account.js';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Search, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import '@fontsource-variable/inter/wght.css';
import '@fontsource/pt-serif/cyrillic-400.css';
import '@fontsource/pt-serif/latin-400.css';
import AuthDialog from './AuthDialog.jsx';
import './style.css';

const genres = [...new Set(books.map((book) => book.genre))].sort((a, b) => a.localeCompare(b, 'ru'));

const ratings = [1, 2, 3, 4, 5];
const filterGroups = [
  { id: 'genre', title: 'Жанр', values: genres },
  { id: 'mood', title: 'Настроение', values: moods },
  { id: 'rating', title: 'Оценка', values: [...ratings].reverse() },
];

function filterLabel(group, value) {
  return group === 'rating' ? '★'.repeat(Number(value)) : value;
}

function FilterGroup({ id, title, values, value, onSelect }) {
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="filter-group">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="filter-row">
          {title}<ChevronDown aria-hidden="true" className="filter-chevron" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent forceMount inert={!open}>
        <motion.div className="filter-values" initial={false}
          animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.16, ease: 'easeOut' }}>
          {values.map((item) => {
            const option = `${id}:${item}`;
            return (
              <Button key={option} type="button" variant="ghost" className="filter-option"
                aria-pressed={value === option}
                aria-label={id === 'rating' ? `Оценка ${item} из 5` : undefined}
                onClick={() => onSelect(option)}>
                {filterLabel(id, item)}
                {value === option && <Check aria-hidden="true" />}
              </Button>
            );
          })}
        </motion.div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function LibraryFilter({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [group, selected] = value.split(':');

  return (
    <div className="field filter-dropdown">
      <Label id="filter-label">Фильтр</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="filter-trigger"
            aria-label={group === 'rating' ? `Фильтр: оценка ${selected} из 5` : undefined}
            aria-labelledby={group === 'rating' ? undefined : 'filter-label filter-value'}>
            <span id="filter-value">{value ? filterLabel(group, selected) : 'Все книги'}</span>
            <ChevronDown aria-hidden="true" className="filter-chevron" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="filter-options" align="start" aria-labelledby="filter-label">
          {filterGroups.map((config) => (
            <FilterGroup key={config.id} {...config} value={value} onSelect={(option) => {
              onChange(option);
              setOpen(false);
            }} />
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Cover({ book }) {
  const [failed, setFailed] = useState(false);
  const cover = failed ? null : book.cover;
  return (
    <span className="cover" aria-hidden="true"
      style={cover ? { '--cover-image': `url("${cover}")` } : undefined}>
      {cover
        ? <img src={cover} alt="" loading="lazy" onError={() => setFailed(true)} />
        : <span>{book.title}</span>}
    </span>
  );
}

function Rating({ value }) {
  return (
    <span className="rating" role="img" aria-label={`Оценка ${value} из 5`}>
      {'★'.repeat(value)}{'☆'.repeat(5 - value)}
    </span>
  );
}

function BookList({ items, library, onSelect, disabled = false }) {
  return (
    <ul className={library ? 'books library-books' : 'books'}>
      {items.map((book) => {
        const review = library?.[book.id];
        return (
          <li key={book.id}>
            <Card className="book-card">
              <Button variant="ghost" className="book" type="button" disabled={disabled} onClick={(event) => onSelect(book, event.currentTarget)}>
                <Cover book={book} />
                <strong>{book.title}</strong>
                <span className="book-author">{book.author}</span>
                {review ? <Rating value={review.rating} /> : <small>{book.genre}</small>}
              </Button>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

function ReviewDetails({ book, review, onEdit, onDelete }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const deleteButton = useRef(null);
  const cancelDeleteButton = useRef(null);

  useEffect(() => {
    if (confirmingDelete) cancelDeleteButton.current?.focus();
  }, [confirmingDelete]);

  function cancelDelete() {
    setConfirmingDelete(false);
    setDeleteError('');
    deleteButton.current?.focus();
  }

  async function confirmDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete();
    } catch {
      setDeleteError('Не удалось удалить запись. Проверьте вход и соединение с интернетом.');
    } finally { setDeleting(false); }
  }

  return (
    <div className="review-details">
      <div className="review-book">
        <Cover book={book} />
        <div>
          <p>{book.author}</p>
          <p>{book.genre}</p>
          <Rating value={review.rating} />
        </div>
      </div>
      {review.tags.length > 0 && (
        <section>
          <h3>Настроение</h3>
          <ul className="moods">{review.tags.map((tag) => <li className="mood-chip" key={tag}>{tag}</li>)}</ul>
        </section>
      )}
      {review.comment && (
        <section>
          <h3>Впечатления</h3>
          <p className="comment">{review.comment}</p>
        </section>
      )}
      {confirmingDelete ? (
        <div className="delete-confirmation" role="group" aria-labelledby="delete-question">
          <p id="delete-question">Удалить «{book.title}» из библиотеки вместе с оценкой и впечатлениями?</p>
          {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
          <div className="actions">
            <Button ref={cancelDeleteButton} variant="outline" type="button" disabled={deleting} onClick={cancelDelete}>Отмена</Button>
            <Button variant="destructive" type="button" disabled={deleting} onClick={confirmDelete}>Удалить</Button>
          </div>
        </div>
      ) : (
        <div className="actions">
          {onDelete && (
            <Button ref={deleteButton} className="delete-review" variant="outline" type="button"
              onClick={() => setConfirmingDelete(true)}>Удалить из библиотеки</Button>
          )}
          <Button type="button" onClick={onEdit}>Редактировать</Button>
        </div>
      )}
    </div>
  );
}

function ReviewDialog({ book, review, onSave, onClose, onDelete }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const [editing, setEditing] = useState(!review);
  const [busy, setBusy] = useState(false);
  const showForm = editing || !review;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [showForm]);

  function cancel() {
    if (busy) return;
    if (review && editing) setEditing(false);
    else onClose();
  }

  return (
    <Dialog open>
      <DialogContent ref={dialog} className="review-dialog" showCloseButton={false} asChild
        overlay={<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.2 }} />}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus(); }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => { event.preventDefault(); cancel(); }}>
        <motion.div
          initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
          transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}>
          <div className="review-heading">
            <DialogTitle ref={heading} tabIndex={-1}>{book.title}</DialogTitle>
            {!showForm && (
              <Button className="review-close" variant="ghost" size="icon" type="button"
                aria-label="Закрыть" onClick={onClose}>
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
          <motion.div key={showForm ? 'form' : 'details'} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.14 }}>
            {showForm ? (
              <ReviewForm review={review} onCancel={cancel} onSave={async (draft) => {
                setBusy(true);
                try {
                  await onSave(draft, Boolean(review));
                  setEditing(false);
                } finally { setBusy(false); }
              }} />
            ) : (
              <ReviewDetails book={book} review={review} onEdit={() => setEditing(true)} onDelete={onDelete} />
            )}
          </motion.div>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}

function ReviewForm({ review, onSave, onCancel }) {
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [tags, setTags] = useState(review?.tags ?? []);
  const [comment, setComment] = useState(review?.comment ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!rating || saving) return;
    setSaving(true);
    setError('');
    try {
      await onSave({ rating, tags, comment: comment.trim() });
    } catch {
      setError('Не удалось сохранить запись. Проверьте вход и соединение с интернетом.');
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit}>
      <fieldset aria-describedby="required-note">
        <legend id="rating-label">Оценка *</legend>
        <RadioGroup name="rating" className="stars" value={rating ? String(rating) : ''} required
          aria-labelledby="rating-label" onValueChange={(value) => setRating(Number(value))}>
          {ratings.map((value) => (
            <RadioGroupItem key={value} value={String(value)} className="star-button"
              aria-label={`${value} из 5`}>
              <Star aria-hidden="true" fill={value <= rating ? 'currentColor' : 'none'} />
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </fieldset>
      <fieldset>
        <legend>Настроение</legend>
        <div className="moods">
          {moods.map((mood) => (
            <Label key={mood} className="mood-chip">
              <Checkbox checked={tags.includes(mood)} onCheckedChange={(checked) => {
                setTags(checked ? [...tags, mood] : tags.filter((tag) => tag !== mood));
              }} /> {mood}
            </Label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <Label htmlFor="impressions">Впечатления</Label>
        <Textarea id="impressions" value={comment} rows={4} onChange={(event) => setComment(event.target.value)} />
      </div>
      <small id="required-note">* — обязательное поле</small>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <Button variant="outline" type="button" disabled={saving} onClick={onCancel}>Отмена</Button>
        <Button type="submit" disabled={!rating || saving}>{saving ? 'Сохранение…' : 'Сохранить'}</Button>
      </div>
    </form>
  );
}

export default function App() {
  const [tab, setTab] = useState('catalog');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [library, setLibrary] = useState({});
  const [selected, setSelected] = useState(null);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const activeUser = useRef(null);
  const requestId = useRef(0);
  const selectionVersion = useRef(0);
  const signedIn = Boolean(session?.user);
  const [authError, setAuthError] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const authButton = useRef(null);
  const libraryTab = useRef(null);
  const returnFocus = useRef(null);
  const catalogVisible = tab === 'catalog';

  const results = books.filter((book) => book.title.toLowerCase().includes(query.trim().toLowerCase()));
  const savedBooks = signedIn ? books.filter((book) => library[book.id]) : [];
  const [filterType, filterValue] = filter.split(':');
  const visibleBooks = savedBooks.filter((book) => {
    if (filterType === 'genre') return book.genre === filterValue;
    if (filterType === 'mood') return library[book.id].tags.includes(filterValue);
    if (filterType === 'rating') return library[book.id].rating === Number(filterValue);
    return true;
  });

  function restoreFocus() {
    const target = returnFocus.current?.isConnected ? returnFocus.current : libraryTab.current;
    target?.focus();
    returnFocus.current = null;
  }

  useEffect(() => {
    let mounted = true;
    let authEventReceived = false;
    const accept = (next) => {
      if (!mounted) return;
      const id = next?.user?.id ?? null;
      if (activeUser.current !== id) {
        activeUser.current = id;
        requestId.current += 1;
        setLibrary({});
        setSelected(null);
        setFilter('');
        setLibraryError('');
      }
      setSession(next);
      setAuthLoading(false);
    };
    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthChange((next) => { authEventReceived = true; accept(next); });
      getSession().then((next) => { if (!authEventReceived) accept(next); })
        .catch(() => {
          if (mounted && !authEventReceived) {
            setAuthLoading(false);
            setAuthError('Не удалось восстановить вход. Проверьте настройки Supabase и соединение.');
          }
        });
    } catch {
      setAuthLoading(false);
      setAuthError('Подключение Supabase не настроено.');
    }
    return () => { mounted = false; activeUser.current = null; requestId.current += 1; unsubscribe(); };
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) { setLibraryLoading(false); return; }
    let cancelled = false;
    const version = ++requestId.current;
    setLibraryLoading(true);
    readReviews(userId).then((entries) => {
      if (!cancelled && activeUser.current === userId && requestId.current === version) {
        setLibrary(entries);
        setLibraryError('');
      }
    }).catch(() => {
      if (!cancelled && activeUser.current === userId && requestId.current === version) {
        setLibraryError('Не удалось загрузить библиотеку. Проверьте интернет и обновите страницу.');
      }
    }).finally(() => {
      if (!cancelled && activeUser.current === userId && requestId.current === version) setLibraryLoading(false);
    });
    return () => { cancelled = true; };
  }, [userId]);

  function selectBook(book, button) {
    if (authLoading || signingOut) return;
    if (!signedIn) { setAuthOpen(true); return; }
    if (libraryLoading || libraryError) return;
    returnFocus.current = button;
    selectionVersion.current += 1;
    setSelected(book);
  }

  async function saveSelected(review, editing) {
    const owner = activeUser.current;
    const bookId = selected.id;
    const version = selectionVersion.current;
    if (!owner || libraryLoading || libraryError) throw new Error('Библиотека недоступна.');
    const saved = await saveReview(owner, bookId, review);
    if (activeUser.current !== owner) throw new Error('Пользователь изменился.');
    setLibrary((current) => ({ ...current, [bookId]: saved }));
    if (editing || version !== selectionVersion.current) return;
    returnFocus.current = libraryTab.current;
    setSelected(null);
    setFilter('');
    setTab('library');
  }

  async function deleteSelected() {
    const owner = activeUser.current;
    const bookId = selected.id;
    const version = selectionVersion.current;
    await deleteReview(owner, bookId);
    if (activeUser.current !== owner) return;
    setLibrary((current) => {
      const next = { ...current };
      delete next[bookId];
      return next;
    });
    if (version !== selectionVersion.current) return;
    returnFocus.current = libraryTab.current;
    setSelected(null);
  }

  function signIn() {
    setAuthError('');
    setAuthOpen(false);
  }

  async function switchAuth() {
    if (!signedIn) { setAuthError(''); setAuthOpen(true); return; }
    if (signingOut) return;
    setSigningOut(true);
    setSelected(null);
    try {
      await signOut();
      activeUser.current = null;
      requestId.current += 1;
      setSession(null);
      setLibrary({});
      setFilter('');
      setAuthError('');
    } catch { setAuthError('Не удалось выйти. Проверьте соединение и попробуйте снова.'); }
    finally { setSigningOut(false); }
  }

  return (
    <MotionConfig reducedMotion="user">
      <header className="page-header">
        <h1>BookMood</h1>
        <div className="auth">
          <span role="status">{authLoading ? 'Проверка входа…' : signedIn ? session.user.email : 'Гость'}</span>
          <Button ref={authButton} variant="outline" type="button" disabled={authLoading || signingOut} onClick={switchAuth}>{signedIn ? 'Выйти' : 'Войти'}</Button>
          {authError && <span role="alert">{authError}</span>}
        </div>
      </header>
      <main>
        {signedIn && libraryLoading && <p role="status">Загрузка библиотеки…</p>}
        {signedIn && libraryError && <p role="alert">{libraryError}</p>}
        <Tabs value={tab} onValueChange={setTab} className="bookmood-tabs">
          <TabsList className="tab-list" aria-label="Разделы BookMood">
            <TabsTrigger value="catalog">Каталог</TabsTrigger>
            <TabsTrigger ref={libraryTab} value="library">Моя библиотека</TabsTrigger>
          </TabsList>
          <TabsContent value="catalog" className="catalog-panel">
            <div className="field search">
              <Label htmlFor="book-search">Поиск по названию</Label>
              <div className="search-control">
                <Search aria-hidden="true" />
                <Input id="book-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
              </div>
            </div>
            {results.length ? <BookList items={results} onSelect={selectBook} disabled={authLoading || signingOut || (signedIn && (libraryLoading || Boolean(libraryError)))} /> : <p className="empty-state" role="status">Книги не найдены</p>}
          </TabsContent>
          <TabsContent value="library" className="library-panel">
            {authLoading || (signedIn && (libraryLoading || libraryError)) ? null : !signedIn ? (
              <div className="empty-state guest-library">
                <p>Здесь будут ваши любимые книги и впечатления о них. Войдите, чтобы начать собирать свою библиотеку</p>
                <Button variant="outline" type="button" onClick={() => setAuthOpen(true)}>Войти</Button>
              </div>
            ) : savedBooks.length > 0 ? (
              <>
                <div className="filters">
                  {!catalogVisible && <LibraryFilter value={filter} onChange={setFilter} />}
                  <Button variant="outline" type="button" disabled={!filter} onClick={() => setFilter('')}>Сбросить</Button>
                </div>
                {visibleBooks.length
                  ? <BookList items={visibleBooks} library={library} onSelect={selectBook} />
                  : <p className="empty-state" role="status">По этому фильтру ничего не найдено.</p>}
              </>
            ) : <p className="empty-state">В библиотеке пока нет записей. Выберите прочитанную книгу в каталоге.</p>}
          </TabsContent>
        </Tabs>
      </main>
      <AnimatePresence onExitComplete={() => authButton.current?.focus()}>
        {authOpen && <AuthDialog key="auth" onSignIn={signIn} onClose={() => setAuthOpen(false)} />}
      </AnimatePresence>
      <AnimatePresence onExitComplete={restoreFocus}>
        {signedIn && selected && <ReviewDialog key={selected.id} book={selected} review={library[selected.id]} onDelete={tab === 'library' ? deleteSelected : undefined} onSave={saveSelected} onClose={() => { selectionVersion.current += 1; setSelected(null); }} />}
      </AnimatePresence>
    </MotionConfig>
  );
}
