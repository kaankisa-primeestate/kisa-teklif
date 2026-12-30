import { mevcutUret } from "../hesap";
import type { TeklifGirdisi } from "../types";

/**
 * Bostancı 3210 Ada 54 Parsel. İmar değerleri belediye yazısından (25.03.2022),
 * parsel alanı ve mevcut bölüm sayıları kullanıcıdan. Eski daire brütü (100 m²)
 * ve ticari şartlar örnek değerdir.
 */
export const ornek3210: TeklifGirdisi = {
  projeAdi: "Bostancı 3210/54",
  tarih: "2026-12-18",
  parsel: {
    il: "İstanbul",
    ilce: "Kadıköy",
    mahalle: "Bostancı",
    sokak: "Gümüşçü Sk.",
    pafta: "163",
    ada: "3210",
    parsel: "54",
    tapuAlani: 996.08,
    hisse: 1,
    terk: 0,
    taks: 0.35,
    kaks: 2.07,
    yencok: 15,
    nizam: "Ayrık",
  },
  mevcut: mevcutUret({ zeminDukkan: 3, dukkanBrut: 40, zeminDaire: 1, ustKat: 9, kattaDaire: 2, daireBrut: 100 }),
  kurgu: { kattaDaire: 2, catiDubleks: true, catiAlani: 30, artan: ["dukkan", "dubleks"], malikDukkanEmsal: 40 },
  paylasim: { malikOrani: 0.6, hedefNet: 90, m2FiyatNet: 220000 },
  katsayilar: { brutEmsal: 1.3, netBrut: 0.8 },
  ticari: {
    sureAy: 18,
    kiraAylik: 50000,
    tasinma: 50000,
    teminatMektubu: 25000000,
    ipotek: 50000000,
    gecikme: "Geciken her ay için kira tutarı kadar",
    yarisiBizden: true,
  },
  firma: { unvan: "Kısa İnşaat", yetkili: "", telefon: "", adres: "" },
};
