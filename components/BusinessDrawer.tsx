"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import type { Business, Review, Summary } from "@/lib/types";
import ReviewForm from "./ReviewForm";

const monthName = (key: string) =>
  new Date(`${key}-15T12:00:00Z`).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });

type Props = { business: Business; userId: string | null; onLogin: () => void; onClose: () => void; onSaved: () => void };

export default function BusinessDrawer({ business, userId, onLogin, onClose, onSaved }: Props) {
  const [writing, setWriting] = useState(false);
  const [version, setVersion] = useState(0);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [notice, setNotice] = useState("");
  const [reporting, setReporting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [ad, setAd] = useState<{ ad_text: string; image_path: string | null } | null>(null);

  useEffect(() => {
    createClient().from("business_ads").select("ad_text,image_path").eq("business_id", business.id).maybeSingle()
      .then(({ data }) => setAd(data));
  }, [business.id]);

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from("monthly_summaries").select("month_key,avg_rating,review_count,top_tags,summary_text")
        .eq("business_id", business.id).order("month_key", { ascending: false }),
      supabase.from("public_reviews").select("id,month_key,rating,comment,username,tags")
        .eq("business_id", business.id).order("created_at", { ascending: false }).limit(50),
    ]).then(([s, r]) => {
      if (s.error || r.error) return setState("error");
      setSummaries(s.data as Summary[]);
      setReviews(r.data as Review[]);
      setState("ready");
    });
  }, [business.id, version]);

  const thisMonth = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }).slice(0, 7);
  const current = summaries.find((s) => s.month_key === thisMonth);
  const past = summaries.filter((s) => s.month_key < thisMonth);

  async function report(reviewId: string) {
    const { error } = await createClient().from("reports").insert({ review_id: reviewId, reason: reason.trim() });
    setNotice(!error ? "Bildiriminiz alındı." : error.code === "23505" ? "Bu yorumu zaten bildirdiniz." : error.code === "P0001" ? error.message : "Bildirim gönderilemedi.");
    setReporting(null);
    setReason("");
  }

  return (
    <aside aria-label={business.name} className="fixed inset-x-0 bottom-0 z-[1000] flex max-h-[75dvh] flex-col rounded-t-2xl bg-surface shadow-2xl md:inset-y-0 md:left-auto md:max-h-none md:w-96 md:rounded-none">
      <header className="flex items-start gap-3 border-b border-ink/10 p-4">
        <div className="flex-1">
          <h2 className="text-xl font-bold">{business.name}</h2>
          <p className="text-sm font-medium">{business.sector}</p>
          <p className="text-sm text-ink/70">{[business.address, business.mahalle, `${business.ilce}/${business.il}`].filter(Boolean).join(", ")}</p>
        </div>
        <button onClick={onClose} aria-label="Kapat" className="p-2"><X size={20} /></button>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {writing && userId ? (
          <ReviewForm
            businessId={business.id}
            userId={userId}
            onCancel={() => setWriting(false)}
            onSaved={(message) => {
              setWriting(false);
              setNotice(message);
              setVersion((v) => v + 1); // özet kartı ve yorum listesi
              onSaved(); // harita balonu
            }}
          />
        ) : (
          <>
        {state === "loading" && <p>Yükleniyor…</p>}
        {state === "error" && <p>Bilgiler alınamadı. Kartı kapatıp tekrar açın.</p>}
        {state === "ready" && (
          <>
            {ad && (ad.ad_text || ad.image_path) && (
              <section aria-label="Reklam" className="space-y-2 rounded-xl border border-ink/10 p-3">
                <p className="text-xs font-semibold text-ink/60">Reklam</p>
                {ad.image_path && (
                  <img src={createClient().storage.from("gorseller").getPublicUrl(ad.image_path).data.publicUrl}
                    alt={business.name} className="max-h-56 w-full rounded-lg object-cover" />
                )}
                {ad.ad_text && <p className="whitespace-pre-line break-words text-sm">{ad.ad_text}</p>}
              </section>
            )}
            <section className="rounded-xl bg-page p-4">
              <h3 className="font-semibold">Bu ay</h3>
              {current ? (
                <>
                  <p className="text-3xl font-bold">{Number(current.avg_rating).toFixed(1)} <span className="text-sm font-normal">({current.review_count} değerlendirme)</span></p>
                  <ul className="mt-2 flex flex-wrap gap-1">
                    {current.top_tags.map((t) => <li key={t} className="rounded-full bg-mint/30 px-2.5 py-1 text-xs">{t}</li>)}
                  </ul>
                </>
              ) : <p className="text-sm">Bu ay henüz yeterli oy yok.</p>}
            </section>

            {past.length > 0 && (
              <section>
                <h3 className="mb-2 font-semibold">Geçmiş aylar</h3>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {past.map((s) => (
                    <article key={s.month_key} className="w-56 shrink-0 rounded-xl border border-ink/10 p-3 text-sm">
                      <p className="font-semibold">{monthName(s.month_key)}</p>
                      <p>{s.summary_text}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3 className="font-semibold">Yorumlar</h3>
              {reviews.length === 0 && <p className="text-sm">Henüz yayımlanmış yorum yok.</p>}
              {reviews.map((r) => (
                <article key={r.id} className="border-b border-ink/10 py-3 text-sm">
                  <p><b>{r.username}</b>, {r.rating}/5, {monthName(r.month_key)}</p>
                  {r.tags.length > 0 && <p className="text-ink/70">{r.tags.join(", ")}</p>}
                  {r.comment && <p className="mt-1 break-words">{r.comment}</p>}
                  <button className="mt-1 text-xs text-ink/60 underline" onClick={() => (userId ? setReporting(r.id) : onLogin())}>Bildir / İtiraz Et</button>
                  {reporting === r.id && (
                    <div className="mt-2 flex gap-2">
                      <input className="field" autoFocus maxLength={300} placeholder="Nedeni (en az 5 karakter)" aria-label="Bildirim nedeni" value={reason} onChange={(e) => setReason(e.target.value)} />
                      <button className="btn" disabled={reason.trim().length < 5} onClick={() => report(r.id)}>Gönder</button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          </>
        )}
          </>
        )}
      </div>

      <footer className="border-t border-ink/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {notice && <p role="status" className="mb-2 rounded-lg bg-sun/40 p-2 text-sm">{notice}</p>}
        {!(writing && userId) && (
          <button className="btn w-full" onClick={() => { if (!userId) return onLogin(); setNotice(""); setWriting(true); }}>Puanla / Yorum Yaz</button>
        )}
      </footer>
    </aside>
  );
}
