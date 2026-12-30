import { eksik1, eksik2, eksik3 } from "@/engine/bos";
import { hesapla, onerilenKattaDaire } from "@/engine/hesap";
import type { TeklifGirdisi, TeklifSonucu } from "@/engine/types";
import { teklifNo } from "./bina";

/** Teklif modülünün tarayıcıdaki kaydı */
export const TEKLIF_ANAHTARI = "kisa-teklif:girdi:v2";

export type OkunanTeklif = { g: TeklifGirdisi; s: TeklifSonucu; no: string } | { neden: string };

export function teklifOku(): OkunanTeklif {
  let g: TeklifGirdisi;
  try {
    const k = localStorage.getItem(TEKLIF_ANAHTARI);
    if (!k) return { neden: "Bu tarayıcıda kayıtlı teklif yok." };
    g = JSON.parse(k, (_, v) => (v === null ? NaN : v)) as TeklifGirdisi;
    const eksik = [...eksik1(g), ...eksik2(g), ...eksik3(g)];
    if (eksik.length) return { neden: `Teklifte ${eksik.length} bilgi eksik; önce teklif modülünde tamamlayın.` };
    const h = g.kurgu.kattaDaire > 0 ? g : { ...g, kurgu: { ...g.kurgu, kattaDaire: onerilenKattaDaire(g) } };
    const s = hesapla(h);
    if (s.uyarilar.some((u) => u.seviye === "hata")) return { neden: "Teklifteki bina hesabında düzeltilmesi gereken hata var." };
    return { g, s, no: teklifNo(g) };
  } catch {
    return { neden: "Kayıtlı teklif okunamadı." };
  }
}

/**
 * Maliyet sonucunu teklifin kâr hesabına yazar. Teklif, bodrumu da aynı m² fiyatıyla
 * çarptığı için toplam, teklifin saydığı bütün alana bölünür; çarpınca aynı toplam çıkar.
 * Genel gider maliyetin içinde olduğundan "diğer giderler" sıfırlanır.
 */
export function teklifeYaz(o: Extract<OkunanTeklif, { g: TeklifGirdisi }>, toplam: number, proje: string): number {
  const alan = o.s.kullanilanEmsal * o.g.katsayilar.brutEmsal + o.s.gereksinim.bodrumAlani;
  const brutM2 = Math.round((toplam / alan) * 100) / 100;
  localStorage.setItem(TEKLIF_ANAHTARI, JSON.stringify({ ...o.g, maliyet: { ...o.g.maliyet, brutM2, digerOran: 0, kaynak: proje } }));
  return brutM2;
}
