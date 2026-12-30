import type { PiyasaAnahtar, PiyasaFiyat } from "./tipler";

/**
 * Piyasa fiyatı: yalnızca kullanım şartı kaynak göstererek kısa alıntıya izin veren
 * sayfa okunur ve yalnızca aşağıdaki satırlar alınır. Bakanlık birim fiyat listesi
 * bilerek YOK: erişim beyanı, yazılı izin olmadan programlarda kullanımı yasaklıyor.
 */
const KOK = "https://ustahesapla.com/fiyatlar/";
const KAYNAK = "ustahesapla.com";

interface Kural {
  anahtar: PiyasaAnahtar;
  sayfa: string;
  /** Tablo başlığında geçmesi gereken sözler: fiyatın birimi ve KDV durumu değişirse satır okunmaz */
  baslik: RegExp;
  sutun: RegExp;
  satir: RegExp;
  /** Kaynaktaki rakamı kalemin birimine ve KDV hariç hâle çevirir */
  carpan: number;
  /** Bu aralığın dışındaki rakam yanlış okuma sayılır */
  sinir: [number, number];
  not?: string;
}

export const KURALLAR: Kural[] = [
  { anahtar: "grobeton", sayfa: "hazir-beton-fiyatlari/", baslik: /KDV Hariç m³/, sutun: /KDV Hariç m³/, satir: /^C16/, carpan: 1, sinir: [500, 30000] },
  { anahtar: "c30", sayfa: "hazir-beton-fiyatlari/", baslik: /KDV Hariç m³/, sutun: /KDV Hariç m³/, satir: /^C30/, carpan: 1, sinir: [500, 30000] },
  { anahtar: "c35", sayfa: "hazir-beton-fiyatlari/", baslik: /KDV Hariç m³/, sutun: /KDV Hariç m³/, satir: /^C35/, carpan: 1, sinir: [500, 30000] },
  { anahtar: "pompa", sayfa: "hazir-beton-fiyatlari/", baslik: /Ortalama kabul/, sutun: /Ortalama kabul/, satir: /pompa.*30 m³ ve üstü/i, carpan: 1, sinir: [20, 5000], not: "30 m³ üstü döküm" },
  { anahtar: "demir", sayfa: "insaat-demiri-fiyatlari/", baslik: /Malzeme \(KDV hariç\)/i, sutun: /KDV hariç/i, satir: /\(Ton\)/, carpan: 1, sinir: [5000, 300000], not: "İnce ve kalın demirin ortalaması" },
  { anahtar: "gazbeton15", sayfa: "ytong-gazbeton-fiyatlari/", baslik: /1 m² Fiyatı/, sutun: /1 m² Fiyatı/, satir: /^15'l/, carpan: 1 / 1.2, sinir: [50, 10000], not: "KDV düşüldü, örgü tutkalı hariç" },
  { anahtar: "gazbeton10", sayfa: "ytong-gazbeton-fiyatlari/", baslik: /1 m² Fiyatı/, sutun: /1 m² Fiyatı/, satir: /^10'l/, carpan: 1 / 1.2, sinir: [50, 10000], not: "KDV düşüldü, örgü tutkalı hariç" },
  { anahtar: "membran", sayfa: "su-yalitim-membrani-fiyatlari/", baslik: /KDV Hariç/, sutun: /KDV Hariç/, satir: /^[34] mm Polyester/, carpan: 0.2, sinir: [50, 5000], not: "3 mm ve 4 mm kat birlikte, astar hariç" },
  { anahtar: "kiremit", sayfa: "kiremit-fiyatlari/", baslik: /KDV Hariç/, sutun: /KDV Hariç/, satir: /^Marsilya Kiremit \(Adet\)/, carpan: 15, sinir: [50, 10000], not: "Marsilya, 15 adet/m², mahya hariç" },
];

export const SAYFALAR = [...new Set(KURALLAR.map((k) => k.sayfa))].map((s) => ({ sayfa: s, adres: KOK + s }));

const duz = (h: string) =>
  h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&(#0?39|#x27|apos|rsquo);/gi, "'").replace(/&amp;/g, "&").replace(/&#178;|&sup2;/g, "²").replace(/&#179;|&sup3;/g, "³").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

/** "2.900 - 3.350 TL" → [2900, 3350] */
export function aralik(s: string): [number, number] | undefined {
  const l = [...s.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g)].map((x) => Number(x[0].replace(/\./g, "").replace(",", ".")));
  if (!l.length || l.length > 2) return undefined;
  return [Math.min(...l), Math.max(...l)];
}

export function sayfaOku(sayfa: string, html: string): PiyasaFiyat[] {
  const tarih = html.match(/"dateModified":\s*"(\d{4}-\d{2}-\d{2})/)?.[1];
  const tablolar = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((t) => [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => duz(c[1]))));
  const cikti: PiyasaFiyat[] = [];
  for (const k of KURALLAR.filter((x) => x.sayfa === sayfa)) {
    for (const [baslik, ...satirlar] of tablolar) {
      if (!baslik || !k.baslik.test(baslik.join(" | "))) continue;
      const i = baslik.findIndex((x) => k.sutun.test(x));
      const l = satirlar.filter((r) => k.satir.test(r[0] ?? "")).flatMap((r) => aralik(r[i] ?? "") ?? []);
      if (!l.length) continue;
      const alt = Math.min(...l) * k.carpan;
      const ust = Math.max(...l) * k.carpan;
      if (alt < k.sinir[0] || ust > k.sinir[1]) break;
      const orta = (l.reduce((t, x) => t + x, 0) / l.length) * k.carpan;
      cikti.push({ anahtar: k.anahtar, alt: Math.round(alt), ust: Math.round(ust), fiyat: Math.round(orta), kaynak: KAYNAK, adres: KOK + sayfa, tarih, not: k.not });
      break;
    }
  }
  return cikti;
}
