import type { NextRequest } from "next/server";

/**
 * Geçici: Bakanlığın herkese açık fiyat listesine yayın sunucusundan ulaşılıp
 * ulaşılmadığını sınar. Yalnızca aşağıdaki sabit adresleri okur.
 */
export const preferredRegion = "fra1";
export const maxDuration = 60;

const KAYNAK: Record<string, string> = {
  liste: "https://yfk.csb.gov.tr/aylik-guncel-rayic-ve-birim-fiyat-listeleri-i-113351",
  aralik: "https://yfk.csb.gov.tr/2026-yilina-ait-guncellenmis-aylik-rayic-ve-birim-fiyat-listeleri-aralik-ayi-03-aralik-2026-tarihinde-yayinlanmis-olup-01-aralik-2026-tarihinden-itibaren-gecerlidir-115135",
  insaat: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-Aral-k-n-aat-Birim-Fiyat-20261203133425.pdf",
};
const PARCA = 4_000_000;

export async function GET(request: NextRequest) {
  const url = KAYNAK[request.nextUrl.searchParams.get("k") ?? ""];
  if (!url) return Response.json({ hata: "bilinmeyen kaynak" }, { status: 404 });
  const parca = Number(request.nextUrl.searchParams.get("p") ?? 0);
  try {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(50_000) });
    const b = await r.arrayBuffer();
    return new Response(b.slice(parca * PARCA, (parca + 1) * PARCA), {
      headers: { "content-type": "application/octet-stream", "x-durum": String(r.status), "x-boyut": String(b.byteLength) },
    });
  } catch (e) {
    const n = e as Error & { cause?: { code?: string; message?: string } };
    return Response.json({ hata: n.message, neden: n.cause?.code, ayrinti: n.cause?.message }, { status: 502 });
  }
}
