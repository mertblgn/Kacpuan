begin;
-- ===== 1) Otomatik yayın =====
delete from public.moderation_terms where action = 'pending' and term not in ('salak','aptal','gerizekali');
update public.moderation_terms set action = 'block' where action = 'pending'; -- hakaretler engellenir

-- ===== 2) Yaptırımlar =====
alter table public.profiles add column is_banned boolean not null default false,
  add column muted_until timestamptz;

create table public.user_sanctions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  admin_id   uuid references public.profiles(id) on delete set null,
  kind       text not null check (kind in ('warning','mute','unmute','ban','unban')),
  reason     text not null default '',
  until      timestamptz,
  created_at timestamptz not null default now()
);
alter table public.user_sanctions enable row level security;
revoke all on public.user_sanctions from anon, authenticated;
grant select on public.user_sanctions to authenticated;
grant all on public.user_sanctions to service_role;
create policy sanctions_admin on public.user_sanctions for select to authenticated using (public.is_admin());

-- Engel yoksa null, varsa kullanıcıya gösterilecek mesaj
create function public.my_restriction() returns text
language sql stable security definer set search_path = '' as
$$ select case
     when is_banned then 'Hesabınız kalıcı olarak engellendi.'
     when muted_until = 'infinity' then 'Yorum ve puanlama yetkiniz süresiz olarak kısıtlandı.'
     when muted_until > now() then 'Yorum ve puanlama yetkiniz ' ||
       to_char(muted_until at time zone 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') || ' tarihine kadar kısıtlı.'
   end from public.profiles where id = auth.uid() $$;

create or replace function public.guard_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if new.business_id <> old.business_id or new.user_id <> old.user_id or new.month_key <> old.month_key then
      raise exception 'İşletme, kullanıcı ve ay değiştirilemez.';
    end if;
    -- Admin / SQL Editor moderasyonu: yalnızca durum değişir
    if (auth.uid() is null or public.is_admin()) and new.rating = old.rating
       and new.tag_ids = old.tag_ids and new.comment is not distinct from old.comment then
      return new;
    end if;
  end if;
  if public.my_restriction() is not null then
    raise exception '%', public.my_restriction();
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'removed' then raise exception 'Kaldırılan yorum güncellenemez.'; end if;
    if auth.uid() is not null and old.month_key <> public.current_month() then
      raise exception 'Geçmiş ayların yorumları değiştirilemez.';
    end if;
  elsif auth.uid() is not null then
    new.user_id := auth.uid(); new.month_key := public.current_month(); new.created_at := now();
  end if;
  if not exists (select 1 from public.businesses where id = new.business_id and is_active) then
    raise exception 'İşletme aktif değil.';
  end if;
  if exists (select 1 from unnest(new.tag_ids) x(id) where not exists (
       select 1 from public.review_tags t where t.id = x.id and t.rating = new.rating and t.is_active)) then
    raise exception 'Seçilen başlık bu puana uygun değil.';
  end if;
  if public.moderate_text(new.comment) = 'block' then
    raise exception 'Yorumunuz uygunsuz ifade içeriyor.';
  end if;
  new.status := 'approved';
  return new;
end $$;

create policy reviews_not_restricted_insert on public.reviews as restrictive for insert to authenticated
  with check (public.my_restriction() is null);
create policy reviews_not_restricted_update on public.reviews as restrictive for update to authenticated
  using (true) with check (public.is_admin() or public.my_restriction() is null);

create function public.guard_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where id = auth.uid() and is_banned) then
    raise exception 'Hesabınız kalıcı olarak engellendi.';
  end if;
  return new;
end $$;
create trigger reports_guard before insert on public.reports for each row execute function public.guard_report();

-- Bekleyen eski yorumlar: yasaklı içerik kaldırılır, diğerleri yayınlanır
update public.reviews set status = case when public.moderate_text(comment) = 'block'
  then 'removed' else 'approved' end where status = 'pending';

-- ===== 3) Admin işlemleri =====
alter table public.reports add column admin_note text, add column resolved_at timestamptz,
  add column resolved_by uuid references public.profiles(id) on delete set null;
-- Admin notu itiraz sahibine görünmesin
revoke select, update on public.reports from authenticated;
grant select (id, review_id, reporter_id, reason, status, created_at) on public.reports to authenticated;

create function public.admin_reports(p_status text) returns table (
  id uuid, reason text, status text, created_at timestamptz, admin_note text,
  business text, author text, rating smallint, comment text)
language sql stable security definer set search_path = '' as
$$ select r.id, r.reason, r.status, r.created_at, r.admin_note, b.name, p.username, v.rating, v.comment
   from public.reports r join public.reviews v on v.id = r.review_id
   join public.businesses b on b.id = v.business_id join public.profiles p on p.id = v.user_id
   where public.is_admin() and r.status = p_status order by r.created_at desc limit 100 $$;

create function public.admin_resolve_report(p_id uuid, p_accept boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if not public.is_admin() then raise exception 'Yetkisiz işlem.'; end if;
  update public.reports set status = case when p_accept then 'resolved' else 'rejected' end,
    admin_note = nullif(trim(p_note), ''), resolved_at = now(), resolved_by = auth.uid()
    where id = p_id and status = 'open' returning review_id into rid;
  if rid is null then raise exception 'İtiraz bulunamadı veya zaten sonuçlandı.'; end if;
  if p_accept then
    update public.reviews set status = 'removed' where id = rid;
    update public.reports set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
      where review_id = rid and status = 'open';
  end if;
end $$;

create function public.admin_users(p_search text) returns table (
  id uuid, username text, is_admin boolean, is_banned boolean, muted_until timestamptz,
  review_count bigint, history jsonb)
language sql stable security definer set search_path = '' as
$$ select p.id, p.username, p.is_admin, p.is_banned, p.muted_until,
     (select count(*) from public.reviews r where r.user_id = p.id),
     coalesce((select jsonb_agg(s) from (select kind, reason, until, created_at,
         (select a.username from public.profiles a where a.id = x.admin_id) as admin
       from public.user_sanctions x where x.user_id = p.id order by created_at desc limit 5) s), '[]')
   from public.profiles p
   where public.is_admin() and strpos(lower(p.username), lower(trim(p_search))) > 0 or
         (public.is_admin() and trim(p_search) = '')
   order by p.created_at desc limit 50 $$;

-- p_hours null = süresiz kısıtlama
create function public.admin_sanction(p_user uuid, p_kind text, p_reason text, p_hours int) returns void
language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  if not public.is_admin() then raise exception 'Yetkisiz işlem.'; end if;
  if not exists (select 1 from public.profiles where id = p_user and not is_admin) then
    raise exception 'Admin hesaplarına veya olmayan kullanıcıya işlem yapılamaz.';
  end if;
  if p_kind = 'mute' then
    t := case when p_hours is null then 'infinity' else now() + make_interval(hours => p_hours) end;
    update public.profiles set muted_until = t where id = p_user;
  elsif p_kind = 'unmute' then update public.profiles set muted_until = null where id = p_user;
  elsif p_kind = 'ban' then update public.profiles set is_banned = true where id = p_user;
  elsif p_kind = 'unban' then update public.profiles set is_banned = false where id = p_user;
  end if;
  insert into public.user_sanctions (user_id, admin_id, kind, reason, until)
  values (p_user, auth.uid(), p_kind, coalesce(trim(p_reason), ''), t);
end $$;

create function public.admin_month_stats(p_month text) returns jsonb
language sql stable security definer set search_path = '' as
$$ select jsonb_build_object(
     'ratings', count(*), 'comments', count(comment), 'average', round(avg(rating), 2),
     'users', count(distinct user_id), 'businesses', count(distinct business_id))
   from public.reviews where public.is_admin() and month_key = p_month and status = 'approved' $$;

revoke execute on function public.my_restriction(), public.admin_reports(text),
  public.admin_resolve_report(uuid, boolean, text), public.admin_users(text),
  public.admin_sanction(uuid, text, text, int), public.admin_month_stats(text) from public, anon;
grant execute on function public.my_restriction(), public.admin_reports(text),
  public.admin_resolve_report(uuid, boolean, text), public.admin_users(text),
  public.admin_sanction(uuid, text, text, int), public.admin_month_stats(text) to authenticated;
notify pgrst, 'reload schema';
commit;
