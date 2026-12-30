import { ASAMALAR } from "./kalemler";
import { sayiOku } from "./sayi";
import { xlsxOku, xlsxYaz, type Hucre, type Sayfa } from "./excel";
import type { Icmal, Kalem, Proje } from "./tipler";

const DURUM = { gerekli: "Fiyat ya da miktar gerekli", bekliyor: "Onay bekliyor", onayli: "Onaylandı", degisti: "Siz değiştirdiniz" };
const KOD = "Kod (değiştirmeyin)";
const MALZEME = "Malzeme birim fiyatı (TL, KDV hariç)";
const ISCILIK = "İşçilik birim fiyatı (TL, KDV hariç)";

const kod = (k: Kalem) => k.fiyatAnahtari ?? k.id;

/** Taşerona ya da satın almaya verilip doldurulacak liste */
export function fiyatListesi(liste: Kalem[]): Uint8Array {
  return xlsxYaz([
    {
      ad: "Fiyat listesi",
      genislik: [24, 26, 42, 52, 9, 13, 20, 20],
      satirlar: [[KOD, "Aşama", "Kalem", "Tarif", "Birim", "Miktar", MALZEME, ISCILIK], ...liste.map((k): Hucre[] => [kod(k), ASAMALAR[k.asama - 1].ad, k.ad, k.tarif, k.birim, k.miktar, k.malzeme, k.iscilik])],
    },
  ]);
}

export interface OkunanFiyat {
  id: string;
  malzeme?: number;
  iscilik?: number;
}

/** Doldurulmuş listeyi okur. Yalnızca programdakinden farklı fiyatlar döner; tanınmayan ve okunamayan satır sayılır. */
export function fiyatListesiOku(b: Uint8Array, liste: Kalem[]): { fiyatlar: OkunanFiyat[]; taninmayan: number; bozuk: string[] } {
  const sayfa = xlsxOku(b).find((s) => s.some((r) => r.includes(KOD)));
  if (!sayfa) throw new Error("Bu dosya programdan indirilen fiyat listesi değil. Başlık satırı bulunamadı.");
  const bas = sayfa.findIndex((r) => r.includes(KOD));
  const [ik, im, ii] = [KOD, MALZEME, ISCILIK].map((x) => sayfa[bas].indexOf(x));
  if (im < 0 || ii < 0) throw new Error("Malzeme ya da işçilik sütununun başlığı değişmiş. Listeyi yeniden indirin.");
  const fiyatlar: OkunanFiyat[] = [];
  const bozuk: string[] = [];
  let taninmayan = 0;
  for (const r of sayfa.slice(bas + 1)) {
    if (!r[ik]) continue;
    const k = liste.find((x) => kod(x) === r[ik]);
    if (!k) {
      taninmayan++;
      continue;
    }
    const al = (i: number, eski: number | undefined) => {
      const h = r[i];
      const v = typeof h === "string" ? sayiOku(h) : h;
      if (v === undefined) return undefined;
      if (!Number.isFinite(v) || v < 0) {
        bozuk.push(k.ad);
        return undefined;
      }
      return eski !== undefined && Math.abs(v - eski) < 0.005 ? undefined : v;
    };
    const malzeme = al(im, k.malzeme);
    const iscilik = al(ii, k.iscilik);
    if (malzeme !== undefined || iscilik !== undefined) fiyatlar.push({ id: k.id, malzeme, iscilik });
  }
  return { fiyatlar, taninmayan, bozuk: [...new Set(bozuk)] };
}

/** İcmal ve bütün kalemler; tutarlar Excel'de formüldür, rakam değiştirilince yeniden hesaplanır */
export function maliyetExcel(p: Proje, liste: Kalem[], i: Icmal, alan: number): Uint8Array {
  const kalem: Hucre[][] = [["Aşama", "Kalem", "Birim", "Miktar", "Fire", "Malzeme fiyatı", "İşçilik fiyatı", "Malzeme tutarı", "İşçilik tutarı", "Toplam", "Durum", "Miktar nasıl bulundu", "Malzeme fiyatının kaynağı", "İşçilik fiyatının kaynağı"]];
  const kaynak = (k: Kalem["mk"]) => (k ? [k.ad, k.tarih, k.adres].filter(Boolean).join(" · ") : "");
  for (const k of liste) {
    const r = kalem.length + 1;
    kalem.push([ASAMALAR[k.asama - 1].ad, k.ad, k.birim, k.miktar, k.fire, k.malzeme, k.iscilik, { f: `D${r}*(1+E${r})*F${r}`, v: k.malzemeTutar }, { f: `D${r}*G${r}`, v: k.iscilikTutar }, { f: `H${r}+I${r}`, v: k.tutar }, DURUM[k.durum], k.degisen.includes("miktar") ? "Elle yazıldı" : k.aciklama, kaynak(k.mk), kaynak(k.ik)]);
  }
  const n = kalem.length;
  const ozet: Hucre[][] = [["Aşama", "Malzeme", "İşçilik", "Toplam"]];
  for (const a of i.asamalar) {
    const r = ozet.length + 1;
    ozet.push([a.ad, { f: `SUMIF(Kalemler!$A$2:$A$${n},A${r},Kalemler!$H$2:$H$${n})`, v: a.malzeme }, { f: `SUMIF(Kalemler!$A$2:$A$${n},A${r},Kalemler!$I$2:$I$${n})`, v: a.iscilik }, { f: `B${r}+C${r}`, v: a.toplam }]);
  }
  const son = ozet.length;
  const kalin = [son, son + 3, son + 5];
  ozet.push(
    ["Yapım toplamı", { f: `SUM(B2:B${son})`, v: i.malzeme }, { f: `SUM(C2:C${son})`, v: i.iscilik }, { f: `SUM(D2:D${son})`, v: i.yapim }],
    ["Genel gider", p.oranlar.genelGider, undefined, { f: `D${son + 1}*B${son + 2}`, v: i.genelGider }],
    ["Beklenmeyen gider", p.oranlar.beklenmeyen, undefined, { f: `(D${son + 1}+D${son + 2})*B${son + 3}`, v: i.beklenmeyen }],
    ["KDV hariç toplam", undefined, undefined, { f: `D${son + 1}+D${son + 2}+D${son + 3}`, v: i.araToplam }],
    ["KDV", p.oranlar.kdv, undefined, { f: `D${son + 4}*B${son + 5}`, v: i.kdv }],
    ["Genel toplam", undefined, undefined, { f: `D${son + 4}+D${son + 5}`, v: i.toplam }],
    ["Toplam inşaat alanı, m²", undefined, undefined, alan],
    ["m² maliyeti, KDV hariç", undefined, undefined, { f: `D${son + 4}/D${son + 7}`, v: i.m2 }],
  );
  if (i.taslak) ozet.push([], [`TASLAK: ${i.gerekli} kalemde fiyat ya da miktar eksik, ${i.bekleyen} kalem onay bekliyor.`]);
  const l: Sayfa[] = [
    { ad: "İcmal", genislik: [40, 18, 18, 20], satirlar: ozet, kalin },
    { ad: "Kalemler", genislik: [26, 40, 9, 12, 8, 15, 15, 17, 17, 17, 20, 44, 34, 34], satirlar: kalem },
  ];
  return xlsxYaz(l);
}

export function indir(b: Uint8Array, ad: string) {
  const u = URL.createObjectURL(new Blob([b as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = u;
  a.download = `${ad.replace(/[\\/:*?"<>|]+/g, "-")}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 10_000);
}
