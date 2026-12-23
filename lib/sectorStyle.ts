const STYLES: Record<string, { emoji: string; color: string }> = {
  "Kafe": { emoji: "☕", color: "#92400e" },
  "Restoran": { emoji: "🍽️", color: "#dc2626" },
  "Berber / Kuaför": { emoji: "✂️", color: "#7c3aed" },
  "Güzellik Salonu": { emoji: "💅", color: "#db2777" },
  "Market": { emoji: "🛒", color: "#16a34a" },
  "Fırın / Pastane": { emoji: "🥐", color: "#d97706" },
  "Eczane": { emoji: "💊", color: "#e11d48" },
  "Sağlık / Klinik": { emoji: "🩺", color: "#0891b2" },
  "Oto Servis": { emoji: "🔧", color: "#475569" },
  "Otel / Pansiyon": { emoji: "🏨", color: "#2563eb" },
  "Spor Salonu": { emoji: "🏋️", color: "#ea580c" },
  "Giyim": { emoji: "👕", color: "#4f46e5" },
  "Veteriner": { emoji: "🐾", color: "#65a30d" },
  "Kırtasiye": { emoji: "✏️", color: "#ca8a04" },
  "Kuru Temizleme": { emoji: "🧺", color: "#0d9488" },
};

export const sectorStyle = (sector: string) =>
  STYLES[sector] ?? { emoji: "📍", color: "#64748b" };