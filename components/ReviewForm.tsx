"use client";

import { Star } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase";
import TagDropdown from "./TagDropdown";

type Tag = { id: number; label: string };
type Props = { businessId: string; userId: string; onSaved: (message: string) => void; onCancel: () => void };

export default function ReviewForm({ businessId, userId, onSaved, onCancel }: Props) {
  const [rating, setRating] = useState(0);
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState<{ rating: number; list: Tag[] }>({ rating: 0, list: [] });
  const [existing, setExisting] = useState<"none" | "approved" | "removed">("none");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Bu aya ait yorum varsa formu onunla doldur
  useEffect(() => {
    const month = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }).slice(0, 7);
    createClient().from("reviews").select("rating,tag_ids,comment,status")
      .eq("business_id", businessId).eq("user_id", userId).eq("month_key", month).maybeSingle()
      .then(({ data, error }) => {
        if (error) setLoadFailed(true);
        else if (data) {
          setRating(data.rating);
          setTagIds(data.tag_ids);
          setComment(data.comment ?? "");
          setExisting(data.status);
        }
        setLoading(false);
      });
  }, [businessId, userId]);

  useEffect(() => {
    if (!rating) return;
    let live = true;
    createClient().from("review_tags").select("id,label").eq("rating", rating).eq("is_active", true).order("id")
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setError("Başlıklar alınamadı. Başlık seçmeden de gönderebilirsiniz.");
        setTags({ rating, list: (data ?? []) as Tag[] });
      });
    return () => { live = false; };
  }, [rating]);

  const options = tags.rating === rating ? tags.list : [];

  function pickRating(value: number) {
    if (value === rating) return;
    setRating(value);
    setTagIds([]);
    setError("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await createClient().from("reviews")
      .upsert(
        {
          business_id: businessId,
          rating,
          // Artık pasif olan eski başlıkları gönderme
          tag_ids: tagIds.filter((id) => options.some((t) => t.id === id)),
          comment: comment.trim() || null,
        },
        { onConflict: "business_id,user_id,month_key" },
      )
      .select("id").single();
    setBusy(false);

    if (!error) {
      return onSaved("Değerlendirmeniz yayınlandı.");
    }
    if (error.message.includes("uygunsuz")) {
      setError("Yorumunuz kaydedilmedi: küfür veya argo içeriyor. İfadenizi düzeltip tekrar gönderin.");
    } else if (error.code === "P0001") {
      setError(error.message); // trigger'ın diğer Türkçe mesajları
    } else if (error.code === "42501") {
      setError("Yorum için giriş yapmış ve Kullanıcı Sözleşmesi’ni onaylamış olmalısınız.");
    } else {
      setError(`Kaydedilemedi (${error.code || "bağlantı hatası"}). Tekrar deneyin.`);
    }
  }

  const back = <button type="button" onClick={onCancel} className="w-full py-1 text-sm underline">Vazgeç</button>;

  if (loading) return <p>Yükleniyor…</p>;
  if (loadFailed) return <div><p>Mevcut yorumunuz kontrol edilemedi. Tekrar deneyin.</p>{back}</div>;
  if (existing === "removed") return <div><p>Bu ayki yorumunuz moderasyonda kaldırıldığı için güncellenemez.</p>{back}</div>;

  return (
    <form onSubmit={submit} className="space-y-4">
      <h3 className="font-semibold">{existing === "none" ? "Deneyiminizi puanlayın" : "Bu ayki yorumunuzu güncelleyin"}</h3>

      <div role="group" aria-label="Puan" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => pickRating(n)} aria-label={`${n} yıldız`} aria-pressed={rating === n} className="p-1">
            <Star size={36} className={n <= rating ? "fill-sun text-sun" : "text-ink/30"} />
          </button>
        ))}
      </div>

      {options.length > 0 && <TagDropdown key={rating} options={options} selected={tagIds} onChange={setTagIds} />}

      <label className="block text-sm">
        Kısa deneyiminiz (isteğe bağlı)
        <textarea className="field mt-1" rows={4} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
        <span className="block text-right text-xs text-ink/60">{comment.length}/500</span>
      </label>

      {error && <p role="alert" className="rounded-lg border border-red-400 bg-red-500/10 p-2 text-sm">{error}</p>}
      <button className="btn w-full" disabled={busy || !rating || tags.rating !== rating}>
        {busy ? "Gönderiliyor…" : existing === "none" ? "Gönder" : "Güncelle"}
      </button>
      {back}
    </form>
  );
}
