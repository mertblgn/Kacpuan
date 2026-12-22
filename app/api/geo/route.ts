import { NextResponse, type NextRequest } from "next/server";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

// Nominatim kuralı: saniyede en fazla 1 istek, kimliği belli User-Agent ve önbellek.
let nextSlot = 0;

export async function GET(request: NextRequest) {
  const input = request.nextUrl.searchParams;
  const q = input.get("q")?.slice(0, 200);
  const lat = Number(input.get("lat") ?? NaN);
  const lon = Number(input.get("lon") ?? NaN);
  if (!q && !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const params = new URLSearchParams({ format: "jsonv2", "accept-language": "tr", addressdetails: "1" });
  if (q) {
    params.set("q", q);
    params.set("countrycodes", "tr");
    params.set("limit", "1");
  } else {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
    params.set("zoom", "18");
  }

  const wait = Math.max(0, nextSlot - Date.now());
  if (wait > 5000) return NextResponse.json({ error: "Yoğunluk" }, { status: 429 });
  nextSlot = Date.now() + wait + 1100;
  await new Promise((r) => setTimeout(r, wait));

  const res = await fetch(`https://nominatim.openstreetmap.org/${q ? "search" : "reverse"}?${params}`, {
    headers: { "User-Agent": `${SITE_NAME.replace("ç", "c")}/1.0 (${CONTACT_EMAIL})` },
    next: { revalidate: 604800 },
  });
  if (!res.ok) return NextResponse.json({ error: "Konum servisi yanıt vermedi" }, { status: 502 });
  return NextResponse.json(await res.json());
}
