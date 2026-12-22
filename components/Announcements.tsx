const ITEMS = [
  ["Aylık puan yenilenmesi", "Puanlar her ayın başında yeniden başlar. Geçmiş ayların özetleri işletme kartında kalır."],
  ["Yeni mahalle ve sektörler", "Açılan yeni bölgeler ve sektörler burada duyurulacak."],
  ["Moderasyon", "Yorumlar hemen yayınlanır. Küfür ve hakaret içerenler kaydedilmez; kurallara aykırı olanlar kaldırılabilir."],
];

export default function Announcements() {
  return (
    <section aria-labelledby="duyurular" className="mx-auto w-full max-w-5xl p-4">
      <div className="rounded-2xl border-l-4 border-sun bg-surface p-4">
        <h2 id="duyurular" className="text-lg font-bold">Duyurular</h2>
        <ul className="mt-2 divide-y divide-ink/10">
          {ITEMS.map(([title, text]) => (
            <li key={title} className="py-2 text-sm">
              <p className="font-semibold">{title}</p>
              <p className="text-ink/70">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
