"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SECTORS } from "@/lib/sectors";
import { createClient } from "@/lib/supabase";

type Item = { id: number; title: string; body: string; audience: string; sector: string | null };
const EMPTY = { title: "", body: "", audience: "all", username: "", sector: SECTORS[0] };

export default function AnnouncementsAdmin() {
  const [form, setForm] = useState(EMPTY);
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().from("announcements").select("*").order("created_at", { ascending: false });
    if (error) return setStatus(error.message);
    setItems(data as Item[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const { error } = await createClient().rpc("admin_announce", {
      p_title: form.title, p_body: form.body, p_audience: form.audience,
      p_username: form.username, p_sector: form.sector,
    });
    if (error) return setStatus(error.message);
    setForm(EMPTY);
    setStatus("Duyuru yayınlandı.");
    await load();
  }

  async function remove(id: number) {
    if (!window.confirm("Duyuru silinsin mi?")) return;
    const { error } = await createClient().from("announcements").delete().eq("id", id);
    if (error) return setStatus(error.message);
    await load();
  }

  return (
    <section className="space-y-3">
      {status && <p role="status" className="text-sm">{status}</p>}
      <form onSubmit={save} className="card space-y-2">
        <select className="field" aria-label="Kime" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
          <option value="all">Herkese</option>
          <option value="user">Kullanıcıya özel</option>
          <option value="sector">Sektöre özel</option>
        </select>
        {form.audience === "user" && (
          <input className="field" required placeholder="Kullanıcı adı" value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })} />
        )}
        {form.audience === "sector" && (
          <select className="field" aria-label="Sektör" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
            {SECTORS.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
        <input className="field" required maxLength={120} placeholder="Başlık" value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <textarea className="field" required maxLength={2000} rows={4} placeholder="Duyuru metni" value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <button className="btn">Yayınla</button>
      </form>
      {items.map((a) => (
        <article key={a.id} className="card flex justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold">{a.title}</p>
            <p>{a.body}</p>
            <p className="text-ink/70">{a.audience === "all" ? "Herkese" : a.audience === "user" ? "Kullanıcıya özel" : a.sector}</p>
          </div>
          <button type="button" className="btn-alt" onClick={() => void remove(a.id)}>Sil</button>
        </article>
      ))}
    </section>
  );
}