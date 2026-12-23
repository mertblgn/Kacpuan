"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { boundsOf, distanceKm, geocode, reverse, type Bounds, type LatLng } from "@/lib/geo";
import { getDistricts, getNeighbourhoods, getProvinces, match, merge, norm } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";
import { sectorStyle } from "@/lib/sectorStyle";
import { SITE_NAME } from "@/lib/site";
import { createClient } from "@/lib/supabase";
import type { Business } from "@/lib/types";
import Announcements from "./Announcements";
import AuthModal from "./AuthModal";
import BusinessDrawer from "./BusinessDrawer";
import Footer from "./Footer";
import ThemeToggle from "./ThemeToggle";

const Map = dynamic(() => import("./Map"), { ssr: false, loading: () => <p className="p-4">Harita yükleniyor…</p> });

const FIELDS = [["sector", "Sektör"], ["il", "İl"], ["ilce", "İlçe"], ["mahalle", "Mahalle"]] as const;
type Key = (typeof FIELDS)[number][0];
type Filter = Record<Key, string>;
const EMPTY: Filter = { sector: "", il: "", ilce: "", mahalle: "" };
const TURKEY: Bounds = [[35.8, 25.6], [42.2, 44.9]];
const RADIUS_KM = 2;

const inArea = (b: Business, f: Filter) =>
  (["il", "ilce", "mahalle"] as const).every((k) => !f[k] || norm(b[k] ?? "") === norm(f[k]));

// Tekrarları önce ayıklar; binlerce kayıtta çok daha hızlıdır
const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))];

export default function Explorer() {
  const [all, setAll] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>(EMPTY);
  const [lists, setLists] = useState({ il: [] as string[], ilce: [] as string[], mahalle: [] as string[] });
  const [point, setPoint] = useState<LatLng | null>(null);
  const [camera, setCamera] = useState<Bounds | null>(null);
  const [fallback, setFallback] = useState<"none" | "near" | "all">("none");
  const [status, setStatus] = useState("");
  const request = useRef(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [anchor, setAnchor] = useState<LatLng | null>(null);
  const [selected, setSelected] = useState<Business | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const [login, setLogin] = useState(false);
  const [authError, setAuthError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let live = true;
    const supabase = createClient();
    const page = (from: number) =>
      supabase.from("business_map").select("*", { count: "exact" }).order("id").range(from, from + 999);

    async function loadAll() {
      const first = await page(0);
      if (!live) return;
      if (first.error) {
        console.error("business_map:", first.error.message);
        setLoading(false);
        return setLoadError(first.error.code || first.error.message);
      }
      const list = first.data as Business[];
      setAll(list); // ilk 1000 hemen görünsün

      const starts: number[] = [];
      for (let from = 1000; from < (first.count ?? 0); from += 1000) starts.push(from);
      const rest: Business[] = [];
      for (let i = 0; i < starts.length; i += 5) {
        const results = await Promise.all(starts.slice(i, i + 5).map(page));
        if (!live) return;
        if (results.some((r) => r.error)) {
          setStatus("İşletmelerin bir kısmı alınamadı. Sayfayı yenileyin.");
          break;
        }
        results.forEach((r) => rest.push(...(r.data as Business[])));
      }
      if (rest.length) setAll([...list, ...rest]);
      setLoading(false);
    }
    void loadAll();

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUserId(session?.user.id ?? null);
      if (session) setLogin(false);
      else setOnboarding(false);
      if (event === "INITIAL_SESSION" && !session && window.location.search.includes("giris=hata")) {
        setAuthError("Bağlantı geçersiz veya süresi dolmuş. Yeni bağlantı isteyin.");
        setLogin(true);
      }
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    createClient().rpc("has_accepted_terms").then(({ data, error }) => setOnboarding(!error && data === false));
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

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    supabase.rpc("is_admin").then(({ data }) => setIsAdmin(data === true));
    supabase.rpc("my_restriction").then(({ data }) => {
      if (typeof data === "string" && data.includes("engellendi")) {
        setStatus(data);
        void supabase.auth.signOut();
      }
    });
  }, [userId]);

  const options: Record<Key, string[]> = useMemo(() => ({
    sector: merge(SECTORS, distinct(all.map((b) => b.sector))),
    il: merge(lists.il, distinct(all.map((b) => b.il))),
    ilce: filter.il
      ? merge(lists.ilce, distinct(all.filter((b) => inArea(b, { ...EMPTY, il: filter.il })).map((b) => b.ilce)))
      : [],
    mahalle: filter.ilce
      ? merge(lists.mahalle, distinct(all.filter((b) => inArea(b, { ...EMPTY, il: filter.il, ilce: filter.ilce })).map((b) => b.mahalle)))
      : [],
  }), [all, lists, filter.il, filter.ilce]);

  const { visible, noMatch, origin } = useMemo(() => {
    const origin = point ?? anchor;
    const bySector = all.filter((b) => !filter.sector || norm(b.sector) === norm(filter.sector));
    const byDistance = (list: Business[]) =>
      origin ? [...list].sort((a, b) => distanceKm(origin, a) - distanceKm(origin, b)) : list;
    const local = bySector.filter((b) =>
      point ? distanceKm(point, b) <= RADIUS_KM || (!!filter.mahalle && inArea(b, filter)) : inArea(b, filter));
    const other = fallback === "near" ? byDistance(bySector).slice(0, 5) : fallback === "all" ? bySector : [];
    return { visible: byDistance(local.length ? local : other), noMatch: local.length === 0, origin };
  }, [all, filter, point, anchor, fallback]);

  async function refreshBusiness(id: string) {
    const { data, error } = await createClient().from("business_map").select("*").eq("id", id).maybeSingle();
    if (error || !data) return setStatus("Harita puanı yenilenemedi. Sayfayı yenileyin.");
    const fresh = data as Business;
    setAll((list) => list.map((b) => (b.id === id ? fresh : b)));
    setSelected((b) => (b?.id === id ? fresh : b));
  }

  async function flyToArea(f: Filter) {
    const id = ++request.current;
    setAnchor(null);
    if (!f.il) {
      setStatus("");
      return setCamera([...TURKEY]);
    }
    setStatus("Konuma gidiliyor…");
    const query = [f.mahalle && `${f.mahalle} Mahallesi`, f.ilce, f.il].filter(Boolean).join(", ");
    let bounds: Bounds | null = await geocode(query).catch(() => null);
    if (!bounds) {
      const known = all.filter((b) => inArea(b, f));
      if (known.length) bounds = boundsOf(known);
      else if (f.ilce) bounds = await geocode([f.ilce, f.il].join(", ")).catch(() => null);
    }
    if (id !== request.current) return;
    if (bounds) {
      setCamera(bounds);
      setAnchor({ lat: (bounds[0][0] + bounds[1][0]) / 2, lng: (bounds[0][1] + bounds[1][1]) / 2 });
    }
    setStatus(bounds ? "" : "Konum bulunamadı.");
  }

  function choose(key: Key, value: string) {
    const next = { ...filter, [key]: value };
    setFallback("none");
    setSelected(null);
    if (key === "sector") return setFilter(next);
    if (key === "il") next.ilce = next.mahalle = "";
    if (key === "ilce") next.mahalle = "";
    setFilter(next);
    setPoint(null);
    void flyToArea(next);
  }

  async function pick(p: LatLng) {
    const id = ++request.current;
    setPoint(p);
    setSelected(null);
    setFallback("none");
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

  function widen(mode: "near" | "all") {
    setFallback(mode);
    const pool = all.filter((b) => !filter.sector || norm(b.sector) === norm(filter.sector));
    const list = mode === "near" && origin
      ? [...pool].sort((a, b) => distanceKm(origin, a) - distanceKm(origin, b)).slice(0, 5)
      : pool;
    if (list.length) setCamera(boundsOf(list));
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <header className="space-y-2 border-b-4 border-brand bg-surface p-3">
        <div className="flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-xl font-extrabold">
            <Image src="/logo.png" alt="" width={48} height={48} sizes="48px" priority className="rounded-lg ring-1 ring-navy/15" />
            {SITE_NAME}
          </h1>
          <div className="flex items-center gap-2">
            {userId && isAdmin && <Link href="/admin" className="text-sm font-semibold underline">Panel</Link>}
            <ThemeToggle />
            <button className="text-sm font-semibold underline" onClick={() => (userId ? createClient().auth.signOut() : setLogin(true))}>
              {userId ? "Çıkış yap" : "Giriş yap"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {FIELDS.map(([key, label]) => (
            <select
              key={key}
              aria-label={label}
              className="field"
              value={filter[key]}
              disabled={(key === "ilce" && !filter.il) || (key === "mahalle" && !filter.ilce)}
              onChange={(e) => choose(key, e.target.value)}
            >
              <option value="">{key === "sector" ? "Tüm sektörler" : label}</option>
              {options[key].map((o) => <option key={o}>{o}</option>)}
            </select>
          ))}
        </div>
      </header>

      <div id="harita" className="relative isolate h-[400px] max-h-[58vh] shrink-0 md:h-[500px]">
        <Map
          items={visible}
          camera={camera}
          point={point}
          radiusKm={RADIUS_KM}
          onPick={pick}
          onSelect={setSelected}
        />
      </div>

      <section aria-live="polite" className="mx-auto w-full max-w-5xl space-y-2 p-4 pb-0 text-sm">
        {status && <p>{status}</p>}
        {loadError ? (
          <p>İşletmeler alınamadı ({loadError}). Sayfayı yenileyin.</p>
        ) : noMatch && loading ? (
          <p>İşletmeler yükleniyor…</p>
        ) : noMatch ? (
          <div className="rounded-xl bg-surface p-3">
            <p className="font-semibold">Bu bölgede {filter.sector || "seçiminiz"} için henüz kayıt yok.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {origin && <button className="btn" onClick={() => widen("near")}>En yakınları göster</button>}
              <button className="btn" onClick={() => widen("all")}>Tümünü göster</button>
            </div>
          </div>
        ) : (
          <p>{visible.length} işletme{loading && " (yükleniyor…)"}. Bir noktanın çevresini aramak için haritaya dokunun.</p>
        )}
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {visible.slice(0, 30).map((b) => (
            <li key={b.id} className="w-60 shrink-0">
              <button
                onClick={() => setSelected(b)}
                className={`flex h-full w-full items-start gap-2.5 rounded-xl border p-3 text-left transition ${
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
      </section>

      <Announcements sector={filter.sector} userId={userId} />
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