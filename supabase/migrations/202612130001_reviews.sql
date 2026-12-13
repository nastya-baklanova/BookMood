begin;
create table public.reviews (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id text not null check (length(trim(book_id)) > 0),
  rating smallint not null check (rating between 1 and 5),
  tags text[] not null default '{}',
  comment text not null default '',
  primary key (user_id, book_id),
  constraint valid_tags check (
    array_position(tags, null) is null and tags <@ array[
      'уютная', 'грустная', 'вдохновляющая', 'напряжённая', 'романтичная', 'загадочная'
    ]::text[]
  )
);
alter table public.reviews enable row level security;
revoke all on table public.reviews from anon, authenticated;
grant select, insert, update, delete on table public.reviews to authenticated;
create policy reviews_select_own on public.reviews for select to authenticated
  using ((select auth.uid()) = user_id);
create policy reviews_insert_own on public.reviews for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy reviews_update_own on public.reviews for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy reviews_delete_own on public.reviews for delete to authenticated
  using ((select auth.uid()) = user_id);
commit;
