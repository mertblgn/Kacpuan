"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

export default function OwnerAdForm({ businessId }: { businessId: string }) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    createClient().from("business_ads").select("*").eq("business_id", businessId).maybeSingle()
      .then(({ data }) => { setText(data?.ad_text ?? ""); setImage(data?.image_path ?? null); });
  }, [businessId]);

  async function save() {
    setStatus("Kaydediliyor…");
    const db = createClient();
    let path = image;
    if (file) {
      path = `${businessId}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase()}`;
      const up = await db.storage.from("gorseller").upload(path, file);
      if (up.error) return setStatus(`Görsel yüklenemedi: ${up.error.message}`);
    }
    const { error } = await db.rpc("owner_set_ad", { p_business: businessId, p_image: path, p_text: text });
    if (error) return setStatus(error.message);
    if (file && image) await db.storage.from("gorseller").remove([image]);
    setImage(path);
    setFile(null);
    setStatus("Kaydedildi.");
  }

  return (
    <div className="space-y-2 border-t border-ink/10 pt-2">
      <textarea className="field" rows={3} maxLength={300} aria-label="Reklam metni" placeholder="Reklam metni (en çok 300 karakter)"
        value={text} onChange={(e) => setText(e.target.value)} />
      <label className="block">Görsel (JPG, PNG, WEBP, en çok 2 MB){image && " - yüklü görsel var"}
        <input type="file" accept=".jpg,.jpeg,.png,.webp" className="mt-1 block" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <button type="button" className="btn" onClick={() => void save()}>Görsel ve metni kaydet</button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
