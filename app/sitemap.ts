import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { createClient } from "@supabase/supabase-js";

const slug = (s: string) =>
  s.toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => "cgiosu"["çğıöşü".indexOf(c)])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!,
  );
  const { data, error } = await supabase.rpc("seo_pages");
  if (error) throw new Error(error.message);

  const pages = data as { il: string; ilce: string; sector: string }[];
  return [
    { url: "https://kacpuan.com.tr" },
    ...pages.map((p) => ({
      url: `https://kacpuan.com.tr/sehir/${slug(p.il)}/${slug(p.ilce)}/${slug(p.sector)}`,
    })),
  ];
}