import type { Metadata, Viewport } from "next";
import { SITE_NAME } from "@/lib/site";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import WelcomeBubble from "@/components/WelcomeBubble"; // diğer importların yanına
<WelcomeBubble />                                       // {children} satırının altına

const title = `${SITE_NAME} | Mahallendeki İşletmelerin Güncel Puanları`;
const description =
  "Berber, restoran, oto servis ve daha fazlası. İlçeni seç, haritada bu ayın puanlarını gör, yorumları oku ve sen de puan ver.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.kacpuan.com.tr"),
  title,
  description,
  openGraph: {
    title,
    description,
    url: "/",
    siteName: SITE_NAME,
    locale: "tr_TR",
    type: "website",
  },
};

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