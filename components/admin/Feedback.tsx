"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Item = { id: number; topic: string; message: string; created_at: string; username: string };

export default function Feedback() {
  const [items, setItems] = useState<Item[]>([]);
  const [sort, setSort] = useState("new");
  const [status, setStatus] = useState("Yükleniyor…");

  useEffect(() => {
    createClient().rpc("admin_feedback").then(({ data, error }) => {
      setItems((data ?? []) as Item[]);
      setStatus(error?.message ?? (data?.length ? "" : "Henüz geri bildirim yok."));
    });
  }, []);

  const sorted = [...items].sort((a, b) =>
    sort === "old" ? a.created_at.localeCompare(b.created_at)
    : sort === "topic" ? a.topic.localeCompare(b.topic, "tr")
    : sort === "user" ? a.username.localeCompare(b.username, "tr")
    : b.created_at.localeCompare(a.created_at));

  return (
    <section className="space-y-3">
      <select className="field" aria-label="Sırala" value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="new">En yeni</option>
        <option value="old">En eski</option>
        <option value="topic">Konuya göre</option>
        <option value="user">Kullanıcıya göre</option>
      </select>
      {status && <p className="text-sm">{status}</p>}
      {sorted.map((f) => (
        <article key={f.id} className="card text-sm">
          <p className="font-semibold">{f.topic}</p>
          <p className="whitespace-pre-line">{f.message}</p>
          <p className="text-ink/70">{f.username}, {new Date(f.created_at).toLocaleString("tr-TR")}</p>
        </article>
      ))}
    </section>
  );
}