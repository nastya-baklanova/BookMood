-- Hosted Supabase may create this internal event trigger in public.
-- It is not part of BookMood's client API. Do not expose SECURITY DEFINER RPC.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
