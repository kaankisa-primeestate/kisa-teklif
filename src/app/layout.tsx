import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import "./dosya.css";

export const metadata: Metadata = {
  title: "Kısa İnşaat · Ön Teklif",
  description: "Kentsel dönüşüm ön teklif ve paylaşım hesabı",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body className="bg-slate-50 font-sans text-sm text-slate-900 antialiased print:bg-white">{children}</body>
    </html>
  );
}
