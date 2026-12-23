import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getDistricts, getProvinces } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";

type Props = { params: Promise<{ il: string; ilce: string; sector: string }> };

const slug = (s: string) =>
  s.toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => "cgiosu"["çğıöşü".indexOf(c)])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Adresteki yazımı gerçek adlara çevirir
const resolve = cache(async (il: string, ilce: string, sector: string) => {
  const ilAdi = (await getProvinces()).find((x) => slug(x) === il);
  if (!ilAdi) return null;
  const ilceAdi = (await getDistricts(ilAdi)).find((x) => slug(x) === ilce);
  const sektorAdi = SECTORS.find((x) => slug(x) === sector);
  return ilceAdi && sektorAdi ? { ilAdi, ilceAdi, sektorAdi } : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { il, ilce, sector } = await params;
  const names = await resolve(il, ilce, sector);
  if (!names) return { title: "Sayfa bulunamadı | Kaç Puan" };
  return {
    title: `${names.ilceAdi} ${names.sektorAdi} Puanları | Kaç Puan`,
    description: `${names.ilAdi} ${names.ilceAdi} bölgesindeki ${names.sektorAdi} işletmelerini puan ve konumlarına göre incele.`,
    alternates: { canonical: `https://kacpuan.com.tr/sehir/${il}/${ilce}/${sector}` },
  };
}

async function Content({ params }: Props) {
  const { il, ilce, sector } = await params;
  const names = await resolve(il, ilce, sector);
  if (!names) notFound();
  const { ilAdi, ilceAdi, sektorAdi } = names;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!,
  );
  const { data, count, error } = await supabase
    .from("business_map")
    .select("id,name,mahalle,address,avg_rating", { count: "exact" })
    .eq("il", ilAdi)
    .eq("ilce", ilceAdi)
    .eq("sector", sektorAdi)
    .order("avg_rating", { ascending: false, nullsFirst: false })
    .order("name")
    .limit(50);

  if (error) {
    console.error("sehir sayfasi:", error.message);
    return <main className="mx-auto max-w-5xl p-6">Liste şu an alınamadı. Biraz sonra tekrar deneyin.</main>;
  }
  const total = count ?? data.length;

  return (
    <main className="mx-auto max-w-5xl p-6">
      {total < 5 && <meta name="robots" content="noindex,follow" />}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{ilceAdi} {sektorAdi} İşletmeleri ({total})</h1>
          <p className="text-sm opacity-80">
            {ilAdi} / {ilceAdi}{total > 50 && " (ilk 50 işletme gösteriliyor)"}
          </p>
        </div>
        <Link href="/" className="btn">Haritada Aç</Link>
      </div>
      {!data.length && <p className="card text-sm">Bu kategoride henüz kayıt yok.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((b) => (
          <div key={b.id} className="card">
            <p className="font-semibold">{b.name}</p>
            <p className="text-xs opacity-75">{[b.mahalle, b.address].filter(Boolean).join(" • ")}</p>
            <p className="mt-2 text-sm">
              {b.avg_rating === null ? "Yeni" : `★ ${Number(b.avg_rating).toFixed(1)}/5`}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl p-6">İşletmeler yükleniyor…</main>}>
      <Content params={params} />
    </Suspense>
  );
}