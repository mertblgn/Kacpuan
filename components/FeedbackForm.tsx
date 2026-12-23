"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase";

const TOPICS = ["Öneri", "Hata bildirimi", "Yanlış işletme bilgisi", "Şikâyet", "Diğer"];

export default function FeedbackForm() {
  const [topic, setTopic] = useState(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");

  async function send(e: FormEvent) {
    e.preventDefault();
    const db = createClient();
    const { data } = await db.auth.getSession();
    if (!data.session) return setStatus("Geri bildirim göndermek için giriş yapın.");
    const { error } = await db.from("feedback").insert({ topic, message });
    if (error) return setStatus(`Gönderilemedi: ${error.message}`);
    setMessage("");
    setStatus("Teşekkürler, geri bildiriminiz alındı.");
  }

  return (
    <details>
      <summary className="cursor-pointer font-semibold">Geri bildirim gönder</summary>
      <form onSubmit={send} className="mt-2 space-y-2">
        <select className="field text-ink" aria-label="Konu" value={topic} onChange={(e) => setTopic(e.target.value)}>
          {TOPICS.map((t) => <option key={t}>{t}</option>)}
        </select>
        <textarea className="field text-ink" aria-label="Mesaj" placeholder="Mesajınız" rows={4} required minLength={5} maxLength={2000}
          value={message} onChange={(e) => setMessage(e.target.value)} />
        <button className="btn">Gönder</button>
        {status && <p role="status">{status}</p>}
      </form>
    </details>
  );
}