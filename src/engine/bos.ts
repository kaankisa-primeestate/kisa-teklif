import type { Parsel, TeklifGirdisi } from "./types";

export const PARSEL_ADLARI: Record<keyof Parsel, string> = {
  il: "İl", ilce: "İlçe", mahalle: "Mahalle", sokak: "Sokak", pafta: "Pafta", ada: "Ada", parsel: "Parsel",
  tapuAlani: "Tapu alanı", hisse: "Hisse oranı", terk: "Yola terk", taks: "TAKS", kaks: "KAKS", yencok: "Yençok",
  nizam: "Nizam", cekmeOn: "Ön bahçe", cekmeYan: "Yan bahçe", cekmeArka: "Arka bahçe",
  en: "Parsel cephesi", boy: "Parsel derinliği", mevcutIskan: "Eski iskân alanı",
  katYuksekligi: "Kat yüksekliği", zeminYuksekligi: "Zemin yüksekliği", bahceYapilanKat: "Bahçe kat esası",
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
 * diğer giderler %15, hedef kâr %20, küçülme sınırı %25, dubleks çatı katı 30 m², giriş holü ve merdiven kulesi 12’şer m² emsal, hisse 1, terk 0.
 */
export function bosGirdi(): TeklifGirdisi {
  return {
    projeAdi: "",
    kontrol: {},
    tarih: bugun(),
    parsel: { il: "", ilce: "", mahalle: "", sokak: "", pafta: "", ada: "", parsel: "", tapuAlani: NaN, hisse: 1, terk: 0, taks: NaN, kaks: NaN, yencok: NaN, nizam: "" },
    mevcut: [],
    kurgu: { kattaDaire: NaN, catiDubleks: true, catiAlani: 30, malikDukkanEmsal: NaN, girisEmsal: 12, kuleEmsal: 12 },
    paylasim: { malikOrani: NaN, dagitim: "eskiM2", kuculmeSiniri: 0.25 },
    maliyet: { digerOran: 0.15, hedefKar: 0.2 },
    katsayilar: { brutEmsal: 1.3, netBrut: 0.8 },
    ticari: { sureAy: NaN, kiraAylik: NaN, tasinma: NaN, teminatMektubu: NaN, ipotek: NaN, gecikme: "", yarisiBizden: false },
    firma: { unvan: "Kısa İnşaat", yetkili: "", telefon: "", adres: "" },
  };
}

const sayi = (x: number | undefined) => x !== undefined && Number.isFinite(x) && x > 0;
const metin = (x: string | undefined) => !!x && x.trim().length > 0;

/** 1. aşama: yapı hesabı için gereken alanlar */
export function eksik1(g: TeklifGirdisi): string[] {
  const e: string[] = [];
  const p = g.parsel;
  if (!metin(p.ilce)) e.push("İlçe");
  if (!metin(p.ada)) e.push("Ada");
  if (!metin(p.parsel)) e.push("Parsel");
  if (!sayi(p.tapuAlani)) e.push("Tapu alanı");
  if (!sayi(p.taks)) e.push("TAKS");
  if (!sayi(p.kaks) && p.kaks !== 0) e.push("KAKS (planda yoksa 0 yazın)");
  if (!sayi(p.yencok)) e.push("Yençok");
  for (const [k, v] of Object.entries(g.kontrol ?? {})) {
    if (!v) continue;
    const ad = PARSEL_ADLARI[k as keyof Parsel] ?? k;
    e.push(v.durum === "belirsiz" ? `${ad}: belgeden kontrol edilip onaylanmalı` : `${ad}: belgeden okunamadı, elle girilmeli`);
  }
  return e;
}

/** 2. aşama: mevcut bina */
export function eksik2(g: TeklifGirdisi): string[] {
  const e: string[] = [];
  if (g.bina?.gruplar.some((x) => !Number.isInteger(x.katSayisi))) e.push("Normal kat sayısı");
  else if (!g.mevcut.some((b) => b.kullanim === "daire")) e.push("Mevcut bina (en az bir daire)");
  const nolar = (l: { no: number }[]) => (l.length > 6 ? `${l.length} bölüm` : `BB ${l.map((b) => b.no).join(", ")}`);
  const alansiz = g.mevcut.filter((b) => !(b.brut > 0) && !(b.net && b.net > 0));
  if (alansiz.length) e.push(`Net ya da brüt m² (${nolar(alansiz)})`);
  const ters = g.mevcut.filter((b) => b.net && b.brut > 0 && b.net > b.brut);
  if (ters.length) e.push(`Net alan brütten büyük (${nolar(ters)})`);
  const tekrar = g.mevcut.filter((b, i) => g.mevcut.findIndex((x) => x.no === b.no) !== i);
  if (tekrar.length) e.push(`Aynı bölüm numarası iki kez girilmiş (BB ${[...new Set(tekrar.map((b) => b.no))].join(", ")})`);
  if (g.mevcut.some((b) => !Number.isInteger(b.no) || !Number.isInteger(b.kat))) e.push("Bölüm numarası ve kat tam sayı olmalı");
  return e;
}

/** 3. aşama: paylaşım ve yeni bina. Katta daire sayısı boşsa program önerir. */
export function eksik3(g: TeklifGirdisi): string[] {
  const e: string[] = [];
  if (!(sayi(g.paylasim.malikOrani) && g.paylasim.malikOrani < 1)) e.push("Malik oranı (%0 ile %100 arası)");
  if (g.kurgu.catiDubleks && !sayi(g.kurgu.catiAlani)) e.push("Çatı katı emsal alanı");
  if ((sayi(g.paylasim.hedefNet) || sayi(g.paylasim.hedefEskiOran)) && !sayi(g.paylasim.m2FiyatNet)) e.push("m² satış fiyatı (m² satışı seçildiği için)");
  return e;
}

/** Teklif dosyasına özgü alanlar */
export function eksikDosya(g: TeklifGirdisi): string[] {
  const e: string[] = [];
  if (!metin(g.parsel.il)) e.push("İl");
  if (!metin(g.parsel.mahalle)) e.push("Mahalle");
  if (!sayi(g.parsel.en) || !sayi(g.parsel.boy)) e.push("Parsel cephesi ve derinliği (bahçe mesafesi denetimi için)");
  if (!sayi(g.ticari.sureAy)) e.push("İnşaat süresi");
  if (!(Number.isFinite(g.ticari.kiraAylik) && g.ticari.kiraAylik >= 0)) e.push("Aylık kira");
  if (!(Number.isFinite(g.ticari.tasinma) && g.ticari.tasinma >= 0)) e.push("Taşınma yardımı");
  if (!sayi(g.ticari.teminatMektubu)) e.push("Teminat mektubu");
  if (!metin(g.firma.unvan)) e.push("Firma unvanı");
  return e;
}

/** Teklif dosyası çıkmadan önce doldurulması gereken bütün alanlar. */
export const eksikler = (g: TeklifGirdisi) => [...eksik1(g), ...eksik2(g), ...eksik3(g), ...eksikDosya(g)];
