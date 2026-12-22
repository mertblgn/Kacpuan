-- 1) İzinleri onar (tekrar çalıştırmak güvenlidir)
grant select on public.business_map, public.businesses, public.monthly_summaries to anon, authenticated;
grant execute on function public.is_admin(), public.current_month() to anon, authenticated;
notify pgrst, 'reload schema';

-- 2) Ziyaretçi gözüyle dene
begin;
set local role anon;
select count(*) from public.business_map;
rollback;
