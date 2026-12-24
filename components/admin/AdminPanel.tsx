"use client";

import Link from "next/link";
import { useState } from "react";
import ThemeToggle from "../ThemeToggle";
import AnnouncementsAdmin from "./AnnouncementsAdmin";
import Claims from "./Claims";
import Businesses from "./Businesses";
import Disputes from "./Disputes";
import Feedback from "./Feedback";
import Reports from "./Reports";
import Users from "./Users";

const TABS = ["İtirazlar", "İşletmeler", "Raporlar", "Kullanıcılar", "Duyurular", "Geri bildirim", "Sahiplenme", "Trafik"] as const;

export default function AdminPanel() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("İtirazlar");
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold">Yönetim paneli</h1>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/" className="text-sm underline">Siteye dön</Link>
        </div>
      </header>
      <nav className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-current={tab === t}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === t ? "bg-brand text-navy" : "bg-surface"}`}>
            {t}
          </button>
        ))}
      </nav>
      {tab === "İtirazlar" && <Disputes />}
      {tab === "İşletmeler" && <Businesses />}
      {tab === "Raporlar" && <Reports />}
      {tab === "Kullanıcılar" && <Users />}
      {tab === "Duyurular" && <AnnouncementsAdmin />}
      {tab === "Geri bildirim" && <Feedback />}
      {tab === "Sahiplenme" && <Claims />}
      {tab === "Trafik" && (
        <section className="card space-y-2">
          <h2 className="font-semibold">Ziyaretçi trafiği</h2>
          <p className="text-sm">Ziyaretçi ve sayfa görüntüleme sayıları Vercel Web Analytics’te tutulur. Panelde projenizi açıp Analytics sekmesine girin.</p>
          <a className="btn inline-block" href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">Vercel panelini aç</a>
        </section>
      )}
    </main>
  );
}