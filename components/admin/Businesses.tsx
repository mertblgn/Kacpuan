"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getDistricts, getNeighbourhoods, getProvinces } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";
import { createClient } from "@/lib/supabase";
import BulkUpload from "./BulkUpload";
import dynamic from "next/dynamic";
const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false });

const FIELDS = [["name", "Ad"], ["sector", "Sektör"], ["il", "İl"], ["ilce", "İlçe"], ["mahalle", "Mahalle"], ["address", "Adres"], ["lat", "Enlem (lat)"], ["lng", "Boylam (lng)"]] as const;
type Form = Record<(typeof FIELDS)[number][0], string>;
type Row = Omit<Form, "lat" | "lng"> & { id: string; lat: number; lng: number; is_active: boolean };
const EMPTY: Form = { name: "", sector: "", il: "", ilce: "", mahalle: "", address: "", lat: "", lng: "" };
const NO_FILTER = { q: "", il: "", ilce: "", sector: "", status: "" };

export default function Businesses() {
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState(NO_FILTER);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [provinces, setProvinces] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [lists, setLists] = useState<Partial<Record<keyof Form, string[]>>>({ sector: SECTORS });
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    let query = createClient().from("businesses").select("*", { count: "exact" });
    if (filter.q) query = query.ilike("name", `%${filter.q.replace(/[\\%_]/g, "\\$&")}%`);
    if (filter.il) query = query.eq("il", filter.il);
    if (filter.ilce) query = query.eq("ilce", filter.ilce);
    if (filter.sector) query = query.eq("sector", filter.sector);
    if (filter.status) query = query.eq("is_active", filter.status === "true");
    const from = (page - 1) * pageSize;
    const { data, count, error } = await query
      .order("created_at", { ascending: false }).order("id").range(from, from + pageSize - 1);
    if (error) return setMessage(error.message);
    setRows(data as Row[]);
    setTotal(count ?? 0);
  }, [filter, page, pageSize]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 300);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => { getProvinces().then(setProvinces); }, []);
  useEffect(() => { getDistricts(filter.il).then(setDistricts); }, [filter.il]);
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
    if (!window.confirm(`"${row.name}" kalıcı olarak silinsin mi?`)) return;
    const { error } = await createClient().from("businesses").delete().eq("id", row.id);
    if (error) return setMessage(error.message);
    setMessage("İşletme silindi.");
    await load();
  }

  function change(patch: Partial<typeof NO_FILTER>) {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(1);
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const selects = [
    { key: "il", label: "Tüm iller", options: provinces },
    { key: "ilce", label: "Tüm ilçeler", options: districts },
    { key: "sector", label: "Tüm sektörler", options: SECTORS },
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
                value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              <datalist id={`list-${key}`}>{lists[key]?.map((v) => <option key={v} value={v} />)}</datalist>
            </label>
          ))}

{Number(form.lat) && Number(form.lng) ? (
  <div className="md:col-span-2">
    <LocationPicker key={editing} lat={Number(form.lat)} lng={Number(form.lng)}
      onChange={(lat, lng) => setForm((f) => ({ ...f, lat: lat.toFixed(6), lng: lng.toFixed(6) }))} />
  </div>
) : null}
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
            {options.map((v) => <option key={v}>{v}</option>)}
          </select>
        ))}
        <select className="field" aria-label="Durum" value={filter.status} onChange={(e) => change({ status: e.target.value })}>
          <option value="">Tüm durumlar</option>
          <option value="true">Aktif</option>
          <option value="false">Pasif</option>
        </select>
      </div>
      <p className="text-sm">{total} işletme</p>
      {rows.map((r) => (
        <article key={r.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold">{r.name} {!r.is_active && "(pasif)"}</p>
            <p className="text-ink/70">{[r.sector, r.mahalle, `${r.ilce}/${r.il}`].filter(Boolean).join(", ")}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-alt" onClick={() => open(r)}>Düzenle</button>
            <button type="button" className="btn-alt" onClick={() => toggle(r)}>{r.is_active ? "Pasife al" : "Aktifleştir"}</button>
            <button type="button" className="btn-alt text-red-400" onClick={() => void remove(r)}>Sil</button>
          </div>
        </article>
      ))}
      <nav aria-label="Sayfalama" className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <select className="field" aria-label="Sayfa başına" value={pageSize}
          onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
          {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <button type="button" className="btn-alt" disabled={page === 1} onClick={() => setPage(1)}>İlk</button>
        <button type="button" className="btn-alt" disabled={page === 1} onClick={() => setPage(page - 1)}>Önceki</button>
        <span>Sayfa {page} / {pages}</span>
        <button type="button" className="btn-alt" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sonraki</button>
        <button type="button" className="btn-alt" disabled={page >= pages} onClick={() => setPage(pages)}>Son</button>
      </nav>
    </section>
  );
}