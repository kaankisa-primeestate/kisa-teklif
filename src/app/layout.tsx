import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kısa İnşaat · Ön Teklif",
  description: "Kentsel dönüşüm ön teklif ve paylaşım hesabı",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
