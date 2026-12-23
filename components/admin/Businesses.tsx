"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getDistricts, getNeighbourhoods, getProvinces } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";
import { createClient } from "@/lib/supabase";
import BulkUpload from "./BulkUpload";

const FIELDS = [["name", "Ad"], ["sector", "Sektör"], ["il", "İl"], ["ilce", "İlçe"], ["mahalle", "Mahalle"], ["address", "Adres"], ["lat", "Enlem (lat)"], ["lng", "Boylam (lng)"]] as const;
type Form = Record<(typeof FIELDS)[number][0], string>;
type Row = Omit<Form, "lat" | "lng"> & { id: string; lat: number; lng: number; is_active: boolean };
const EMPTY: Form = { name: "", sector: "", il: "", ilce: "", mahalle: "", address: "", lat: "", lng: "" };
const NO_FILTER = { q: "", il: "", ilce: "", sector: "", status: "" };
const PAGE_SIZES = [25, 50, 100, 200];

const unique = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));

export default function Businesses() {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState(NO_FILTER);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<string | null>(null); // "new" veya işletme id
  const [form, setForm] = useState<Form>(EMPTY);
  const [lists, setLists] = useState<Partial<Record<keyof Form, string[]>>>({ sector: SECTORS });
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const all: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await createClient().from("businesses").select("*")
        .order("created_at", { ascending: false }).order("id").range(from, from + 999);
      if (error) return setMessage(error.message);
      all.push(...(data as Row[]));
      if (data.length < 1000) break;
    }
    setRows(all);
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    Promise.all([getProvinces(), getDistricts(form.il), getNeighbourhoods(form.il, form.ilce)])
      .then(([il, ilce, mahalle]) => setLists({ sector: SECTORS, il, ilce, mahalle }));
  }, [form.il, form.ilce]);

  function open(row?: Row) {
    setEditing(row?.id ?? "new");
    setForm(row ? (Object.fromEntries(FIELDS.map(([k]) => [k, String(row[k] ?? "")])) as Form) : EMPTY);
    setMessage("");
    window.scrollTo({ top: 0 });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const lat = Number(form.lat.replace(",", "."));
    const lng = Number(form.lng.replace(",", "."));
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return setMessage("Enlem veya boylam geçersiz.");
    const table = createClient().from("businesses");
    const values = { ...form, lat, lng };
    const { error } = editing === "new" ? await table.insert(values) : await table.update(values).eq("id", editing!);
    if (error) return setMessage(error.message);
    setEditing(null);
    setMessage("İşletme kaydedildi.");
    await load();
  }

  async function toggle(row: Row) {
    const { error } = await createClient().from("businesses").update({ is_active: !row.is_active }).eq("id", row.id);
    if (error) setMessage(error.message);
    await load();
  }

  async function remove(row: Row) {
    if (!window.confirm(`"${row.name}" işletmesini kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.`)) return;
    const { error } = await createClient().from("businesses").delete().eq("id", row.id);
    if (error) return setMessage(error.message);
    if (editing === row.id) setEditing(null);
    setRows((prev) => prev.filter((item) => item.id !== row.id));
    setMessage("İşletme kalıcı olarak silindi.");
  }

  function change(patch: Partial<typeof NO_FILTER>) {
    setFilter((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }

  function go(n: number) {
    setPage(n);
    window.scrollTo({ top: 0 });
  }

  const q = filter.q.toLocaleLowerCase("tr");
  const filtered = rows.filter((r) =>
    r.name.toLocaleLowerCase("tr").includes(q) &&
    (!filter.il || r.il === filter.il) &&
    (!filter.ilce || r.ilce === filter.ilce) &&
    (!filter.sector || r.sector === filter.sector) &&
    (!filter.status || String(r.is_active) === filter.status));

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * pageSize, current * pageSize);

  const selects = [
    { key: "il", label: "Tüm iller", options: unique(rows.map((r) => r.il)) },
    { key: "ilce", label: "Tüm ilçeler", options: unique(rows.filter((r) => !filter.il || r.il === filter.il).map((r) => r.ilce)) },
    { key: "sector", label: "Tüm sektörler", options: unique(rows.map((r) => r.sector)) },
  ] as const;

  return (
    <section className="space-y-3">
      {message && <p role="status" className="text-sm">{message}</p>}
      {editing ? (
        <form onSubmit={save} className="card grid gap-3 md:grid-cols-2">
          {FIELDS.map(([key, label]) => (
            <label key={key} className="text-sm">
              {label}
              <input className="field mt-1" required={key !== "mahalle" && key !== "address"} list={`list-${key}`}
                inputMode={key === "lat" || key === "lng" ? "decimal" : "text"}
                value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              <datalist id={`list-${key}`}>{lists[key]?.map((v) => <option key={v} value={v} />)}</datalist>
            </label>
          ))}
          <button className="btn">Kaydet</button>
          <button type="button" className="btn-alt" onClick={() => setEditing(null)}>Vazgeç</button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" onClick={() => open()}>Yeni işletme ekle</button>
          <BulkUpload onDone={load} />
        </div>
      )}
      <input className="field" placeholder="İşletme ara" aria-label="İşletme ara" value={filter.q}
        onChange={(e) => change({ q: e.target.value })} />
      <div className="grid gap-2 md:grid-cols-4">
        {selects.map(({ key, label, options }) => (
          <select key={key} className="field" aria-label={label} value={filter[key]}
            onChange={(e) => change(key === "il" ? { il: e.target.value, ilce: "" } : { [key]: e.target.value })}>
            <option value="">{label}</option>
            {options.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        ))}
        <select className="field" aria-label="Durum" value={filter.status} onChange={(e) => change({ status: e.target.value })}>
          <option value="">Tüm durumlar</option>
          <option value="true">Aktif</option>
          <option value="false">Pasif</option>
        </select>
      </div>
      <p className="text-sm">
        {filtered.length} işletme{" "}
        <button type="button" className="underline" onClick={() => change(NO_FILTER)}>Filtreleri temizle</button>
      </p>
      {shown.map((r) => (
        <article key={r.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold">{r.name} {!r.is_active && "(pasif)"}</p>
            <p className="text-ink/70">{[r.sector, r.mahalle, `${r.ilce}/${r.il}`].filter(Boolean).join(", ")}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-alt" onClick={() => open(r)}>Düzenle</button>
            <button type="button" className="btn-alt" onClick={() => toggle(r)}>{r.is_active ? "Pasife al" : "Aktifleştir"}</button>
            <button type="button" onClick={() => void remove(r)}
              className="rounded border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-sm font-medium text-red-400 hover:bg-red-500 hover:text-white">
              Sil
            </button>
          </div>
        </article>
      ))}
      <nav aria-label="Sayfalama" className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <label className="flex items-center gap-2">
          Sayfa başına
          <select className="field" value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button type="button" className="btn-alt" disabled={current === 1} onClick={() => go(1)}>İlk</button>
        <button type="button" className="btn-alt" disabled={current === 1} onClick={() => go(current - 1)}>Önceki</button>
        <span>Sayfa {current} / {pages}</span>
        <button type="button" className="btn-alt" disabled={current === pages} onClick={() => go(current + 1)}>Sonraki</button>
        <button type="button" className="btn-alt" disabled={current === pages} onClick={() => go(pages)}>Son</button>
      </nav>
    </section>
  );
}