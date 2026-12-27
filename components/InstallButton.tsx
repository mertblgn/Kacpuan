"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void> };

export default function InstallButton() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [help, setHelp] = useState(false);
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const ready = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (installed) return null;

  async function install() {
    if (!event) return setHelp(!help);
    await event.prompt();
    setEvent(null);
  }

  return (
    <div className="relative">
      <button type="button" className="whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold transition border-brand bg-brand text-navy hover:opacity-90" onClick={install} aria-label="Uygulamayı yükle">📲<span className="hidden sm:inline"> Yükle</span></button>
      {help && (
        <p role="status" className="card absolute right-0 top-full z-[1200] mt-2 w-60 text-sm shadow-lg">
          iPhone: Safari’de Paylaş düğmesine, ardından “Ana Ekrana Ekle”ye dokunun.
          Diğer cihazlar: tarayıcı menüsünden “Ana ekrana ekle” veya “Yükle”yi seçin.
        </p>
      )}
    </div>
  );
}