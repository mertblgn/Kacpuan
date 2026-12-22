import type { Metadata, Viewport } from "next";
import { SITE_NAME } from "@/lib/site";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = { title: SITE_NAME, description: "Mahallendeki işletmelerin aylık puanları" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

// Sayfa boyanmadan önce çalışır: kayıtlı tema, yoksa cihaz tercihi
const themeScript = `(function(){var t;try{t=localStorage.getItem("theme")}catch(e){}
if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
