\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
insert into public.reviews(book_id,rating) values ('1342',4);
do $$ begin
  if (select count(*) from public.reviews) <> 1 then raise exception 'A must see own row'; end if;
  begin
    update public.reviews set user_id='00000000-0000-0000-0000-000000000002';
    raise exception 'Owner transfer allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.reviews(book_id,rating) values ('invalid-rating',6);
    raise exception 'Invalid rating allowed';
  exception when check_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
do $$ declare affected integer; begin
  if (select count(*) from public.reviews) <> 0 then raise exception 'B read A'; end if;
  update public.reviews set comment='forged' where book_id='1342';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'B updated A'; end if;
  delete from public.reviews where book_id='1342';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'B deleted A'; end if;
  begin
    insert into public.reviews(user_id,book_id,rating) values ('00000000-0000-0000-0000-000000000001','11',5);
    raise exception 'B inserted as A';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.reviews(book_id,rating) values ('1342',5);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
do $$ declare affected integer; begin
  if (select count(*) from public.reviews) <> 1 then raise exception 'A sees B'; end if;
  update public.reviews set rating=3 where book_id='1342';
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Own update failed'; end if;
  delete from public.reviews where book_id='1342';
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Own delete failed'; end if;
end $$;
set local role anon;
do $$ begin
  begin
    perform * from public.reviews;
    raise exception 'Anonymous read allowed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo 'PASS: RLS SQL checks'
