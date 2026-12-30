import { sayfaOku, SAYFALAR } from "@/maliyet/piyasa";
import type { PiyasaFiyat } from "@/maliyet/tipler";

// Kaynak sayfalar günde bir okunur; adresler sabittir, istekten adres alınmaz.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const l = await Promise.allSettled(
    SAYFALAR.map(async ({ sayfa, adres }) => {
      const y = await fetch(adres, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(12_000) });
      if (!y.ok) throw new Error(String(y.status));
      return sayfaOku(sayfa, await y.text());
    }),
  );
  const fiyatlar: PiyasaFiyat[] = l.flatMap((x) => (x.status === "fulfilled" ? x.value : []));
  const okunamayan = SAYFALAR.filter((_, i) => l[i].status === "rejected" || !(l[i] as PromiseFulfilledResult<PiyasaFiyat[]>).value.length).map((x) => x.adres);
  return Response.json({ fiyatlar, okunamayan }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
