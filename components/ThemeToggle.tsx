"use client";

import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      // Depolama kapalıysa tema yalnızca bu ziyarette geçerli olur
    }
  }
  // Görünüm CSS ile belirlenir; böylece hydration uyuşmazlığı olmaz
  return (
    <button type="button" onClick={toggle} aria-label="Açık / koyu temayı değiştir"
      className="relative h-8 w-14 shrink-0 rounded-full border border-ink/20 bg-page dark:bg-brand/30">
      <span className="absolute left-0.5 top-0.5 flex size-6.5 items-center justify-center rounded-full bg-sun text-navy transition-transform duration-200 dark:translate-x-6 dark:bg-surface dark:text-ink">
        <Sun size={15} className="dark:hidden" />
        <Moon size={15} className="hidden dark:block" />
      </span>
    </button>
  );
}
