"use client";

import { useSyncExternalStore } from "react";

export type Lang = "tr" | "en";
const KEY = "lang";

function subscribe(notify: () => void) {
  window.addEventListener("langchange", notify);
  return () => window.removeEventListener("langchange", notify);
}

function read(): Lang {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "tr";
  } catch {
    return document.documentElement.lang === "en" ? "en" : "tr";
  }
}

export function setLang(lang: Lang) {
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Depolama kapalıysa seçim yalnızca bu ziyarette geçerli olur
  }
  window.dispatchEvent(new Event("langchange"));
}

/** t("Türkçe", "English") seçili dile göre metni döndürür. Sunucu her zaman Türkçe basar. */
export function useLang() {
  const lang = useSyncExternalStore(subscribe, read, () => "tr" as Lang);
  return { lang, t: (tr: string, en: string) => (lang === "en" ? en : tr) };
}
