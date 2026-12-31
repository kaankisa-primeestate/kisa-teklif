import type { Bina, Olcu, ResmiBedel } from "./tipler";

/**
 * Yapı Denetimi Uygulama Yönetmeliği madde 26. Birim maliyet her 1 Ocak'ta
 * güncellenir: yeni yılda bu iki satır değiştirilir. Tutarlar KDV hariçtir.
 */
export const YAPI_DENETIM_YILI = 2026;
const BIRIM = { sinif3: 19392, sinif4: 32320 };

/** Satır: öngörülen süre (yıl); sütun: 1.000 m²'ye kadar, 50.000 m²'ye kadar, üstü */
const ORAN = [
  [1.75, 1.5, 1.25],
  [1.84, 1.58, 1.31],
  [1.93, 1.65, 1.38],
  [2.03, 1.74, 1.45],
  [2.13, 1.82, 1.52],
];
const ADRES = "https://www.yapidenetimbirligi.org/bedel-hesapla";
const tr = (x: number) => x.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/**
 * m² başına bedel. Konut 30,50 m yapı yüksekliğine kadar III., üstünde IV. sınıftır.
 * Konutsuz binanın sınıfı kullanıma bağlı, 5 yılı aşan süre tabloda yok: ikisinde de kullanıcıya sorulur.
 */
export function yapiDenetim(b: Bina, o: Olcu): ResmiBedel | undefined {
  const yil = Math.ceil((b.sureAy ?? 0) / 12);
  if (!b.daire || yil < 1 || yil > ORAN.length || !(o.toplam > 0)) return undefined;
  const oran = ORAN[yil - 1][o.toplam <= 1000 ? 0 : o.toplam <= 50000 ? 1 : 2];
  const [sinif, birim] = o.yapiYuksekligi <= 30.5 ? ["III.", BIRIM.sinif3] as const : ["IV.", BIRIM.sinif4] as const;
  return {
    fiyat: Math.round(birim * oran) / 100,
    ad: `${YAPI_DENETIM_YILI} tarifesi: ${sinif} sınıf ${tr(birim)} TL × %${tr(oran)} (${yil} yıl)${o.toplam <= 500 ? ". 500 m²'ye kadar oran %3,5'e çıkabilir" : ""}`,
    adres: ADRES,
  };
}
