"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import OwnerAdForm from "@/components/OwnerAdForm";
import { getDistricts, getProvinces } from "@/lib/locations";
import { createClient } from "@/lib/supabase";

const LocationPicker = dynamic(() => import("@/components/admin/LocationPicker"), { ssr: false });
type Claim = { id: number; status: string; business_id: string; name: string; mahalle: string; address: string; lat: number; lng: number };
type Found = { id: string; name: string; address: string };
const STATUS: Record<string, string> = { pending: "Onay bekliyor", approved: "Onaylandı", rejected: "Reddedildi" };

export default function Page() {
  const [userId, setUserId] = useState("");
  const [claims, setClaims] = useState<Claim[]>([]);
  const [il, setIl] = useState("");
  const [ilce, setIlce] = useState("");
  const [name, setName] = useState("");
  const [provinces, setProvinces] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [found, setFound] = useState<Found[]>([]);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("my_claims");
    if (error) return setMessage(error.message);
    setClaims((data ?? []) as Claim[]);
  }, []);

  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? "");
      if (data.session) void load();
    });
    getProvinces().then(setProvinces);
  }, [load]);
  useEffect(() => { getDistricts(il).then(setDistricts); }, [il]);

  async function search() {
    const { data, error } = await createClient().from("business_map").select("id,name,address")
      .eq("il", il).eq("ilce", ilce).ilike("name", `%${name.replace(/[\\%_]/g, "")}%`).limit(10);
    setFound((data ?? []) as Found[]);
    setMessage(error?.message ?? (data?.length ? "" : "İşletme bulunamadı."));
  }

  async function claim(businessId: string, file?: File) {
    if (!file) return;
    setMessage("Gönderiliyor…");
    const db = createClient();
    const path = `${userId}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase()}`;
    const upload = await db.storage.from("levhalar").upload(path, file);
    if (upload.error) return setMessage(`Dosya yüklenemedi: ${upload.error.message}`);
    const { error } = await db.from("claims").insert({ business_id: businessId, file_path: path });
    if (error) {
      await db.storage.from("levhalar").remove([path]);
      return setMessage(error.code === "23505" ? "Bu işletme için başvurunuz zaten var." : error.message);
    }
    setFound([]);
    setMessage("Başvurunuz alındı.");
    await load();
  }

  async function save(c: Claim) {
    const { error } = await createClient().rpc("owner_update", {
      p_business: c.business_id, p_mahalle: c.mahalle ?? "", p_address: c.address ?? "", p_lat: c.lat, p_lng: c.lng,
    });
    setMessage(error?.message ?? "Kaydedildi.");
  }

  const edit = (id: number, patch: Partial<Claim>) => setClaims((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <main className="mx-auto max-w-2xl space-y-3 p-4 text-sm">
      <Link href="/" className="underline">Siteye dön</Link>
      <h1 className="text-xl font-extrabold">İşletmem</h1>
      {message && <p role="status" className="card">{message}</p>}
      {!userId ? <p>Devam etmek için ana sayfadan giriş yapın.</p> : (
        <>
          {claims.map((c) => (
            <div key={c.id} className="card space-y-2">
              <p className="font-semibold">{c.name}: {STATUS[c.status]}</p>
              {c.status === "approved" && (
                <>
                  <input className="field" aria-label="Mahalle" placeholder="Mahalle" value={c.mahalle ?? ""} onChange={(e) => edit(c.id, { mahalle: e.target.value })} />
                  <input className="field" aria-label="Adres" placeholder="Adres" value={c.address ?? ""} onChange={(e) => edit(c.id, { address: e.target.value })} />
                  <LocationPicker lat={c.lat} lng={c.lng} onChange={(lat, lng) => edit(c.id, { lat, lng })} />
                  <button type="button" className="btn" onClick={() => void save(c)}>Adres ve konumu kaydet</button>
                  <OwnerAdForm businessId={c.business_id} />
                </>
              )}
            </div>
          ))}
          <h2 className="font-semibold">İşletmeni bul ve vergi levhanı yükle</h2>
          <select className="field" aria-label="İl" value={il} onChange={(e) => { setIl(e.target.value); setIlce(""); }}>
            <option value="">İl</option>{provinces.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select className="field" aria-label="İlçe" value={ilce} onChange={(e) => setIlce(e.target.value)}>
            <option value="">İlçe</option>{districts.map((x) => <option key={x}>{x}</option>)}
          </select>
          <input className="field" aria-label="İşletme adı" placeholder="İşletme adı" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn" disabled={!ilce || name.length < 2} onClick={search}>Ara</button>
          <p>Levha PDF, JPG veya PNG olmalı (en çok 5 MB). Başvurunuzla birlikte sistemde saklanır.</p>
          {found.map((b) => (
            <label key={b.id} className="card block">
              <b>{b.name}</b> {b.address}
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="mt-2 block" onChange={(e) => void claim(b.id, e.target.files?.[0])} />
            </label>
          ))}
        </>
      )}
    </main>
  );
}
