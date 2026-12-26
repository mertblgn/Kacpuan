"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type FormEvent } from "react";
import { geocode } from "@/lib/geo";
import { getNeighbourhoods } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";
import { createClient } from "@/lib/supabase";

const LocationPicker = dynamic(() => import("@/components/admin/LocationPicker"), { ssr: false });

export type ExistingBusiness = { id: string; name: string; address: string; mahalle: string; lat: number; lng: number };
type Props = {
  userId: string; il: string; ilce: string; business: ExistingBusiness | null; initialName: string;
  onDone: () => void; onCancel: () => void;
};

export default function ClaimForm({ userId, il, ilce, business, initialName, onDone, onCancel }: Props) {
  const [f, setF] = useState({
    name: business?.name ?? initialName, sector: "", mahalle: business?.mahalle ?? "",
    address: business?.address ?? "", full_name: "", email: "", phone: "", tax_no: "",
  });
  const [point, setPoint] = useState({ lat: business?.lat ?? 39, lng: business?.lng ?? 35 });
  const [placed, setPlaced] = useState(!!business);
  const [mapKey, setMapKey] = useState(0);
  const [hoods, setHoods] = useState<string[]>([]);
  const [levha, setLevha] = useState<File | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const move = (lat: number, lng: number) => {
    setPoint({ lat, lng });
    setMapKey((k) => k + 1);
  };

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setF((v) => ({ ...v, email: v.email || (data.user?.email ?? "") })));
    getNeighbourhoods(il, ilce).then(setHoods);
    if (business) return;
    // Yeni işletmede haritayı seçilen ilçeye getir
    geocode(`${ilce}, ${il}`).then((b) => b && move((b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2)).catch(() => {});
  }, [il, ilce, business]);

  function locate() {
    navigator.geolocation.getCurrentPosition(
      (p) => { move(p.coords.latitude, p.coords.longitude); setPlaced(true); },
      () => setError("Konum alınamadı. Haritada işletmenizin yerine dokunun."),
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!levha || !photo) return setError("Vergi levhası ve tanıtım fotoğrafını seçin.");
    if (levha.size > 5 * 1024 * 1024 || photo.size > 5 * 1024 * 1024) return setError("Her dosya en çok 5 MB olabilir.");
    if (!placed) return setError("İşletmenizin yerini haritada işaretleyin.");
    setBusy(true);
    setError("");
    const db = createClient();
    const pathFor = (file: File) => `${userId}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase()}`;
    const files = [{ path: pathFor(levha), file: levha }, { path: pathFor(photo), file: photo }];
    const uploaded: string[] = [];
    let problem = "";
    for (const { path, file } of files) {
      const { error } = await db.storage.from("levhalar").upload(path, file);
      if (error) { problem = `Dosya yüklenemedi: ${error.message}`; break; }
      uploaded.push(path);
    }
    if (!problem) {
      const { error } = await db.rpc("submit_application", {
        p: { ...f, ...point, business_id: business?.id ?? null, il, ilce, file_path: files[0].path, photo_path: files[1].path },
      });
      if (error) problem = error.code === "23505" ? "Bu işletme için başvurunuz zaten var." : error.message;
    }
    setBusy(false);
    if (!problem) return onDone();
    if (uploaded.length) await db.storage.from("levhalar").remove(uploaded);
    setError(problem);
  }

  const input = (key: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm">{label}
      <input className="field mt-1" required value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...props} />
    </label>
  );

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h2 className="font-semibold">{business ? `${business.name}: sahiplenme başvurusu` : "İşletmemi ekle"}</h2>
      <p className="text-sm text-ink/70">{ilce}/{il}</p>

      {input("name", "İşletme adı", { minLength: 2, maxLength: 80, readOnly: !!business })}
      {!business && (
        <label className="block text-sm">Sektör
          <select className="field mt-1" required value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })}>
            <option value="">Seçin</option>{SECTORS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      )}
      {input("mahalle", "Mahalle", { list: "hoods", maxLength: 80 })}
      <datalist id="hoods">{hoods.map((h) => <option key={h} value={h} />)}</datalist>
      {input("address", "Adres", { minLength: 5, maxLength: 200 })}

      <div className="space-y-2">
        <p className="text-sm">Konum: haritada işletmenizin yerine dokunun.</p>
        <button type="button" className="btn-alt w-full" onClick={locate}>Şu an dükkandayım, konumumu kullan</button>
        <LocationPicker key={mapKey} lat={point.lat} lng={point.lng} onChange={(lat, lng) => { setPoint({ lat, lng }); setPlaced(true); }} />
      </div>

      <label className="block text-sm">Tanıtım fotoğrafı (JPG veya PNG)
        <input type="file" required accept=".jpg,.jpeg,.png" className="mt-1 block w-full" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
      </label>

      {input("full_name", "Adınız soyadınız", { autoComplete: "name", minLength: 5, maxLength: 80 })}
      {input("email", "E-posta", { type: "email", autoComplete: "email" })}
      {input("phone", "Telefon", { type: "tel", autoComplete: "tel", pattern: "[0-9 +()]{10,20}", placeholder: "05xx xxx xx xx" })}
      {input("tax_no", "Vergi numarası (şahıs şirketinde T.C. kimlik no)", { inputMode: "numeric", pattern: "[0-9]{10,11}", maxLength: 11 })}

      <label className="block text-sm">Vergi levhası (PDF, JPG veya PNG)
        <input type="file" required accept=".pdf,.jpg,.jpeg,.png" className="mt-1 block w-full" onChange={(e) => setLevha(e.target.files?.[0] ?? null)} />
      </label>

      <label className="flex gap-2 text-sm">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        Bilgilerimin sahiplik doğrulaması için işlenmesini ve saklanmasını onaylıyorum.
      </label>

      {error && <p role="alert" className="rounded-lg border border-red-400 bg-red-500/10 p-2 text-sm">{error}</p>}
      <button className="btn w-full" disabled={busy}>{busy ? "Gönderiliyor…" : "Başvuruyu gönder"}</button>
      <button type="button" className="w-full text-sm underline" onClick={onCancel}>Vazgeç</button>
    </form>
  );
}
