"use client";

import { CONTACT_EMAIL, KVKK, RULES, SITE_NAME, TERMS } from "@/lib/site";
import FeedbackForm from "./FeedbackForm";

const mail = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${SITE_NAME}: ${subject}`)}`;

export default function Footer() {
  return (
    <footer className="mt-auto bg-navy text-sm text-white">
      <div className="mx-auto grid max-w-5xl gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:grid-cols-2">
        <div className="space-y-3">
          <details>
            <summary className="cursor-pointer font-semibold">Şikayet / İtiraz Et</summary>
            <p className="mt-1">
              Haritada işletmeyi seçin ve ilgili yorumdaki “Bildir / İtiraz Et” düğmesine basın.{" "}
              <a href="#harita" className="underline">Haritaya git</a>. İşletme sahibiyseniz{" "}
              <a href={mail("İşletme itirazı")} className="underline">bize yazın</a>.
            </p>
          </details>
          <FeedbackForm />
          <a href="/isletmem" className="block font-semibold underline">İşletme sahibi misiniz?</a>
          <p>İletişim: <a href={mail("İletişim")} className="underline">{CONTACT_EMAIL}</a></p>
        </div>
        <div className="space-y-3">
          {[["KVKK Aydınlatma Metni", KVKK], ["Kullanıcı Sözleşmesi", TERMS], ["Topluluk Kuralları", RULES]].map(([title, text]) => (
            <details key={title}>
              <summary className="cursor-pointer font-semibold">{title}</summary>
              <p className="mt-1 whitespace-pre-line">{text}</p>
            </details>
          ))}
          <p className="text-white/70">© {SITE_NAME}</p>
        </div>
      </div>
    </footer>
  );
}