"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KVKK, RULES, TERMS } from "@/lib/site";
import { createClient } from "@/lib/supabase";

type Props = { mode: "login" | "onboarding"; initialError?: string; onClose: () => void; onDone: () => void };

function authMessage(error: { code?: string; status?: number }) {
  if (error.status === 429) return "Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.";
  if (error.code === "otp_expired") return "Kod hatalı veya süresi dolmuş. Kontrol edin ya da yeni kod isteyin.";
  if (error.code === "email_address_not_authorized") return "Bu adrese henüz e-posta gönderilemiyor (SMTP ayarı gerekli).";
  if (error.code === "email_address_invalid") return "E-posta adresi geçersiz.";
  return `İşlem tamamlanamadı (${error.code ?? "bağlantı hatası"}). Tekrar deneyin.`;
}

export default function AuthModal({ mode, initialError = "", onClose, onDone }: Props) {
  const login = mode === "login";
  const [step, setStep] = useState<"email" | "code">("email");
  const [value, setValue] = useState(""); // e-posta veya takma ad
  const [token, setToken] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [message, setMessage] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  // Yeniden onayda mevcut takma ad hazır gelsin
  useEffect(() => {
    if (mode !== "onboarding") return;
    createClient().rpc("my_username").then(({ data }) => {
      if (typeof data === "string") setValue(data);
    });
  }, [mode]);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendCode() {
    setBusy(true);
    setMessage("");
    const { error } = await createClient().auth.signInWithOtp({
      email: value.trim(),
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return setMessage(authMessage(error));
    setStep("code");
    setToken("");
    setWait(60);
    setMessage("Doğrulama kodu e-postanıza gönderildi.");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (login && step === "email") return sendCode();
    setBusy(true);
    setMessage("");
    const supabase = createClient();
    if (login) {
      const { error } = await supabase.auth.verifyOtp({ email: value.trim(), token, type: "email" });
      // Başarılıysa Explorer'daki onAuthStateChange pencereyi kapatır
      if (error) setMessage(authMessage(error));
    } else {
      const { error } = await supabase.rpc("complete_onboarding", { p_username: value.trim() });
      if (!error) onDone();
      else setMessage(error.code === "23505" ? "Bu takma ad alınmış." : "Bu takma ad kullanılamıyor.");
    }
    setBusy(false);
  }

  async function cancel() {
    if (!login) await createClient().auth.signOut();
    onClose();
  }

  const codeStep = login && step === "code";
  const documents = login
    ? [["KVKK Aydınlatma Metni", KVKK]]
    : [["KVKK Aydınlatma Metni", KVKK], ["Kullanıcı Sözleşmesi", TERMS], ["Topluluk Kuralları", RULES]];

  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/60 sm:items-center">
      <form onSubmit={submit} role="dialog" aria-modal="true" className="max-h-[90dvh] w-full max-w-sm space-y-3 overflow-y-auto rounded-t-2xl bg-surface p-5 sm:rounded-2xl">
        <h2 className="text-lg font-bold">{!login ? "Takma ad ve sözleşme onayı" : codeStep ? "Kodu girin" : "E-posta ile giriş"}</h2>

        {codeStep ? (
          <>
            <p className="break-all text-sm">{value}</p>
            <input key="code" className="field text-center text-2xl tracking-[0.5em]" required autoFocus inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} aria-label="6-8 haneli kod" value={token}
              onPaste={(e) => { e.preventDefault(); setToken(e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 8)); }}
              onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 8))} />
          </>
        ) : (
          <input key="value" className="field" required autoFocus type={login ? "email" : "text"}
            placeholder={login ? "ornek@eposta.com" : "3-20 harf, rakam veya _"} aria-label={login ? "E-posta" : "Takma ad"}
            pattern={login ? undefined : "[A-Za-z0-9_çğıöşüÇĞİÖŞÜ]{3,20}"} value={value} onChange={(e) => setValue(e.target.value)} />
        )}

        {documents.map(([title, text]) => (
          <details key={title} className="rounded-lg bg-page p-3 text-sm">
            <summary className="cursor-pointer font-semibold underline">{title}</summary>
            <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-line">{text}</p>
          </details>
        ))}

        {!login && (
          <label className="flex gap-2 text-sm">
            <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            Kullanıcı Sözleşmesi’ni ve Topluluk Kuralları’nı kabul ediyorum.
          </label>
        )}

        {message && <p role="status" className="text-sm">{message}</p>}
        <button className="btn w-full" disabled={busy || (codeStep && token.length < 6)}>{!login ? "Onayla ve devam et" : codeStep ? "Doğrula" : "Kod gönder"}</button>
        {codeStep && (
          <div className="flex justify-between text-sm">
            <button type="button" className="underline" onClick={() => { setStep("email"); setMessage(""); }}>E-postayı değiştir</button>
            <button type="button" className="underline disabled:no-underline disabled:opacity-50" disabled={busy || wait > 0} onClick={sendCode}>
              {wait > 0 ? `Tekrar gönder (${wait} sn)` : "Kodu tekrar gönder"}
            </button>
          </div>
        )}
        <button type="button" onClick={cancel} className="w-full py-1 text-sm underline">{login ? "Kapat" : "Çıkış yap"}</button>
      </form>
    </div>
  );
}