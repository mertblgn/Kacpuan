"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Item = { id: number; file_path: string; username: string; business: string; status: string; business_id: string };
const STATUS: Record<string, string> = { pending: "Bekliyor", approved: "Onaylı", rejected: "Reddedildi" };

export default function Claims() {
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("admin_claims");
    if (error) return setMessage(error.message);
    setItems(data as Item[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function openFile(path: string) {
    const { data, error } = await createClient().storage.from("levhalar").createSignedUrl(path, 600);
    if (error) return setMessage(error.message);
    window.location.assign(data.signedUrl);
  }

  async function decide(id: number, approve: boolean) {
    if (!window.confirm(approve ? "Onaylansın mı?" : "Reddedilsin mi?")) return;
    const { error } = await createClient().rpc("admin_decide_claim", { p_id: id, p_approve: approve });
    if (error) return setMessage(error.code === "23505" ? "Bu işletmenin onaylı bir sahibi var." : error.message);
    await load();
  }

  async function removeAd(businessId: string) {
    if (!window.confirm("Görsel ve reklam metni kaldırılsın mı?")) return;
    const db = createClient();
    const { data } = await db.from("business_ads").delete().eq("business_id", businessId).select();
    if (data?.[0]?.image_path) await db.storage.from("gorseller").remove([data[0].image_path]);
    setMessage(data?.length ? "Kaldırıldı." : "Kaldırılacak içerik yok.");
  }

  return (
    <section className="space-y-3 text-sm">
      {message && <p role="alert">{message}</p>}
      {!items.length && <p>Başvuru yok.</p>}
      {items.map((x) => (
        <div key={x.id} className="card space-y-2">
          <p><b>{x.business}</b> ({x.username}): {STATUS[x.status]}</p>
          <button type="button" className="underline" onClick={() => void openFile(x.file_path)}>Vergi levhasını aç</button>
          <div className="flex gap-2">
            {x.status === "pending" && (
              <>
                <button type="button" className="btn" onClick={() => void decide(x.id, true)}>Onayla</button>
                <button type="button" className="btn-alt" onClick={() => void decide(x.id, false)}>Reddet</button>
              </>
            )}
            {x.status === "approved" && <button type="button" className="btn-alt" onClick={() => void removeAd(x.business_id)}>Reklamı kaldır</button>}
          </div>
        </div>
      ))}
    </section>
  );
}
