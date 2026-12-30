import type { NextRequest } from "next/server";
import { csbIndir } from "@/server/bakanlik";

/**
 * Geçici: Bakanlığın herkese açık fiyat listesine yayın sunucusundan ulaşılıp
 * ulaşılmadığını sınar. Yalnızca aşağıdaki sabit adresleri okur.
 */
export const maxDuration = 60;

const KAYNAK: Record<string, string> = {
  liste: "https://yfk.csb.gov.tr/aylik-guncel-rayic-ve-birim-fiyat-listeleri-i-113351",
  yillar: "https://yfk.csb.gov.tr/birim-fiyatlar-i-100468",
  irayic: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-Aral-k-n-aat-Rayi-20261203133323.pdf",
  makine: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-ARALIK-AYI-G-NCEL-MAK-NE-TES-SAT-F-YAT-L-STES-20261203133441.pdf",
  mrayic: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-ARALIK-AYI-G-NCEL-RAY-F-YAT-L-STES-20261203133353.pdf",
  elektrik: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-aral-k-elektrik-birim-fiyatlar-20261203133456.pdf",
  erayic: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-aral-k-elektrik-rayi-leri-20261203133411.pdf",
  aralik: "https://yfk.csb.gov.tr/2026-yilina-ait-guncellenmis-aylik-rayic-ve-birim-fiyat-listeleri-aralik-ayi-03-aralik-2026-tarihinde-yayinlanmis-olup-01-aralik-2026-tarihinden-itibaren-gecerlidir-115135",
  insaat: "https://webdosya.csb.gov.tr/v2/yfk/2026/12/2026-Aral-k-n-aat-Birim-Fiyat-20261203133425.pdf",
};
const PARCA = 4_000_000;

export async function GET(request: NextRequest) {
  const url = KAYNAK[request.nextUrl.searchParams.get("k") ?? ""];
  if (!url) return Response.json({ hata: "bilinmeyen kaynak" }, { status: 404 });
  const parca = Number(request.nextUrl.searchParams.get("p") ?? 0);
  try {
    const { durum, veri: b } = await csbIndir(url);
    return new Response(new Uint8Array(b.subarray(parca * PARCA, (parca + 1) * PARCA)), {
      headers: { "content-type": "application/octet-stream", "x-durum": String(durum), "x-boyut": String(b.byteLength) },
    });
  } catch (e) {
    return Response.json({ hata: (e as Error).message, kod: (e as { code?: string }).code }, { status: 502 });
  }
}
