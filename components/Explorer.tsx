"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { distanceKm, geocode, reverse, type Bounds, type LatLng } from "@/lib/geo";
import { getDistricts, getNeighbourhoods, getProvinces, match } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";
import { sectorStyle } from "@/lib/sectorStyle";
import { SITE_NAME } from "@/lib/site";
import { createClient } from "@/lib/supabase";
import type { Business } from "@/lib/types";
import Announcements from "./Announcements";
import AuthModal from "./AuthModal";
import BusinessDrawer from "./BusinessDrawer";
import Explore from "./Explore";
import Footer from "./Footer";
import type { Cluster, MapView } from "./Map";
import ThemeToggle from "./ThemeToggle";
import InstallButton from "./InstallButton";

const Map = dynamic(() => import("./Map"), { ssr: false, loading: () => <p className="p-4">Harita yükleniyor…</p> });

const FIELDS = [["sector", "Sektör"], ["il", "İl"], ["ilce", "İlçe"], ["mahalle", "Mahalle"]] as const;
type Key = (typeof FIELDS)[number][0];
type Filter = Record<Key, string>;
const EMPTY: Filter = { sector: "", il: "", ilce: "", mahalle: "" };
const TURKEY: Bounds = [[35.8, 25.6], [42.2, 44.9]];
const RADIUS_KM = 2;
const LIST_ZOOM = 13; // bu yakınlıktan sonra tek tek işletmeler gelir

export default function Explorer() {
  const [items, setItems] = useState<Business[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [view, setView] = useState<MapView | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>(EMPTY);
  const [lists, setLists] = useState({ il: [] as string[], ilce: [] as string[], mahalle: [] as string[] });
  const [point, setPoint] = useState<LatLng | null>(null);
  const [camera, setCamera] = useState<Bounds | null>(null);
  const [status, setStatus] = useState("");
  const request = useRef(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selected, setSelected] = useState<Business | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const [login, setLogin] = useState(false);
  const [authError, setAuthError] = useState("");
  const [loadError, setLoadError] = useState("");

  // Harita her hareket ettiğinde yalnızca görünen bölgeyi getirir
  useEffect(() => {
    if (!view) return;
    let live = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      const db = createClient();
      if (view.zoom >= LIST_ZOOM) {
        let query = db.from("business_map").select("*")
          .gte("lat", view.s).lte("lat", view.n).gte("lng", view.w).lte("lng", view.e);
        if (filter.sector) query = query.eq("sector", filter.sector);
        const { data, error } = await query.order("id").limit(500);
        if (!live) return;
        setLoadError(error?.message ?? "");
        setClusters([]);
        setItems((data ?? []) as Business[]);
      } else {
        const { data, error } = await db.rpc("map_clusters", {
          p_s: view.s, p_w: view.w, p_n: view.n, p_e: view.e, p_cell: 90 / 2 ** view.zoom,
          p_sector: filter.sector, p_il: filter.il, p_ilce: filter.ilce,
        });
        if (!live) return;
        setLoadError(error?.message ?? "");
        setItems([]);
        setClusters((data ?? []) as Cluster[]);
      }
      setLoading(false);
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [view, filter.sector, filter.il, filter.ilce]);

  useEffect(() => {
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUserId(session?.user.id ?? null);
      if (session) setLogin(false);
      else setOnboarding(false);
      if (event === "INITIAL_SESSION" && !session && window.location.search.includes("giris=hata")) {
        setAuthError("Bağlantı geçersiz veya süresi dolmuş. Yeni bağlantı isteyin.");
        setLogin(true);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    supabase.rpc("has_accepted_terms").then(({ data, error }) => setOnboarding(!error && data === false));
    supabase.rpc("is_admin").then(({ data }) => setIsAdmin(data === true));
    supabase.rpc("my_restriction").then(({ data }) => {
      if (typeof data === "string" && data.includes("engellendi")) {
        setStatus(data);
        void supabase.auth.signOut();
      }
    });
  }, [userId]);

  useEffect(() => {
    getProvinces().then((il) => setLists((l) => ({ ...l, il })));
  }, []);

  useEffect(() => {
    let live = true;
    getDistricts(filter.il).then((ilce) => live && setLists((l) => ({ ...l, ilce })));
    return () => { live = false; };
  }, [filter.il]);

  useEffect(() => {
    let live = true;
    getNeighbourhoods(filter.il, filter.ilce).then((mahalle) => live && setLists((l) => ({ ...l, mahalle })));
    return () => { live = false; };
  }, [filter.il, filter.ilce]);

  const options: Record<Key, string[]> = { sector: SECTORS, ...lists };

  const visible = useMemo(() => {
    if (!point) return items;
    return items
      .filter((b) => distanceKm(point, b) <= RADIUS_KM)
      .sort((a, b) => distanceKm(point, a) - distanceKm(point, b));
  }, [items, point]);

  const [area, setArea] = useState<Business[] | null>(null);
  const [shown, setShown] = useState(30);
  const byArea = !point && !!filter.ilce;

  useEffect(() => {
    setArea(null);
    setShown(30);
    if (!byArea) return;
    let live = true;
    let query = createClient().from("business_map").select("*").eq("il", filter.il).eq("ilce", filter.ilce);
    if (filter.sector) query = query.eq("sector", filter.sector);
    const mahalle = filter.mahalle.replace(/["\\%]/g, "");
    if (mahalle) query = query.or(`mahalle.ilike."%${mahalle}%",address.ilike."%${mahalle}%"`);
    query.order("avg_rating", { ascending: false, nullsFirst: false })
      .order("review_count", { ascending: false }).order("name").limit(1000)
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setStatus(`Liste alınamadı: ${error.message}`);
        setArea((data ?? []) as Business[]);
      });
    return () => { live = false; };
  }, [byArea, filter.il, filter.ilce, filter.sector, filter.mahalle]);

  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<Business[] | null>(null);

  useEffect(() => {
    setHits(null);
    setShown(30);
    if (!term) return;
    let live = true;
    let q = createClient().from("business_map").select("*").ilike("name", `%${term.replace(/[\\%_]/g, "\\$&")}%`);
    if (filter.il) q = q.eq("il", filter.il);
    if (filter.ilce) q = q.eq("ilce", filter.ilce);
    if (filter.sector) q = q.eq("sector", filter.sector);
    q.order("avg_rating", { ascending: false, nullsFirst: false }).order("name").limit(500)
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setStatus(`Arama yapılamadı: ${error.message}`);
        const found = (data ?? []) as Business[];
        setHits(found);
        if (found.length) {
          const lats = found.map((b) => b.lat);
          const lngs = found.map((b) => b.lng);
          setCamera([[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]]);
        }
      });
    return () => { live = false; };
  }, [term, filter.il, filter.ilce, filter.sector]);

  const list = hits ?? (byArea ? area ?? [] : visible);

  const total = clusters.reduce((sum, c) => sum + Number(c.total), 0);
  const zoomedOut = !!view && view.zoom < LIST_ZOOM;

  function showOnMap(b: Business) {
    setSelected(b);
    setCamera([[b.lat, b.lng], [b.lat, b.lng]]);
    document.getElementById("harita")?.scrollIntoView({ behavior: "smooth" });
  }

  async function refreshBusiness(id: string) {
    const { data, error } = await createClient().from("business_map").select("*").eq("id", id).maybeSingle();
    if (error || !data) return setStatus("Harita puanı yenilenemedi. Sayfayı yenileyin.");
    const fresh = data as Business;
    setItems((list) => list.map((b) => (b.id === id ? fresh : b)));
    setHits((a) => a && a.map((b) => (b.id === id ? fresh : b)));
    setArea((a) => a && a.map((b) => (b.id === id ? fresh : b)));
    setSelected((b) => (b?.id === id ? fresh : b));
  }

  async function flyToArea(f: Filter) {
    const id = ++request.current;
    if (!f.il) {
      setStatus("");
      return setCamera([...TURKEY]);
    }
    setStatus("Konuma gidiliyor…");
    const query = [f.mahalle && `${f.mahalle} Mahallesi`, f.ilce, f.il].filter(Boolean).join(", ");
    let bounds: Bounds | null = await geocode(query).catch(() => null);
    if (!bounds && f.ilce) bounds = await geocode([f.ilce, f.il].join(", ")).catch(() => null);
    if (id !== request.current) return;
    if (bounds) setCamera(bounds);
    setStatus(bounds ? "" : "Konum bulunamadı.");
  }

  function choose(key: Key, value: string) {
    const next = { ...filter, [key]: value };
    setSelected(null);
    if (key === "sector") {
      if (value) void createClient().rpc("log_sector", { p_sector: value }).then();
      return setFilter(next);
    }
    if (key === "il") next.ilce = next.mahalle = "";
    if (key === "ilce") next.mahalle = "";
    setFilter(next);
    setPoint(null);
    void flyToArea(next);
  }

  async function pick(p: LatLng) {
    const id = ++request.current;
    setPoint(p);
    setTerm("");
    setSelected(null);
    setFilter((f) => ({ ...EMPTY, sector: f.sector }));
    setStatus("Adres bulunuyor…");
    try {
      const values = Object.values((await reverse(p)).address ?? {});
      const il = match(await getProvinces(), values);
      const ilce = il ? match(await getDistricts(il), values) : "";
      const mahalle = ilce ? match(await getNeighbourhoods(il, ilce), values) : "";
      if (id !== request.current) return;
      setFilter((f) => ({ sector: f.sector, il, ilce, mahalle }));
      setStatus(il ? "" : "Bu nokta için Türkiye adresi bulunamadı.");
    } catch {
      if (id === request.current) setStatus("Adres alınamadı. Yakındaki işletmeler yine listeleniyor.");
    }
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <header className="space-y-2 border-b-4 border-brand bg-surface p-3">
        <div className="flex items-center justify-between">
          <h1 className="flex items-center gap-2 whitespace-nowrap text-lg font-extrabold sm:text-xl">
            <Image src="/logo.png" alt="" width={64} height={64} sizes="64px" priority className="h-12 w-12 rounded-lg object-contain sm:h-16 sm:w-16" />
            <span className="font-serif text-xl italic text-[#d4a017] sm:text-3xl">{SITE_NAME}</span>
          </h1>
          <div className="flex items-center gap-2">
            {userId && isAdmin && <Link href="/admin" className="whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold transition border-ink/15 bg-page hover:border-brand">Panel</Link>}
<InstallButton />            
<ThemeToggle />
            <button className="whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold transition border-ink/15 bg-page hover:border-brand" onClick={() => (userId ? createClient().auth.signOut() : setLogin(true))}>
              {userId ? "Çıkış" : "Giriş"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {FIELDS.map(([key, label]) => (
            <select
              key={key}
              aria-label={label}
              className="field renk-filtre"
              value={filter[key]}
              disabled={(key === "ilce" && !filter.il) || (key === "mahalle" && !filter.ilce)}
              onChange={(e) => choose(key, e.target.value)}
            >
              <option value="">{key === "sector" ? "Tüm sektörler" : label}</option>
              {options[key].map((o) => <option key={o}>{o}</option>)}
            </select>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setStatus(""); setPoint(null); setTerm(query.trim()); }}>
          <input className="field renk-filtre" aria-label="İşletme adı" placeholder="İşletme adı ara (en az 3 harf)" minLength={3} required
            value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="btn">Ara</button>
          {term && <button type="button" className="btn-alt" onClick={() => { setTerm(""); setQuery(""); }}>Temizle</button>}
        </form>
      </header>

      <div id="harita" className="relative isolate mx-auto mt-3 h-[400px] max-h-[58vh] w-[calc(100%-1.5rem)] max-w-5xl shrink-0 overflow-hidden rounded-2xl border-2 border-brand/50 shadow-lg md:h-[500px]">
        <Map
          items={hits ?? visible}
          clusters={hits ? [] : clusters}
          camera={camera}
          point={point}
          radiusKm={RADIUS_KM}
          onPick={pick}
          onSelect={setSelected}
          onView={setView}
        />
      </div>

      <section aria-live="polite" className="mx-auto w-full max-w-5xl space-y-2 p-4 pb-0 text-sm">
        {status && <p>{status}</p>}
        <p>
          {hits ? `“${term}” için ${hits.length} sonuç${hits.length === 500 ? " (ilk 500, il seçerek daraltın)" : ""}.` : byArea ? (area === null ? "Yükleniyor…" : `${filter.ilce}: ${area.length} işletme${area.length === 1000 ? " (ilk 1000)" : ""}, yüksek puanlılar önce.`)
            : loadError ? `İşletmeler alınamadı: ${loadError}`
            : loading ? "Yükleniyor…"
            : zoomedOut ? `Bu görünümde ${total} işletme. Listeyi görmek için yaklaşın.`
            : `${visible.length} işletme${items.length === 500 ? " (ilk 500, daha fazlası için yaklaşın)" : ""}.`}
        </p>
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {list.slice(0, shown).map((b) => (
            <li key={b.id} className="w-60 shrink-0">
              <button
                onClick={() => showOnMap(b)}
                className={`renk-kart flex h-full w-full items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                  selected?.id === b.id
                    ? "border-brand bg-surface ring-2 ring-brand/40"
                    : "border-ink/10 bg-surface hover:border-ink/25"
                }`}
              >
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink/5 text-lg">
                  {sectorStyle(b.sector).emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{b.name}</span>
                  <span className="block truncate text-xs text-ink/70">{[b.sector, b.mahalle].filter(Boolean).join(", ")}</span>
                  <span className="mt-1 block text-xs font-medium">
                    {b.avg_rating === null ? "Yeni" : `★ ${Number(b.avg_rating).toFixed(1)}/5`}
                    {point && ` · ${distanceKm(point, b).toFixed(1)} km`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {list.length > shown && (
          <button type="button" className="btn-alt" onClick={() => setShown(shown + 30)}>Daha fazla göster</button>
        )}
      </section>

      <div className="mx-auto grid w-full max-w-5xl items-start md:grid-cols-2">
        <Explore
          onSector={(s) => { choose("sector", s); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onBusiness={async (id) => {
            const { data } = await createClient().from("business_map").select("*").eq("id", id).maybeSingle();
            if (data) showOnMap(data as Business);
          }}
        />
        <Announcements sector={filter.sector} userId={userId} />
      </div>
      <Footer />

      {selected && (
        <BusinessDrawer
          key={selected.id}
          business={selected}
          userId={userId}
          onSaved={() => void refreshBusiness(selected.id)}
          onLogin={() => setLogin(true)}
          onClose={() => setSelected(null)}
        />
      )}
      {(onboarding || login) && (
        <AuthModal
          key={onboarding ? "onboarding" : "login"}
          mode={onboarding ? "onboarding" : "login"}
          initialError={authError}
          onClose={() => { setLogin(false); setAuthError(""); }}
          onDone={() => setOnboarding(false)}
        />
      )}
    </main>
  );
}