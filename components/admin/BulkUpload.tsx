"use client";

import { useRef, useState, type ChangeEvent } from "react";
import readXlsxFile from "read-excel-file/browser";
import Papa from "papaparse";
import { SECTORS } from "@/lib/sectors";
import { createClient } from "@/lib/supabase";

const RULES: [RegExp, string][] = [
  [/veterinar/, "Veteriner"], [/coffee|cafe|tea_/, "Kafe"],
  [/restaurant|diner|eatery|kebab/, "Restoran"], [/barber|hair/, "Berber / Kuaför"],
  [/beauty|nail|spa$/, "Güzellik Salonu"], [/bakery|pastry|dessert/, "Fırın / Pastane"],
  [/pharmacy|drug_?store/, "Eczane"], [/clinic|dentist|dental|doctor|hospital|medical/, "Sağlık / Klinik"],
  [/auto|car_(repair|wash)|tire/, "Oto Servis"], [/hotel|motel|hostel|lodging|guest_house|resort/, "Otel / Pansiyon"],
  [/gym|fitness/, "Spor Salonu"], [/cloth|fashion|boutique|shoe/, "Giyim"],
  [/stationery|book_?store/, "Kırtasiye"], [/dry_clean|laundry/, "Kuru Temizleme"],
  [/grocery|supermarket|convenience|market$/, "Market"],
];

// Yarım emoji ve kontrol karakterleri veritabanında JSON hatasına yol açar
const BAD = new RegExp("[\\p{Cs}\\p{Cc}]", "gu");
const clean = (v: unknown) => String(v ?? "").replace(BAD, " ").trim();

// "İlçe", "ILCE", "ilce" aynı sayılır
const plain = (v: unknown) =>
  clean(v).toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => "cgiosu"["çğıöşü".indexOf(c)]);

const coord = (v: unknown) => {
  let s = clean(v).replace(",", ".");
  if (s.split(".").length > 2) s = s.replace(/\./g, "");
  let n = Number(s);
  while (Number.isFinite(n) && n > 100) n /= 10;
  return n;
};

async function readPdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const table: string[][] = [];
  let cols: number[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent();
    const lines = new Map<number, { x: number; s: string }[]>();
    for (const it of items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      lines.set(y, [...(lines.get(y) ?? []), { x: it.transform[4], s: it.str }]);
    }
    for (const [, cells] of [...lines].sort((a, b) => b[0] - a[0])) {
      cells.sort((a, b) => a.x - b.x);
      if (!cols.length) {
        if (!cells.some((c) => plain(c.s) === "enlem")) continue;
        cols = cells.map((c) => c.x);
        table.push(cells.map((c) => c.s));
        continue;
      }
      const row: string[] = cols.map(() => "");
      for (const c of cells) {
        const i = Math.max(0, cols.filter((x) => x <= c.x + 5).length - 1);
        row[i] = `${row[i]} ${c.s}`.trim();
      }
      table.push(row);
    }
  }
  return table;
}

async function readTable(file: File): Promise<unknown[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return readPdf(file);
  if (name.endsWith(".csv")) {
    const bytes = await file.arrayBuffer();
    let text: string;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder("windows-1254").decode(bytes); }
    return Papa.parse<string[]>(text, { skipEmptyLines: true }).data;
  }
  const result = (await readXlsxFile(file)) as unknown as unknown[][] | { data: unknown[][] }[];
  const first = result[0];
  return first && "data" in first ? (first.data as unknown[][]) : (result as unknown[][]);
}

export default function BulkUpload({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      setMessage("Dosya okunuyor...");
      const [head = [], ...body] = await readTable(file);
      const heads = head.map(plain);
      if (!["ad", "sektor", "il", "ilce", "enlem", "boylam"].every((h) => heads.includes(h)))
        throw new Error("Dosyada ad, sektor, il, ilce, enlem, boylam başlıkları olmalı.");

      const db = createClient();
      const key = (a: string, b: string) => `${plain(a)}|${plain(b)}`;
      const seen = new Set<string>();
      const ils = [...new Set(body.map((r) => String(r[heads.indexOf("il")] ?? "").trim()).filter(Boolean))];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("businesses").select("name, ilce").in("il", ils).order("id").range(from, from + 999);
        if (error) throw error;
        data.forEach((r) => seen.add(key(r.name, r.ilce)));
        if (data.length < 1000) break;
      }

      const list = [];
      const skipped = { eksik: 0, sektor: 0, konum: 0, tekrar: 0 };
      for (const row of body) {
        const get = (col: string) => clean(row[heads.indexOf(col)]);
        const name = get("ad"), il = get("il"), ilce = get("ilce"), raw = get("sektor");
        if (!name || !il || !ilce) { skipped.eksik++; continue; }
        const sector = SECTORS.find((s) => plain(s) === plain(raw))
          ?? RULES.find(([r]) => r.test(raw.toLowerCase()))?.[1];
        if (!sector) { skipped.sektor++; continue; }
        const lat = coord(get("enlem")), lng = coord(get("boylam"));
        if (!(lat > 35.8 && lat < 42.2 && lng > 25.6 && lng < 44.9)) { skipped.konum++; continue; }
        if (seen.has(key(name, ilce))) { skipped.tekrar++; continue; }
        seen.add(key(name, ilce));
        list.push({ name, sector, il, ilce, lat, lng, mahalle: get("mahalle"), address: get("adres") });
      }

      const summary = `Atlanan: ${skipped.tekrar} tekrar, ${skipped.sektor} sektör dışı, ${skipped.konum} hatalı konum, ${skipped.eksik} eksik bilgi.`;
      if (!list.length) return setMessage(`Yüklenecek yeni kayıt yok. ${summary}`);

      const answer = window.prompt(`${list.length} kayıt uygun. ${summary}\nKaç tanesi yüklensin?`, "10");
      const selected = list.slice(0, Math.max(0, Number(answer) || 0));
      if (!selected.length) return setMessage("Yükleme iptal edildi.");

      let added = 0, failed = 0, inARow = 0, reason = "";
      for (let i = 0; i < selected.length; i += 200) {
        const part = selected.slice(i, i + 200);
        const { error } = await db.from("businesses").insert(part);
        if (!error) {
          added += part.length;
          inARow = 0;
        } else {
          // Grup reddedilirse tek tek dene, yalnızca bozuk kayıt atlansın
          for (const item of part) {
            const { error: rowError } = await db.from("businesses").insert(item);
            if (!rowError) { added++; inARow = 0; continue; }
            failed++; inARow++;
            reason = `"${item.name}": ${rowError.message} ${rowError.details ?? ""}`;
            console.error(reason, item);
            if (inARow >= 10)
              throw new Error(`Art arda 10 kayıt reddedildi, durduruldu. Eklenen: ${added}. ${reason}`);
          }
        }
        setMessage(`${added} / ${selected.length} kayıt yüklendi...`);
      }
      setMessage(`Bitti: ${added} eklendi.${failed ? ` ${failed} eklenemedi. Son hata: ${reason}` : ""}`);
    } catch (err) {
      setMessage(`Hata: ${(err as { message: string }).message}`);
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Yükleniyor..." : "Dosyadan ekle"}
      </button>
      <input ref={input} type="file" accept=".xlsx,.csv,.pdf" onChange={upload} hidden />
      {message && <span role="status" className="text-sm">{message}</span>}
    </span>
  );
}