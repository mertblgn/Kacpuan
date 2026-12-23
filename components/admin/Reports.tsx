"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Stats = { ratings: number; comments: number; average: number | null; users: number; businesses: number };
type Top = { business_id: string; name: string; sector: string; avg_rating: number | null; review_count: number; rating_change: number | null };
type SortKey = "review_count" | "avg_rating" | "rating_change" | "name" | "sector";

const SORTS: [SortKey, string][] = [["review_count", "Puan sayısı"], ["avg_rating", "Ortalama puan"], ["rating_change", "Değişim"], ["name", "İşletme adı"], ["sector", "Sektör"]];

const thisMonth = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }).slice(0, 7);

export default function Reports() {
  const [month, setMonth] = useState(thisMonth);
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<Top[]>([]);
  const [sort, setSort] = useState<SortKey>("review_count");
  const [asc, setAsc] = useState(false);
  const [limit, setLimit] = useState(10);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    const supabase = createClient();
    async function load() {
      const s = await supabase.rpc("admin_month_stats", { p_month: month });
      const all: Top[] = [];
      let error = s.error?.message ?? "";
      for (let from = 0; ; from += 1000) {
        const t = await supabase.from("monthly_business_report")
          .select("business_id,name,sector,avg_rating,review_count,rating_change")
          .eq("month_key", month).gt("review_count", 0).order("business_id").range(from, from + 999);
        if (t.error) { error = t.error.message; break; }
        all.push(...(t.data as Top[]));
        if (t.data.length < 1000) break;
      }
      if (!live) return;
      setMessage(error);
      setStats(s.data as Stats | null);
      setRows(all);
    }
    void load();
    return () => { live = false; };
  }, [month]);

  const sorted = [...rows].sort((a, b) => {
    const x = a[sort], y = b[sort];
    if (x === null) return y === null ? 0 : 1; // boş değerler hep sonda
    if (y === null) return -1;
    const d = typeof x === "string" ? x.localeCompare(String(y), "tr") : x - Number(y);
    return asc ? d : -d;
  });

  function exportCsv() {
    const cell = (v: string | number | null) => {
      let s = typeof v === "number" ? String(v).replace(".", ",") : String(v ?? "");
      if (typeof v === "string" && /^[=+\-@]/.test(s)) s = `'${s}`; // Excel formülü sanmasın
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
      ["Ay", "İşletme", "Sektör", "Puan sayısı", "Ortalama", "Değişim"],
      ...sorted.map((b) => [month, b.name, b.sector, b.review_count, b.avg_rating, b.rating_change]),
    ].map((line) => line.map(cell).join(";"));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `rapor-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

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
      <h2 className="font-semibold">Puanlanan işletmeler ({rows.length})</h2>
      <div className="flex flex-wrap gap-2">
        <select className="field" aria-label="Sırala" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          {SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className="btn-alt" onClick={() => setAsc(!asc)}>{asc ? "Artan ↑" : "Azalan ↓"}</button>
        <select className="field" aria-label="Gösterilecek sayı" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
          {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} kayıt göster</option>)}
        </select>
        <button type="button" className="btn" disabled={!rows.length} onClick={exportCsv}>Dışa aktar (CSV)</button>
      </div>
      {rows.length === 0 && <p className="text-sm">Bu ay puan yok.</p>}
      {sorted.slice(0, limit).map((b) => (
        <div key={b.business_id} className="card flex justify-between gap-2 text-sm">
          <p><b>{b.name}</b> ({b.sector})</p>
          <p className="shrink-0">{b.review_count} puan, ort. {b.avg_rating}
            {b.rating_change !== null && ` (${b.rating_change > 0 ? "+" : ""}${b.rating_change})`}</p>
        </div>
      ))}
    </section>
  );
}