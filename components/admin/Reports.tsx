"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Stats = { ratings: number; comments: number; average: number | null; users: number; businesses: number };
type Top = { business_id: string; name: string; sector: string; avg_rating: number | null; review_count: number; rating_change: number | null };

const thisMonth = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }).slice(0, 7);

export default function Reports() {
  const [month, setMonth] = useState(thisMonth);
  const [stats, setStats] = useState<Stats | null>(null);
  const [top, setTop] = useState<Top[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    const supabase = createClient();
    Promise.all([
      supabase.rpc("admin_month_stats", { p_month: month }),
      supabase.from("monthly_business_report").select("business_id,name,sector,avg_rating,review_count,rating_change")
        .eq("month_key", month).gt("review_count", 0).order("review_count", { ascending: false }).limit(10),
    ]).then(([s, t]) => {
      if (!live) return;
      setMessage(s.error?.message ?? t.error?.message ?? "");
      setStats(s.data as Stats | null);
      setTop((t.data ?? []) as Top[]);
    });
    return () => { live = false; };
  }, [month]);

  const cards = stats && [["Puan", stats.ratings], ["Yorum metni", stats.comments], ["Ortalama", stats.average ?? "-"], ["Puanlayan üye", stats.users], ["Puanlanan işletme", stats.businesses]];

  return (
    <section className="space-y-3">
      <input type="month" className="field" aria-label="Ay" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      {message && <p role="alert" className="text-sm">{message}</p>}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {cards && cards.map(([label, value]) => (
          <div key={label} className="card"><p className="text-sm text-ink/70">{label}</p><p className="text-2xl font-bold">{value}</p></div>
        ))}
      </div>
      <h2 className="font-semibold">En çok puanlanan 10 işletme</h2>
      {top.length === 0 && <p className="text-sm">Bu ay puan yok.</p>}
      {top.map((b) => (
        <div key={b.business_id} className="card flex justify-between gap-2 text-sm">
          <p><b>{b.name}</b> ({b.sector})</p>
          <p className="shrink-0">{b.review_count} puan, ort. {b.avg_rating}
            {b.rating_change !== null && ` (${b.rating_change > 0 ? "+" : ""}${b.rating_change})`}</p>
        </div>
      ))}
    </section>
  );
}
