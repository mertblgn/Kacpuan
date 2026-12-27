"use client";

import Link from "next/link";
import { useLang } from "@/lib/lang";
import { CONTACT_EMAIL, KVKK, RULES, SITE_NAME, TERMS } from "@/lib/site";
import FeedbackForm from "./FeedbackForm";

const mail = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${SITE_NAME}: ${subject}`)}`;

export default function Footer({ isAdmin = false }: { isAdmin?: boolean }) {
  const { t } = useLang();
  return (
    <footer className="mt-auto bg-navy text-sm text-white">
      <div className="mx-auto grid max-w-5xl gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:grid-cols-2">
        <div className="space-y-3">
          <details>
            <summary className="cursor-pointer font-semibold">{t("Şikayet / İtiraz Et", "Report / Appeal")}</summary>
            <p className="mt-1">
              {t("Haritada işletmeyi seçin ve ilgili yorumdaki “Bildir / İtiraz Et” düğmesine basın.", "Select the business on the map and tap the report button on the review.")}{" "}
              <a href="#harita" className="underline">{t("Haritaya git", "Go to the map")}</a>.{" "}
              <a href={mail("İşletme itirazı")} className="underline">{t("İşletme sahibiyseniz bize yazın", "Business owners can write to us")}</a>.
            </p>
          </details>
          <FeedbackForm />
          <a href="/isletmem" className="block font-semibold underline">{t("İşletme sahibi misiniz?", "Own a business?")}</a>
          <p>{t("İletişim", "Contact")}: <a href={mail("İletişim")} className="underline">{CONTACT_EMAIL}</a></p>
        </div>
        <div className="space-y-3">
          {[[t("KVKK Aydınlatma Metni", "Privacy Notice (in Turkish)"), KVKK], [t("Kullanıcı Sözleşmesi", "Terms of Use (in Turkish)"), TERMS], [t("Topluluk Kuralları", "Community Rules (in Turkish)"), RULES]].map(([title, text]) => (
            <details key={title}>
              <summary className="cursor-pointer font-semibold">{title}</summary>
              <p className="mt-1 whitespace-pre-line">{text}</p>
            </details>
          ))}
          <p className="flex items-center gap-3 text-white/70">
            © {SITE_NAME}
            {isAdmin && <Link href="/admin" className="text-xs underline">Panel</Link>}
          </p>
        </div>
      </div>
    </footer>
  );
}