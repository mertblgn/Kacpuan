"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Item = { id: number; title: string; body: string; audience: string; user_id: string | null; sector: string | null };

export default function Announcements({ sector, userId }: { sector: string; userId: string | null }) {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    createClient().from("announcements").select("*").order("created_at", { ascending: false }).limit(100)
      .then(({ data }) => setItems((data ?? []) as Item[]));
  }, [userId]);

  const shown = items.filter((a) =>
    a.audience === "all" ||
    (a.audience === "user" && a.user_id === userId) ||
    (a.audience === "sector" && a.sector === sector));

  return (
    <section aria-labelledby="duyurular" className="mx-auto w-full max-w-5xl p-4">
      <div className="rounded-2xl border-l-4 border-sun bg-surface p-4 renk-duyuru">
        <h2 id="duyurular" className="text-lg font-bold">Duyurular</h2>
        {!shown.length && <p className="mt-2 text-sm">Henüz duyuru yok.</p>}
        <ul className="mt-2 divide-y divide-ink/10">
          {shown.map((a) => (
            <li key={a.id} className="py-2 text-sm">
              <p className="font-semibold">{a.title}{a.audience === "user" && " (size özel)"}</p>
              <p className="whitespace-pre-line text-ink/70">{a.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
