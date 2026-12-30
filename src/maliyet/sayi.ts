/** Türkçe yazılmış sayıyı okur: "3.600,50", "3600.5", "1.250.000". Okunamazsa NaN, boşsa tanımsız. */
export function sayiOku(s: string): number | undefined {
  const t = s.replace(/[\s₺]|TL/gi, "");
  if (!t) return undefined;
  if (!/^\d[\d.,]*$|^,\d+$/.test(t)) return NaN;
  if (t.includes(",")) return /^[\d.]*,\d*$/.test(t) ? Number(t.replace(/\./g, "").replace(",", ".")) : NaN;
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ""));
  return Number(t);
}

export const sayiYaz = (x: number | undefined, basamak = 2) => (x === undefined || !Number.isFinite(x) ? "" : x.toLocaleString("tr-TR", { maximumFractionDigits: basamak }));
export const lira = (x: number) => `${Math.round(x).toLocaleString("tr-TR")} TL`;
export const tarihYaz = (t?: string) => (t ? t.split("-").reverse().join(".") : "");
/** Tarihin üzerinden geçen gün */
export const yas = (t: string | undefined, bugun: string) => (t ? Math.round((Date.parse(bugun) - Date.parse(t)) / 86400000) : 0);
