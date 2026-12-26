"use client";

import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

export type WelcomeBubbleProps = {
  /** "Haritada Ara" tıklanınca. Verilmezse ana sayfadaki haritaya gider. */
  onExplore?: () => void;
  /** "Sahiplenme Ekranına Git" tıklanınca. Verilmezse /isletmem açılır. */
  onClaimBusiness?: () => void;
};

const KEY = "kacpuan_intro_v1";
type Step = "start" | "customer" | "owner";

const primary = "rounded-lg bg-[#00b8d9] px-3 py-2 text-sm font-semibold text-[#08111f] hover:bg-[#2fd0ea]";
const secondary = "rounded-lg border border-[#ffd43b] px-3 py-2 text-sm font-semibold text-[#ffd43b] hover:bg-[#ffd43b]/10";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd43b]";

function Bubble({ onExplore, onClaimBusiness }: WelcomeBubbleProps) {
  const router = useRouter();
  const pathname = usePathname();
  // "waiting": sunucuda ve ilk çizimde hiçbir şey basılmaz (hydration uyumu)
  const [view, setView] = useState<"waiting" | "open" | "badge">("waiting");
  const [step, setStep] = useState<Step>("start");
  const [fromQr, setFromQr] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(KEY) !== null;
    } catch {
      // Depolama kapalıysa balon her ziyarette açılır
    }
    const timer = window.setTimeout(() => {
      const { pathname, search } = window.location;
      setFromQr(new URLSearchParams(search).get("ref") === "qr" || /^\/akhisar(\/|$)/.test(pathname));
      setView(seen ? "badge" : "open");
    }, seen ? 0 : 700);
    return () => window.clearTimeout(timer);
  }, []);

  function close() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Kaydedilemezse yalnızca bu ziyarette kapalı kalır
    }
    setView("badge");
    setStep("start");
  }

  function explore() {
    close();
    if (onExplore) return onExplore();
    const map = document.getElementById("harita");
    if (map) map.scrollIntoView({ behavior: "smooth", block: "center" });
    else router.push("/#harita");
  }

  function claim() {
    close();
    if (onClaimBusiness) return onClaimBusiness();
    router.push("/isletmem");
  }

  if (view === "waiting" || pathname.startsWith("/admin")) return null;

  if (view === "badge") {
    return (
      <button type="button" onClick={() => setView("open")} aria-label="Yardımı aç"
        className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[900] size-12 rounded-full border-2 border-[#00b8d9] bg-[#0c1626] text-xl font-extrabold text-[#ffd43b] shadow-[0_0_14px_rgba(0,184,217,0.55)] ${focus}`}>
        ?
      </button>
    );
  }

  const text = {
    start: fromQr
      ? "Aldığın hizmetten memnun musun? Tek tıkla puan ver veya işletmeni sahiplen."
      : "Selam 👋 Kaç Puan’da mahallendeki işletmelerin puanlarını ve gerçek yorumlarını haritada görebilirsin.",
    customer: "Hizmet aldığın yere puan verebilir, ustayı veya kafeyi saniyeler içinde kıyaslayabilirsin.",
    owner: "Profilin zaten haritada olabilir; ücretsiz sahiplenip bilgilerini güncelleyebilirsin.",
  }[step];

  return (
    <aside aria-label="Kaç Puan tanıtımı"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-[900] max-h-[30dvh] overflow-y-auto rounded-2xl rounded-br-sm border border-[#00b8d9] bg-[#0c1626] p-3 text-white shadow-[0_0_20px_rgba(0,184,217,0.35)] sm:left-auto sm:w-80">
      <div className="flex items-start gap-2">
        <p aria-live="polite" className="flex-1 text-sm font-medium leading-relaxed">{text}</p>
        <button type="button" onClick={close} aria-label="Kapat" className={`-mr-1 -mt-1 rounded-lg p-2 text-white/70 hover:text-white ${focus}`}>
          <X size={18} />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {step === "start" && (
          <>
            <button type="button" className={`${primary} ${focus}`} onClick={() => setStep("customer")}>Yakınımdakileri Gör</button>
            <button type="button" className={`${secondary} ${focus}`} onClick={() => setStep("owner")}>İşletmemi Sahiplen</button>
          </>
        )}
        {step === "customer" && <button type="button" className={`${primary} ${focus}`} onClick={explore}>Haritada Ara</button>}
        {step === "owner" && <button type="button" className={`${secondary} ${focus}`} onClick={claim}>Sahiplenme Ekranına Git</button>}
        <button type="button" onClick={close} className={`ml-auto px-1 py-1 text-xs text-white/70 underline ${focus}`}>Atla</button>
      </div>
    </aside>
  );
}

export default function WelcomeBubble(props: WelcomeBubbleProps) {
  return (
    <Suspense fallback={null}>
      <Bubble {...props} />
    </Suspense>
  );
}