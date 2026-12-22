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
  // İkon CSS ile seçilir; böylece hydration uyuşmazlığı olmaz
  return (
    <button type="button" onClick={toggle} aria-label="Açık / koyu temayı değiştir" className="rounded-lg p-2">
      <Moon size={20} className="dark:hidden" />
      <Sun size={20} className="hidden dark:block" />
    </button>
  );
}
