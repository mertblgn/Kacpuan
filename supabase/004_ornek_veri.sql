-- Kurgusal ÖRNEK veriler, koordinatlar yaklaşıktır. Yayından önce silin:
-- delete from public.businesses where name like 'Örnek %';
insert into public.businesses (name, sector, il, ilce, mahalle, address, lat, lng)
select name, sector, il, ilce, mahalle, mahalle || ' Mahallesi (örnek adres)', lat, lng
from (values
  ('Örnek Kafe','Kafe','Manisa','Yunusemre','Uncubozköy',38.676,27.317),
  ('Örnek Berber','Berber / Kuaför','Manisa','Yunusemre','Laleli',38.628,27.399),
  ('Örnek Market','Market','Manisa','Yunusemre','Güzelyurt',38.625,27.385),
  ('Örnek Restoran','Restoran','Manisa','Akhisar','Paşa',38.919,27.84),
  ('Örnek Fırın','Fırın / Pastane','Manisa','Akhisar','Efendi',38.923,27.837),
  ('Örnek Kafe Kadıköy','Kafe','İstanbul','Kadıköy','Caferağa',40.987,29.026),
  ('Örnek Berber Çankaya','Berber / Kuaför','Ankara','Çankaya','Kavaklıdere',39.908,32.86),
  ('Örnek Restoran Konak','Restoran','İzmir','Konak','Alsancak',38.437,27.142),
  ('Örnek Oto Servis','Oto Servis','Bursa','Nilüfer','Fethiye',40.224,28.977),
  ('Örnek Kafe Muratpaşa','Kafe','Antalya','Muratpaşa','Fener',36.859,30.755)
) as v(name, sector, il, ilce, mahalle, lat, lng)
where not exists (select 1 from public.businesses b where b.name = v.name);
