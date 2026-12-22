"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Entry = { kind: string; reason: string; until: string | null; created_at: string; admin: string | null };
type User = { id: string; username: string; is_admin: boolean; is_banned: boolean; muted_until: string | null; review_count: number; history: Entry[] };

const KIND: Record<string, string> = { warning: "Uyarı", mute: "Kısıtlama", unmute: "Kısıtlama kaldırıldı", ban: "Ban", unban: "Ban kaldırıldı" };
const date = (v: string) => (v === "infinity" ? "süresiz" : new Date(v).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }));
const isMuted = (v: string | null) => v === "infinity" || (!!v && new Date(v) > new Date());

function UserCard({ user, onAction }: { user: User; onAction: (kind: string, reason: string, hours: number | null) => Promise<boolean> }) {
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("24");
  const muted = isMuted(user.muted_until);

  async function act(kind: string) {
    if (kind === "ban" && !window.confirm(`${user.username} kalıcı olarak banlansın mı?`)) return;
    if (await onAction(kind, reason, kind === "mute" && hours ? Number(hours) : null)) setReason("");
  }

  return (
    <article className="card space-y-2 text-sm">
      <p className="font-semibold">{user.username} {user.is_admin && "(admin)"}</p>
      <p>{user.review_count} yorum. {user.is_banned ? "Banlı." : muted ? `Kısıtlı: ${date(user.muted_until!)}` : "Aktif."}</p>
      {!user.is_admin && (
        <>
          <input className="field" placeholder="Sebep / not" aria-label="Sebep" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <select className="field !w-auto" aria-label="Kısıtlama süresi" value={hours} onChange={(e) => setHours(e.target.value)}>
              <option value="24">1 gün</option>
              <option value="168">7 gün</option>
              <option value="720">30 gün</option>
              <option value="">Süresiz</option>
            </select>
            <button className="btn-alt" onClick={() => act("mute")}>Kısıtla</button>
            {muted && <button className="btn-alt" onClick={() => act("unmute")}>Kısıtlamayı kaldır</button>}
            <button className="btn-alt" disabled={!reason.trim()} onClick={() => act("warning")}>Uyarı ekle</button>
            <button className="btn-alt" onClick={() => act(user.is_banned ? "unban" : "ban")}>{user.is_banned ? "Yasağı kaldır" : "Kalıcı ban"}</button>
          </div>
        </>
      )}
      {user.history.length > 0 && (
        <details>
          <summary className="cursor-pointer">Ceza geçmişi (son {user.history.length})</summary>
          {user.history.map((h) => (
            <p key={h.created_at}>{date(h.created_at)}: {KIND[h.kind]}{h.until && `, bitiş ${date(h.until)}`}. {h.reason} ({h.admin})</p>
          ))}
        </details>
      )}
    </article>
  );
}

export default function Users() {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("admin_users", { p_search: search });
    if (error) return setMessage(error.message);
    setUsers(data as User[]);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 300);
    return () => clearTimeout(timer);
  }, [load]);

  async function sanction(id: string, kind: string, reason: string, hours: number | null) {
    const { error } = await createClient().rpc("admin_sanction", { p_user: id, p_kind: kind, p_reason: reason, p_hours: hours });
    setMessage(error ? error.message : "İşlem kaydedildi.");
    await load();
    return !error;
  }

  return (
    <section className="space-y-3">
      <input className="field" placeholder="Takma ad ara" aria-label="Kullanıcı ara" value={search} onChange={(e) => setSearch(e.target.value)} />
      {message && <p role="status" className="text-sm">{message}</p>}
      {users.map((u) => <UserCard key={u.id} user={u} onAction={(k, r, h) => sanction(u.id, k, r, h)} />)}
    </section>
  );
}
