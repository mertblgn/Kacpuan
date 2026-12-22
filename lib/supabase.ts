import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** İstemci bileşenleri ("use client") için Supabase client. */
export function createClient() {
  if (!url || !key) {
    throw new Error("Supabase ortam değişkenleri eksik. .env.local dosyasını kontrol edin.");
  }
  return createBrowserClient(url, key);
}