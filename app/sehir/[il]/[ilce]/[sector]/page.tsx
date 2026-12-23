import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { fromSlug, toSlug } from "@/lib/seo-slug";

type Params = { il: string; ilce: string; sector: string };

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { il, ilce, sector } = await params;
  const ilAdi = fromSlug(il);
  const ilceAdi = fromSlug(ilce);
  const sektorAdi = fromSlug(sector);

  return {
    title: `${ilceAdi} ${sektorAdi} Puanları | Kaç Puan`,
    description: `${ilAdi} ${ilceAdi} bölgesindeki ${sektorAdi} işletmelerini puan ve konumlarına göre incele.`,
    alternates: {
      canonical: `https://kacpuan.com.tr/sehir/${toSlug(il)}/${toSlug(ilce)}/${toSlug(sector)}`,
    },
  };
}

async function SehirIlceSektorContent({
  params,
}: {
  params: Promise<Params>;
}) {
  const { il, ilce, sector } = await params;
  const ilAdi = fromSlug(il);
  const ilceAdi = fromSlug(ilce);
  const sektorAdi = fromSlug(sector);

  const supabase = getSupabaseClient();
  if (!supabase) {
    return (
      <main className="mx-auto max-w-5xl p-6 text-white">
        <h1 className="text-2xl font-bold">
          {ilceAdi} {sektorAdi} İşletmeleri
        </h1>
        <p className="mt-2 text-sm opacity-80">Veritabanı bağlantısı yapılandırılmamış.</p>
      </main>
    );
  }

  const { data, count } = await supabase
    .from("businesses")
    .select("id,name,mahalle,address,avg_rating", { count: "exact" })
    .eq("is_active", true)
    .ilike("il", ilAdi)
    .ilike("ilce", ilceAdi)
    .ilike("sector", sektorAdi)
    .order("avg_rating", { ascending: false, nullsFirst: false })
    .limit(50);

  if (!data) notFound();

  const toplam = count ?? data.length;
  const azKayit = toplam < 5;

  return (
    <main className="mx-auto max-w-5xl p-6 text-white">
      {azKayit && <meta name="robots" content="noindex,follow" />}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {ilceAdi} {sektorAdi} İşletmeleri ({toplam})
          </h1>
          <p className="text-sm opacity-80">
            {ilAdi} / {ilceAdi} bölgesindeki aktif {sektorAdi} listesi.
          </p>
        </div>

        <Link
          href="/"
          className="rounded bg-cyan-600 px-4 py-2 text-sm font-medium text-white"
        >
          Haritada Aç
        </Link>
      </div>

      {data.length === 0 ? (
        <p className="rounded border border-white/15 p-4 text-sm">
          Bu kategoride henüz kayıt bulunamadı.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((b) => (
            <div key={b.id} className="rounded border border-white/15 p-4">
              <div className="font-semibold">{b.name}</div>
              <div className="text-xs opacity-75">
                {[b.mahalle, b.address].filter(Boolean).join(" • ")}
              </div>
              <div className="mt-2 text-sm">
                Puan: {typeof b.avg_rating === "number" ? b.avg_rating.toFixed(1) : "Yeni"}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export default function SehirIlceSektorPage({
  params,
}: {
  params: Promise<Params>;
}) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-5xl p-6 text-white">
          <div className="text-sm opacity-80">İşletmeler yükleniyor...</div>
        </main>
      }
    >
      <SehirIlceSektorContent params={params} />
    </Suspense>
  );
}