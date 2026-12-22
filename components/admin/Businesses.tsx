"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getDistricts, getNeighbourhoods, getProvinces } from "@/lib/locations";
import { SECTORS } from "@/lib/sectors";
import { createClient } from "@/lib/supabase";

const FIELDS = [["name", "Ad"], ["sector", "Sektör"], ["il", "İl"], ["ilce", "İlçe"], ["mahalle", "Mahalle"], ["address", "Adres"], ["lat", "Enlem (lat)"], ["lng", "Boylam (lng)"]] as const;
type Form = Record<(typeof FIELDS)[number][0], string>;
type Row = Omit<Form, "lat" | "lng"> & { id: string; lat: number; lng: number; is_active: boolean };
const EMPTY: Form = { name: "", sector: "", il: "", ilce: "", mahalle: "", address: "", lat: "", lng: "" };

export default function Businesses() {
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null); // "new" veya işletme id
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [lists, setLists] = useState<Partial<Record<keyof Form, string[]>>>({ sector: SECTORS });
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().from("businesses").select("*").order("created_at", { ascending: false });
    if (error) return setMessage(error.message);
    setRows(data as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    Promise.all([getProvinces(), getDistricts(form.il), getNeighbourhoods(form.il, form.ilce)])
      .then(([il, ilce, mahalle]) => setLists({ sector: SECTORS, il, ilce, mahalle }));
  }, [form.il, form.ilce]);

  function open(row?: Row) {
    setEditing(row?.id ?? "new");
    setForm(row ? (Object.fromEntries(FIELDS.map(([k]) => [k, String(row[k])])) as Form) : EMPTY);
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
    const ok = window.confirm(
      `"${row.name}" işletmesini kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.`
    );
    if (!ok) return;

    setDeletingId(row.id);
    setMessage("");
    const { error } = await createClient().from("businesses").delete().eq("id", row.id);
    setDeletingId(null);

    if (error) return setMessage(error.message);
    if (editing === row.id) setEditing(null);
    setRows((prev) => prev.filter((item) => item.id !== row.id));
    setMessage("İşletme kalıcı olarak silindi.");
  }

  const shown = rows.filter((r) => r.name.toLocaleLowerCase("tr").includes(search.toLocaleLowerCase("tr"))).slice(0, 50);

  return (
    <section className="space-y-3">
      {message && <p role="status" className="text-sm">{message}</p>}
      {editing ? (
        <form onSubmit={save} className="card grid gap-3 md:grid-cols-2">
          {FIELDS.map(([key, label]) => (
            <label key={key} className="text-sm">
              {label}
              <input className="field mt-1" required list={`list-${key}`} inputMode={key === "lat" || key === "lng" ? "decimal" : "text"}
                value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              <datalist id={`list-${key}`}>{lists[key]?.map((v) => <option key={v} value={v} />)}</datalist>
            </label>
          ))}
          <button className="btn">Kaydet</button>
          <button type="button" className="btn-alt" onClick={() => setEditing(null)}>Vazgeç</button>
        </form>
      ) : (
        <button className="btn" onClick={() => open()}>Yeni işletme ekle</button>
      )}
      <input className="field" placeholder="İşletme ara" aria-label="İşletme ara" value={search} onChange={(e) => setSearch(e.target.value)} />
      {shown.map((r) => (
        <article key={r.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold">{r.name} {!r.is_active && "(pasif)"}</p>
            <p className="text-ink/70">{r.sector}, {r.mahalle}, {r.ilce}/{r.il}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-alt" onClick={() => open(r)}>Düzenle</button>
            <button type="button" className="btn-alt" onClick={() => toggle(r)}>{r.is_active ? "Pasife al" : "Aktifleştir"}</button>
            <button
              type="button"
              disabled={deletingId === r.id}
              onClick={() => void remove(r)}
              className="rounded border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-sm font-medium text-red-400 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
            >
              {deletingId === r.id ? "Siliniyor..." : "Sil"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}