"use client";

import { Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import ClaimForm, { type ExistingBusiness } from "@/components/ClaimForm";
import OwnerAdForm from "@/components/OwnerAdForm";
import ThemeToggle from "@/components/ThemeToggle";
import { getDistricts, getProvinces } from "@/lib/locations";
import { createClient } from "@/lib/supabase";

const LocationPicker = dynamic(() => import("@/components/admin/LocationPicker"), { ssr: false });
type Claim = { id: number; status: string; business_id: string; name: string; mahalle: string; address: string; lat: number; lng: number };

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Onay bekliyor", tone: "bg-sun/30" },
  approved: { label: "Onaylandı", tone: "bg-mint/30" },
  rejected: { label: "Reddedildi", tone: "bg-red-500/20" },
};

// Kendi veritabanı mesajlarımız (P0001) Türkçe; diğer teknik hatalar kullanıcıya gösterilmez
function turkish(error: { code?: string; message: string }) {
  if (error.code === "P0001") return error.message;
  console.error(error);
  return "İşlem şu an tamamlanamadı. Lütfen biraz sonra tekrar deneyin.";
}

export default function Page() {
  const [userId, setUserId] = useState("");
  const [ready, setReady] = useState(false);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [tab, setTab] = useState<"location" | "ad">("location");
  const [adding, setAdding] = useState(false);
  const [il, setIl] = useState("");
  const [ilce, setIlce] = useState("");
  const [name, setName] = useState("");
  const [provinces, setProvinces] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [found, setFound] = useState<ExistingBusiness[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(false);
  const [searched, setSearched] = useState(false);
  const [form, setForm] = useState<{ business: ExistingBusiness | null } | null>(null);
  const [released, setReleased] = useState<number[]>([]);

  const load = useCallback(async () => {
    const db = createClient();
    const [mine, gone] = await Promise.all([db.rpc("my_claims"), db.rpc("my_released_claims")]);
    if (mine.error) return setMessage(turkish(mine.error));
    if (gone.error) console.error(gone.error);
    setReleased((gone.data ?? []) as number[]);
    setClaims((mine.data ?? []) as Claim[]);
  }, []);

  useEffect(() => {
    createClient().auth.getSession().then(async ({ data }) => {
      setUserId(data.session?.user.id ?? "");
      if (data.session) await load();
      setReady(true);
    });
    getProvinces().then(setProvinces);
  }, [load]);
  useEffect(() => { getDistricts(il).then(setDistricts); }, [il]);

  // Giriş yapılınca sayfa yenilenir ve işletmeler yüklenir
  useEffect(() => {
    if (!ready || userId) return;
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      if (session) window.location.reload();
    });
    return () => data.subscription.unsubscribe();
  }, [ready, userId]);

  async function search() {
    const { data, error } = await createClient().from("business_map").select("id,name,address,mahalle,lat,lng")
      .eq("il", il).eq("ilce", ilce).ilike("name", `%${name.replace(/[\\%_]/g, "")}%`).limit(10);
    setFound((data ?? []) as ExistingBusiness[]);
    setSearched(!error);
    setMessage(error ? turkish(error) : "");
  }

  async function applied() {
    setForm(null);
    setAdding(false);
    setSearched(false);
    setFound([]);
    setMessage("Başvurunuz alındı. İncelendikten sonra sonucu burada göreceksiniz.");
    await load();
    window.scrollTo({ top: 0 });
  }

  async function save(c: Claim) {
    const { error } = await createClient().rpc("owner_update", {
      p_business: c.business_id, p_mahalle: c.mahalle ?? "", p_address: c.address ?? "", p_lat: c.lat, p_lng: c.lng,
    });
    setMessage(error ? turkish(error) : "Kaydedildi.");
  }

  async function remove(c: Claim) {
    const question = `${c.name} kaydı ve yüklediğiniz levha silinsin mi?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    const db = createClient();
    const { data: app } = await db.from("claim_applications").select("photo_path").eq("claim_id", c.id).maybeSingle();
    const { data: path, error } = await db.rpc("delete_my_claim", { p_claim: c.id });
    if (error) setMessage(turkish(error));
    else {
      const paths = [path as string | null, app?.photo_path].filter(Boolean) as string[];
      const file = paths.length ? await db.storage.from("levhalar").remove(paths) : null;
      setMessage(file && (file.error || !file.data.length)
        ? "Başvuru silindi ancak dosya silinemedi. Lütfen bize bildirin."
        : "Kayıt silindi.");
      await load();
    }
    setBusy(false);
  }

  async function release(c: Claim) {
    if (!window.confirm(`${c.name} için sahipliği bırakmak istiyor musunuz? İşletme ve yorumları sitede kalır.`)) return;
    setBusy(true);
    const { error } = await createClient().rpc("release_claim", { p_claim: c.id });
    setMessage(error ? turkish(error) : "Sahiplik bırakıldı. İsterseniz kaydı “Sil” ile kaldırabilirsiniz.");
    if (!error) await load();
    setBusy(false);
  }

  async function reportClosed(c: Claim) {
    if (!window.confirm(`${c.name} kapandı olarak bildirilsin mi? Onaydan sonra haritadan kaldırılır.`)) return;
    const { error } = await createClient().rpc("report_closed", { p_business: c.business_id });
    setMessage(error ? turkish(error) : "Kapanış bildiriminiz alındı. İncelendikten sonra işletme kaldırılacak.");
  }

  const edit = (id: number, patch: Partial<Claim>) => setClaims((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const tabClass = (t: typeof tab) => `flex-1 rounded-lg py-2 font-semibold ${tab === t ? "bg-brand text-navy" : "bg-page"}`;

  return (
    <main className="relative isolate mx-auto min-h-dvh max-w-xl space-y-4 p-4 text-base">
      {/* Arka plan logosu: tıklamaları engellemez */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/isletmem-logo.webp" alt="" aria-hidden="true"
        className="pointer-events-none fixed left-1/2 top-1/2 -z-10 h-[95dvh] w-auto max-w-none -translate-x-1/2 -translate-y-1/2 opacity-20" />
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">İşletmem</h1>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="text-sm underline">Siteye dön</a>
        </div>
      </header>
      {message && <p role="status" className="card">{message}</p>}

      {!ready ? <p>Yükleniyor…</p> : !userId ? (
        <section className="card space-y-3">
          <p>İşletmenizi sahiplenmek için e-postanızla giriş yapın.</p>
          <button type="button" className="btn w-full" onClick={() => setLogin(true)}>Giriş yap</button>
          {login && <AuthModal mode="login" onClose={() => setLogin(false)} onDone={() => setLogin(false)} />}
        </section>
      ) : (
        <>
          {claims.length === 0 && <p className="text-ink/70">Henüz bir işletme başvurunuz yok.</p>}
          {claims.map((c) => {
            const open = openId === c.id;
            const isReleased = released.includes(c.id);
            const status = isReleased ? { label: "Bırakıldı", tone: "bg-ink/10" } : STATUS[c.status] ?? { label: c.status, tone: "bg-page" };
            return (
              <section key={c.id} className="card">
                <div className="flex items-center gap-2">
                <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  onClick={() => { setOpenId(open ? null : c.id); setTab("location"); setMessage(""); }}>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="block truncate text-sm text-ink/70">{c.address}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${status.tone}`}>{status.label}</span>
                </button>
                {c.status !== "approved" && (
                  <button type="button" disabled={busy} onClick={() => void remove(c)} aria-label={`${c.name} kaydını sil`}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-red-500/50 px-2 py-1 text-sm font-semibold text-red-500 disabled:opacity-50">
                    <Trash2 size={16} /> Sil
                  </button>
                )}
                </div>

                {!isReleased && (
                  <div className="mt-2">
                    <div aria-hidden="true" className="flex gap-1">
                      <span className="h-1.5 flex-1 rounded-full bg-mint" />
                      <span className={`h-1.5 flex-1 rounded-full ${c.status === "pending" ? "bg-sun" : "bg-mint"}`} />
                      <span className={`h-1.5 flex-1 rounded-full ${c.status === "approved" ? "bg-mint" : c.status === "rejected" ? "bg-red-500" : "bg-ink/15"}`} />
                    </div>
                    <p className="mt-1 text-xs text-ink/70">
                      {c.status === "pending" ? "1. Alındı ✓  2. İnceleniyor  3. Sonuç bekleniyor"
                        : c.status === "approved" ? "Başvurunuz onaylandı. İşletmenizi yönetebilirsiniz."
                        : "Başvurunuz reddedildi. Silip yeniden başvurabilirsiniz."}
                    </p>
                  </div>
                )}

                {open && (
                  <div className="mt-3 space-y-3 border-t border-ink/10 pt-3">
                    {c.status === "approved" && (
                      <>
                        <div className="flex gap-2 text-sm">
                          <button type="button" className={tabClass("location")} onClick={() => setTab("location")}>Adres ve konum</button>
                          <button type="button" className={tabClass("ad")} onClick={() => setTab("ad")}>Reklam</button>
                        </div>
                        {tab === "location" && (
                          <div className="space-y-2">
                            <label className="block text-sm">Mahalle
                              <input className="field mt-1" value={c.mahalle ?? ""} onChange={(e) => edit(c.id, { mahalle: e.target.value })} />
                            </label>
                            <label className="block text-sm">Adres
                              <input className="field mt-1" value={c.address ?? ""} onChange={(e) => edit(c.id, { address: e.target.value })} />
                            </label>
                            <LocationPicker lat={c.lat} lng={c.lng} onChange={(lat, lng) => edit(c.id, { lat, lng })} />
                            <button type="button" className="btn w-full" onClick={() => void save(c)}>Kaydet</button>
                          </div>
                        )}
                        <div hidden={tab !== "ad"}><OwnerAdForm businessId={c.business_id} /></div>
                      </>
                    )}
                    {c.status === "pending" && <p className="text-sm">Başvurunuz inceleniyor.</p>}
                    {c.status === "rejected" && isReleased && <p className="text-sm">Sahipliği bıraktınız. “Sil” ile kaydı kaldırabilirsiniz.</p>}
                    {c.status === "rejected" && !isReleased && <p className="text-sm">Başvurunuz onaylanmadı. “Sil” ile kaldırıp yeniden başvurabilirsiniz.</p>}

                    <div className="flex flex-wrap justify-end gap-4 pt-1 text-sm">
                      {c.status === "approved" && <button type="button" className="underline" onClick={() => void reportClosed(c)}>İşletmem kapandı</button>}
                      {c.status === "approved" && <button type="button" disabled={busy} className="font-semibold text-red-500 underline disabled:opacity-50" onClick={() => void release(c)}>Sahipliği bırak</button>}
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          {form ? (
            <ClaimForm userId={userId} il={il} ilce={ilce} business={form.business} initialName={name}
              onDone={() => void applied()} onCancel={() => setForm(null)} />
          ) : !adding ? (
            <button type="button" className="btn w-full" onClick={() => setAdding(true)}>+ İşletme ekle</button>
          ) : (
            <section className="card space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">İşletmeni bul</h2>
                <button type="button" className="text-sm underline" onClick={() => { setAdding(false); setFound([]); setSearched(false); }}>Kapat</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select className="field" aria-label="İl" value={il} onChange={(e) => { setIl(e.target.value); setIlce(""); setFound([]); setSearched(false); }}>
                  <option value="">İl</option>{provinces.map((x) => <option key={x}>{x}</option>)}
                </select>
                <select className="field" aria-label="İlçe" value={ilce} onChange={(e) => { setIlce(e.target.value); setFound([]); setSearched(false); }}>
                  <option value="">İlçe</option>{districts.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <input className="field" aria-label="İşletme adı" placeholder="İşletme adı" value={name} onChange={(e) => setName(e.target.value)} />
              <button type="button" className="btn w-full" disabled={!ilce || name.length < 2} onClick={search}>Ara</button>
              <p className="text-sm text-ink/70">İşletmenizi arayın; listede yoksa kendiniz ekleyin.</p>
              {found.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-ink/15 p-3 text-sm">
                  <span className="min-w-0"><b className="block">{b.name}</b>{b.address}</span>
                  <button type="button" className="btn shrink-0" onClick={() => setForm({ business: b })}>Sahiplen</button>
                </div>
              ))}
              {searched && (
                <div className="space-y-2 pt-1 text-center">
                  <p className="text-sm">{found.length ? "Aradığınız işletme listede yok mu?" : "İşletme bulunamadı."}</p>
                  <button type="button" className="btn w-full" onClick={() => setForm({ business: null })}>İşletmemi ekle</button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
