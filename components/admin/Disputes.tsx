"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Row = { id: string; reason: string; status: string; created_at: string; admin_note: string | null; business: string; author: string; rating: number; comment: string | null };

export default function Disputes() {
  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState<Row[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("admin_reports", { p_status: status });
    if (error) return setMessage(error.message);
    setRows(data as Row[]);
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  async function resolve(id: string, accept: boolean) {
    const { error } = await createClient().rpc("admin_resolve_report", { p_id: id, p_accept: accept, p_note: notes[id] ?? "" });
    setMessage(error ? error.message : accept ? "İtiraz kabul edildi, yorum kaldırıldı." : "İtiraz reddedildi.");
    await load();
  }

  return (
    <section className="space-y-3">
      <select className="field" aria-label="İtiraz durumu" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="open">Açık itirazlar</option>
        <option value="resolved">Kabul edilenler</option>
        <option value="rejected">Reddedilenler</option>
      </select>
      {message && <p role="status" className="text-sm">{message}</p>}
      {rows.length === 0 && <p className="text-sm">Bu durumda itiraz yok.</p>}
      {rows.map((r) => (
        <article key={r.id} className="card space-y-2 text-sm">
          <p className="font-semibold">{r.business}: {r.author}, {r.rating}/5</p>
          <p className="break-words">{r.comment ?? "(Yorum metni yok)"}</p>
          <p className="break-words"><b>İtiraz:</b> {r.reason} ({new Date(r.created_at).toLocaleDateString("tr-TR")})</p>
          {r.admin_note && <p><b>Admin notu:</b> {r.admin_note}</p>}
          {r.status === "open" && (
            <>
              <input className="field" placeholder="Admin notu" aria-label="Admin notu" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={() => resolve(r.id, true)}>Kabul et (yorumu kaldır)</button>
                <button className="btn-alt" onClick={() => resolve(r.id, false)}>Reddet</button>
              </div>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
