begin;
alter table public.profiles add column terms_accepted_at timestamptz;

create function public.has_accepted_terms() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles
     where id = auth.uid() and terms_accepted_at is not null) $$;

create function public.complete_onboarding(p_username text) returns void
language sql security definer set search_path = '' as
$$ update public.profiles set username = p_username, terms_accepted_at = now()
   where id = auth.uid() $$;

revoke execute on function public.has_accepted_terms(), public.complete_onboarding(text) from public, anon;
grant execute on function public.has_accepted_terms(), public.complete_onboarding(text) to authenticated;

-- Sözleşmeyi onaylamayan yorum ve bildirim gönderemez
create policy reviews_terms on public.reviews as restrictive for insert to authenticated
  with check (public.has_accepted_terms());
create policy reports_terms on public.reports as restrictive for insert to authenticated
  with check (public.has_accepted_terms());
commit;
