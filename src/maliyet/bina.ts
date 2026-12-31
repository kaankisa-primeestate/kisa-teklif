import type { TeklifGirdisi, TeklifSonucu } from "@/engine/types";
import type { Bina, Katsayi, Olcu, Proje } from "./tipler";

export const KATSAYI: Katsayi = {
  beton: 0.4,
  demir: 50,
  kalip: 2.6,
  radyeKatBasi: 0.1,
  duvar: 1.2,
  acilik: 0.25,
  cepheKaplama: 0.3,
  netBrut: 0.8,
  banyoAlani: 5,
  mutfakAlani: 10,
  banyoDuvar: 20,
  mutfakMt: 6,
  icKapi: 5,
  balkonMt: 5,
  ortakOran: 0.12,
  kabarma: 1.25,
};

export const KATSAYI_BILGI: { k: keyof Katsayi; ad: string; birim?: string; yuzde?: boolean; not: string }[] = [
  { k: "beton", ad: "Beton (temel dahil)", birim: "m³/m²", not: "Yaygın pratik değer 0,38-0,40" },
  { k: "demir", ad: "Demir", birim: "kg/m²", not: "Pratik değerler 34-50; perdeli yüksek yapıda artar" },
  { k: "kalip", ad: "Kalıp", birim: "m²/m²", not: "Karkas yapı pratik değeri 2,60" },
  { k: "radyeKatBasi", ad: "Radye, kat başına", birim: "m", not: "Ön boyut kabulü; statik projede kesinleşir" },
  { k: "duvar", ad: "Duvar", birim: "m²/m²", not: "Dış ve iç duvar toplamı; pratik değer 1,20" },
  { k: "acilik", ad: "Cephede pencere oranı", yuzde: true, not: "Program kabulü; cephe çiziminden ölçün" },
  { k: "cepheKaplama", ad: "Cephede seramik oranı", yuzde: true, not: "Dolu cephenin kaplanan kısmı, kalanı boya" },
  { k: "netBrut", ad: "Net / brüt", not: "Dairelerin net alanı girilmemişse kullanılır" },
  { k: "banyoAlani", ad: "Banyo ya da WC zemini", birim: "m²", not: "Bir banyo için, program kabulü" },
  { k: "banyoDuvar", ad: "Banyo duvar seramiği", birim: "m²", not: "Bir banyo için, program kabulü" },
  { k: "mutfakAlani", ad: "Mutfak zemini", birim: "m²", not: "Bir daire için, program kabulü" },
  { k: "mutfakMt", ad: "Mutfak dolabı", birim: "m", not: "Bir daire için, program kabulü" },
  { k: "icKapi", ad: "İç kapı", birim: "adet", not: "Bir daire için, program kabulü" },
  { k: "balkonMt", ad: "Balkon korkuluğu", birim: "m", not: "Bir daire için, program kabulü" },
  { k: "ortakOran", ad: "Ortak alan payı", yuzde: true, not: "Merdiven ve kat holü, yer üstü alanın yüzdesi" },
  { k: "kabarma", ad: "Toprak kabarma", not: "Kazılan toprağın kamyondaki hacmi" },
];

export const bosBina = (): Bina => ({ kaynak: "elle", katYuksekligi: 3, asansor: 1, kalite: "orta", cati: "kiremit", isitma: "kombi", iksa: false, zeminIyilestirme: false, panjur: false });

export const bosProje = (id: string, ad = "Yeni proje"): Proje => ({
  id,
  ad,
  bina: bosBina(),
  katsayi: { ...KATSAYI },
  kayit: {},
  ek: [],
  oranlar: { genelGider: 0.1, beklenmeyen: 0.05, kdv: 0.2 },
});

const art = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x) && x > 0;
const s0 = (x: number | undefined) => (art(x) ? x : 0);

/** Hesabın başlaması için gerekenler */
export function eksikBina(b: Bina): string[] {
  const e: string[] = [];
  if (!art(b.katSayisi)) e.push("Kat sayısı");
  if (!art(b.katAlani)) e.push("Normal kat alanı");
  if (b.bodrumKat === undefined) e.push("Bodrum kat sayısı (yoksa 0)");
  if (art(b.bodrumKat) && !art(b.bodrumAlani)) e.push("Bodrum kat alanı");
  if (b.daire === undefined) e.push("Daire sayısı");
  if (art(b.daire) && !art(b.banyo)) e.push("Toplam banyo ve WC sayısı");
  if (art(b.dukkan) && !art(b.dukkanAlani)) e.push("Dükkân alanı");
  if (!art(b.merdiven)) e.push("Merdiven sayısı");
  if (!art(b.parselAlani)) e.push("Parsel alanı");
  if (b.yikimAlani === undefined) e.push("Yıkılacak bina alanı (yoksa 0)");
  if (!art(b.sureAy)) e.push("İnşaat süresi");
  if (!art(b.katYuksekligi)) e.push("Kat yüksekliği");
  return e;
}

export function binaUyarilari(b: Bina): string[] {
  const u: string[] = [];
  const zemin = art(b.zeminAlani) ? b.zeminAlani : s0(b.katAlani);
  if (art(b.parselAlani) && zemin > b.parselAlani) u.push("Zemin kat alanı parselden büyük.");
  if (art(b.parselAlani) && s0(b.bodrumAlani) > b.parselAlani) u.push("Bodrum kat alanı parselden büyük.");
  if (art(b.en) && art(b.boy) && art(b.katAlani) && Math.abs((b.en * b.boy) / b.katAlani - 1) > 0.25) u.push("Bina cephesi ile derinliğinin çarpımı kat alanından %25'ten fazla farklı; cephe metrajı yanılabilir.");
  if (art(b.daire) && art(b.banyo) && b.banyo < b.daire) u.push("Banyo ve WC sayısı daire sayısından az. Bütün binadaki toplam yazılmalı.");
  const ust = zemin + s0(b.katAlani) * Math.max(0, s0(b.katSayisi) - 1) + s0(b.catiKatAlani);
  if (s0(b.netKonut) + s0(b.dukkanAlani) > ust && ust > 0) u.push("Dairelerin net alanı ile dükkânların toplamı yer üstü inşaat alanını aşıyor.");
  const h = yapiYuksekligi(b);
  if (art(b.daire) && h > 21.5 && b.merdiven === 1) u.push(`Yapı yüksekliği bodrumlar dahil ${h.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} m. Yangın yönetmeliği 21,50 m'yi geçen konutta en az 2 merdiven istiyor.`);
  if (s0(b.katSayisi) >= 10) u.push("10 kat ve üstünde perde miktarı artar. Beton ve demir katsayılarını statik projeden ya da ön hesaptan alın.");
  if (!art(b.bodrumKat) && s0(b.katSayisi) >= 4 && !b.iksa) return u;
  if (s0(b.bodrumKat) >= 1 && !b.iksa) u.push("Bodrumlu yapıda komşu ya da yol yakınsa iksa gerekir. Zemin etüdüne göre iksayı işaretleyin.");
  return u;
}

/** Bodrum katlar ve çatı katı dahil bütün katların toplam yüksekliği (yangın yönetmeliği, madde 4) */
export const yapiYuksekligi = (b: Bina) => (s0(b.katSayisi) + s0(b.bodrumKat) + (art(b.catiKatAlani) ? 1 : 0)) * s0(b.katYuksekligi);

/** Binadan bütün kalemlerin kullandığı ölçüler. Bina alanları eksiksizken çağrılır. */
export function olculer(b: Bina, k: Katsayi): Olcu {
  const kat = s0(b.katSayisi);
  const plak = s0(b.katAlani);
  const zemin = art(b.zeminAlani) ? b.zeminAlani : plak;
  const cati = s0(b.catiKatAlani);
  const ustAlan = zemin + plak * Math.max(0, kat - 1) + cati;
  const bodrum = s0(b.bodrumKat) * s0(b.bodrumAlani);
  const toplam = ustAlan + bodrum;
  const taban = Math.max(plak, zemin);
  // Ölçü yoksa 1'e 1,5 oranlı dikdörtgen
  const kenar = Math.sqrt(plak / 1.5);
  const en = art(b.en) ? b.en : art(b.boy) ? plak / b.boy : kenar;
  const boy = art(b.boy) ? b.boy : plak / en;
  const cevre = 2 * (en + boy);
  const yukseklik = kat * b.katYuksekligi;
  // Çatı katı cephesi alanı oranında eklenir
  const cephe = cevre * yukseklik + (plak > 0 ? cevre * Math.sqrt(cati / plak) * b.katYuksekligi : 0);
  const pencere = cephe * k.acilik;
  const temelAlani = bodrum > 0 ? s0(b.bodrumAlani) : taban;
  const temelCevre = cevre * Math.sqrt(temelAlani / plak);
  const temelKalinlik = Math.max(0.5, k.radyeKatBasi * (kat + s0(b.bodrumKat)));
  const kaziDerinlik = s0(b.bodrumKat) * b.katYuksekligi + temelKalinlik + 0.2;
  const beton = toplam * k.beton;
  const radye = temelAlani * temelKalinlik;
  const netKonut = art(b.daire) ? (art(b.netKonut) ? b.netKonut : Math.max(0, ustAlan * k.netBrut - s0(b.dukkanAlani))) : 0;
  const merdivenKol = kat + s0(b.bodrumKat) - (bodrum > 0 || kat > 0 ? 1 : 0) + (cati > 0 ? 1 : 0);
  return {
    ustAlan, bodrum, toplam, taban, en, boy, cevre, yukseklik, yapiYuksekligi: yapiYuksekligi(b),
    tumKat: kat + s0(b.bodrumKat) + (cati > 0 ? 1 : 0),
    cephe, pencere, doluCephe: cephe - pencere,
    temelAlani, temelCevre, temelKalinlik, kaziDerinlik,
    // Çepeçevre 1 m çalışma payı
    kazi: (temelAlani + temelCevre + 4) * kaziDerinlik,
    beton, radye,
    icDuvar: Math.max(0, ustAlan * k.duvar - (cephe - pencere)),
    netKonut,
    islakZemin: Math.min(netKonut, s0(b.banyo) * k.banyoAlani + s0(b.daire) * k.mutfakAlani),
    merdivenKol: Math.max(0, merdivenKol),
    // Rıht en çok 18 cm
    basamak: Math.ceil(b.katYuksekligi / 0.18),
    ortakZemin: ustAlan * k.ortakOran,
  };
}

/** Teklif modülünde hesaplanan yeni binayı maliyet girdisine çevirir; teklifte olmayanlar boş kalır. */
export function teklifdenBina(g: TeklifGirdisi, s: TeklifSonucu): Bina {
  const yuvarla = (x: number) => Math.round(x * 100) / 100;
  const katlar = s.katlar.filter((x) => x.kat >= 0);
  const daireler = s.yeniBolumler.filter((x) => x.tip !== "dukkan");
  const dukkan = s.yeniBolumler.filter((x) => x.tip === "dukkan");
  const katSayisi = Math.max(...s.yeniBolumler.map((x) => x.kat)) + 1;
  // Dublekslerin çatı katı ile merdiven kulesi
  const cati = yuvarla(katlar.filter((x) => x.kat >= katSayisi).reduce((t, x) => t + x.brut, 0));
  const zemin = katlar.find((x) => x.kat === 0)?.brut;
  const normal = katlar.find((x) => x.kat === 1)?.brut ?? zemin;
  const bodrumKat = s.gereksinim.bodrumAlani > 0 ? (s.gereksinim.bodrumKat ?? 1) : 0;
  return {
    ...bosBina(),
    kaynak: "teklif",
    teklifNo: teklifNo(g),
    katSayisi,
    katAlani: normal && yuvarla(normal),
    zeminAlani: zemin && yuvarla(zemin),
    catiKatAlani: cati || undefined,
    bodrumKat,
    bodrumAlani: bodrumKat ? yuvarla(s.gereksinim.bodrumAlani / bodrumKat) : undefined,
    daire: daireler.length,
    dukkan: dukkan.length,
    dukkanAlani: dukkan.length ? yuvarla(dukkan.reduce((t, x) => t + x.alan.brut, 0)) : undefined,
    netKonut: yuvarla(daireler.reduce((t, x) => t + x.alan.net, 0)),
    katYuksekligi: art(g.parsel.katYuksekligi) ? g.parsel.katYuksekligi : 3,
    parselAlani: g.parsel.tapuAlani,
    yikimAlani: g.mevcut.reduce((t, x) => t + (art(x.brut) ? x.brut : art(x.net) ? x.net / g.katsayilar.netBrut : 0), 0) || undefined,
    sureAy: art(g.ticari.sureAy) ? g.ticari.sureAy : undefined,
  };
}

export const teklifNo = (g: TeklifGirdisi) => `${g.parsel.ilce} ${g.parsel.ada}/${g.parsel.parsel}`;
