"use client";

import { useEffect, useState } from "react";
import { sectorStyle } from "@/lib/sectorStyle";
import { createClient } from "@/lib/supabase";

type Stats = {
  top: { id: string; name: string; il: string; ilce: string; rating: number; votes: number }[];
  sectors: { sector: string; total: number }[];
};

export default function Explore({ onBusiness, onSector }: { onBusiness: (id: string) => void; onSector: (s: string) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    createClient().rpc("explore_stats").then(({ data }) => setStats(data as Stats | null));
  }, []);

  return (
    <section aria-labelledby="kesfet" className="w-full p-4">
      <div className="space-y-3 rounded-2xl border-l-4 border-brand bg-surface p-4 text-sm renk-kesfet">
        <h2 id="kesfet" className="text-lg font-bold">Keşfet</h2>
        <h3 className="font-semibold">Haftanın en yüksek puanlıları</h3>
        {!stats?.top.length && <p className="text-ink/70">Bu hafta henüz puan yok. İlk puanı sen ver!</p>}
        <ol className="space-y-1">
          {stats?.top.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => onBusiness(b.id)} className="flex w-full justify-between gap-2 rounded-lg bg-page p-2 text-left">
                <span><b>{b.name}</b> <span className="text-ink/70">{b.ilce}/{b.il}</span></span>
                <span className="shrink-0">★ {b.rating} ({b.votes})</span>
              </button>
            </li>
          ))}
        </ol>
        <h3 className="font-semibold">En çok aranan sektörler</h3>
        {!stats?.sectors.length && <p className="text-ink/70">Henüz veri yok.</p>}
        <div className="flex flex-wrap gap-2">
          {stats?.sectors.map((s) => (
            <button type="button" key={s.sector} onClick={() => onSector(s.sector)} className="rounded-full bg-page px-3 py-1.5">
              {sectorStyle(s.sector).emoji} {s.sector}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}