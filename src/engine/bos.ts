import type { Parsel, TeklifGirdisi } from "./types";

export const PARSEL_ADLARI: Record<keyof Parsel, string> = {
  il: "İl", ilce: "İlçe", mahalle: "Mahalle", sokak: "Sokak", pafta: "Pafta", ada: "Ada", parsel: "Parsel",
  tapuAlani: "Tapu alanı", hisse: "Hisse oranı", terk: "Yola terk", taks: "TAKS", kaks: "KAKS", yencok: "Yençok",
  nizam: "Nizam", cekmeOn: "Ön bahçe", cekmeYan: "Yan bahçe", cekmeArka: "Arka bahçe",
  en: "Parsel cephesi", boy: "Parsel derinliği", mevcutIskan: "Eski iskân alanı",
};

/** Bugünün tarihi, yerel saatle (YYYY-AA-GG). */
export function bugun(): string {
  const d = new Date();
  const iki = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

/**
 * Yeni teklifin başlangıç hâli. Projeye özgü her alan boştur (sayılar NaN).
 * Yalnızca yöntemin varsayılanları doludur: brüt/emsal 1,30, net/brüt 0,80,
 * dubleks çatı katı 30 m², giriş holü ve merdiven kulesi 12’şer m² emsal, hisse 1, terk 0.
 */
export function bosGirdi(): TeklifGirdisi {
  return {
    projeAdi: "",
    kontrol: {},
    tarih: bugun(),
    parsel: { il: "", ilce: "", mahalle: "", sokak: "", pafta: "", ada: "", parsel: "", tapuAlani: NaN, hisse: 1, terk: 0, taks: NaN, kaks: NaN, yencok: NaN, nizam: "" },
    mevcut: [],
    kurgu: { kattaDaire: NaN, catiDubleks: true, catiAlani: 30, zeminArtaniDukkan: true, malikDukkanEmsal: NaN, girisEmsal: 12, kuleEmsal: 12 },
    paylasim: { malikOrani: NaN, dagitim: "esit" },
    katsayilar: { brutEmsal: 1.3, netBrut: 0.8 },
    ticari: { sureAy: NaN, kiraAylik: NaN, tasinma: NaN, teminatMektubu: NaN, ipotek: NaN, gecikme: "", yarisiBizden: false },
    firma: { unvan: "Kısa İnşaat", yetkili: "", telefon: "", adres: "" },
  };
}

const sayi = (x: number | undefined) => x !== undefined && Number.isFinite(x) && x > 0;
const metin = (x: string | undefined) => !!x && x.trim().length > 0;

/** Teklif dosyası çıkmadan önce doldurulması gereken alanlar. */
export function eksikler(g: TeklifGirdisi): string[] {
  const e: string[] = [];
  const p = g.parsel;
  if (!metin(p.il)) e.push("İl");
  if (!metin(p.ilce)) e.push("İlçe");
  if (!metin(p.mahalle)) e.push("Mahalle");
  if (!metin(p.ada)) e.push("Ada");
  if (!metin(p.parsel)) e.push("Parsel");
  if (!sayi(p.tapuAlani)) e.push("Tapu alanı");
  if (!sayi(p.taks)) e.push("TAKS");
  if (!sayi(p.kaks) && p.kaks !== 0) e.push("KAKS (planda yoksa 0 yazın)");
  if (!sayi(p.yencok)) e.push("Yençok");
  if (!g.mevcut.some((b) => b.kullanim === "daire")) e.push("Mevcut bina listesi (en az bir daire)");
  if (g.mevcut.some((b) => !(b.brut > 0))) e.push("Mevcut bölümlerin brüt m²'si");
  if (!sayi(g.kurgu.kattaDaire)) e.push("Katta daire sayısı");
  if (g.mevcut.some((b) => b.kullanim === "dukkan") && !sayi(g.kurgu.malikDukkanEmsal)) e.push("Malik dükkânı emsal alanı");
  if (g.kurgu.catiDubleks && !sayi(g.kurgu.catiAlani)) e.push("Çatı katı emsal alanı");
  if (!sayi(g.paylasim.malikOrani)) e.push("Malik oranı");
  if (g.paylasim.hedefNet !== undefined && !sayi(g.paylasim.m2FiyatNet)) e.push("m² satış fiyatı (hedef net alan girildiği için)");
  if (!sayi(g.ticari.sureAy)) e.push("İnşaat süresi");
  if (!(Number.isFinite(g.ticari.kiraAylik) && g.ticari.kiraAylik >= 0)) e.push("Aylık kira");
  if (!(Number.isFinite(g.ticari.tasinma) && g.ticari.tasinma >= 0)) e.push("Taşınma yardımı");
  if (!sayi(g.ticari.teminatMektubu)) e.push("Teminat mektubu");
  if (!metin(g.firma.unvan)) e.push("Firma unvanı");
  for (const [k, v] of Object.entries(g.kontrol ?? {})) {
    if (!v) continue;
    const ad = PARSEL_ADLARI[k as keyof Parsel] ?? k;
    e.push(v.durum === "belirsiz" ? `${ad}: belgeden kontrol edilip onaylanmalı` : `${ad}: belgeden okunamadı, elle girilmeli`);
  }
  return e;
}
