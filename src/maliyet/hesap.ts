import { ASAMALAR, KALEMLER } from "./kalemler";
import { olculer } from "./bina";
import type { AsamaToplami, Bina, FiyatKaynagi, Icmal, Kalem, KalemKaydi, KalemTanim, OrtakFiyat, PiyasaAnahtar, PiyasaFiyat, Proje } from "./tipler";

export type OrtakFiyatlar = Record<string, OrtakFiyat>;
export type PiyasaFiyatlar = Partial<Record<PiyasaAnahtar, PiyasaFiyat>>;

const var_ = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);
const yakin = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** Fiyatı kaliteye göre değişen kalemler her kalite için ayrı hatırlanır. */
export const fiyatAnahtari = (t: KalemTanim, b: Bina) => (typeof t.tarif === "string" ? t.id : `${t.id}@${b.kalite}`);

/** Kaynağı yazılmamış fiyat da kullanıcınındır */
const kullanicinin = (k: FiyatKaynagi | undefined) => !k || k.tur === "siz" || k.tur === "excel";

interface Teklenen {
  deger?: number;
  kaynak?: FiyatKaynagi;
}

/**
 * Bir projenin bütün kalemleri. Değer sırası: kullanıcının bu projedeki değeri,
 * bu projede onaylanan fiyat, daha önce onaylanmış ortak fiyat, piyasa sayfası.
 * Hiçbiri yoksa fiyat boştur; program tahmin yazmaz.
 */
export function kalemleriKur(p: Proje, ortak: OrtakFiyatlar, piyasa: PiyasaFiyatlar): { liste: Kalem[]; cikan: { id: string; ad: string; asama: number }[] } {
  const b = p.bina;
  const o = olculer(b, p.katsayi);
  const liste: Kalem[] = [];
  const cikan: { id: string; ad: string; asama: number }[] = [];
  const ekle = (t: KalemTanim, ek: boolean) => {
    const r: KalemKaydi = p.kayit[t.id] ?? {};
    if (r.cikar) {
      cikan.push({ id: t.id, ad: t.ad, asama: t.asama });
      return;
    }
    const mk = t.miktar(b, p.katsayi, o);
    const anahtar = ek || t.resmi ? undefined : fiyatAnahtari(t, b);
    const eski = anahtar ? ortak[anahtar] : undefined;
    const pf = t.piyasa && piyasa[t.piyasa];
    const rb = t.resmi?.(b, o);
    const otomatik = (taraf: "malzeme" | "iscilik"): Teklenen => {
      const d = eski?.[taraf];
      if (var_(d)) return { deger: d, kaynak: { tur: "onceki", ad: "Önceki onayınız", tarih: taraf === "malzeme" ? eski?.malzemeTarih : eski?.iscilikTarih } };
      if (taraf === "iscilik" && rb) return { deger: rb.fiyat, kaynak: { tur: "resmi", ad: rb.ad, adres: rb.adres } };
      if (taraf === "malzeme" && pf) return { deger: pf.fiyat, kaynak: { tur: "piyasa", ad: pf.kaynak, adres: pf.adres, tarih: pf.tarih } };
      if (t.tek && t.tek !== taraf) return { deger: 0 };
      return {};
    };
    const fiyat = (taraf: "malzeme" | "iscilik"): { son: Teklenen; oto: Teklenen } => {
      const oto = otomatik(taraf);
      const k = taraf === "malzeme" ? "mk" : "ik";
      if (var_(r[taraf]) && r[k]?.tur !== "resmi") return { son: { deger: r[taraf], kaynak: r[k] }, oto };
      // Mevzuat bedeli binayla değişir; onaylanmış eski hâli kullanılmaz, yenisi yeniden onay ister
      if (r.onay && r.onay[k]?.tur !== "resmi") return { son: { deger: r.onay[taraf], kaynak: r.onay[k] }, oto };
      return { son: oto, oto };
    };
    const M = fiyat("malzeme");
    const I = fiyat("iscilik");
    const miktar = var_(r.miktar) ? r.miktar : mk.deger;
    const ilkFire = t.fire ?? 0;
    const fire = var_(r.fire) ? r.fire : ilkFire;
    const eksik: Kalem["eksik"] = [];
    if (!var_(miktar)) eksik.push("miktar");
    if (!var_(M.son.deger)) eksik.push("malzeme");
    if (!var_(I.son.deger)) eksik.push("işçilik");
    const degisen = (["miktar", "fire", "malzeme", "iscilik"] as const).filter((x) => var_(r[x]) && (x === "miktar" || x === "fire" || kullanicinin(x === "malzeme" ? r.mk : r.ik)));
    const malzemeTutar = var_(miktar) && var_(M.son.deger) ? miktar * (1 + fire) * M.son.deger : 0;
    const iscilikTutar = var_(miktar) && var_(I.son.deger) ? miktar * I.son.deger : 0;
    const a = r.onay;
    const onayli = !eksik.length && !!a && yakin(a.miktar, miktar!) && yakin(a.fire, fire) && yakin(a.malzeme, M.son.deger!) && yakin(a.iscilik, I.son.deger!);
    liste.push({
      id: t.id, asama: t.asama, ad: t.ad, birim: t.birim, ek, tek: t.tek,
      tarif: typeof t.tarif === "string" ? t.tarif : t.tarif[b.kalite],
      fiyatAnahtari: anahtar,
      aciklama: mk.aciklama,
      miktar, fire, malzeme: M.son.deger, iscilik: I.son.deger, mk: M.son.kaynak, ik: I.son.kaynak,
      ilk: { miktar: mk.deger, fire: ilkFire, malzeme: r.once?.malzeme ? r.once.malzeme.deger : M.oto.deger, iscilik: r.once?.iscilik && r.once.iscilik.kaynak?.tur !== "resmi" ? r.once.iscilik.deger : I.oto.deger },
      malzemeTutar, iscilikTutar, tutar: malzemeTutar + iscilikTutar,
      eksik, degisen,
      durum: eksik.length ? "gerekli" : onayli ? (degisen.length ? "degisti" : "onayli") : "bekliyor",
    });
  };
  for (const t of KALEMLER) if (!t.varsa || t.varsa(b)) ekle(t, false);
  for (const e of p.ek) ekle({ ...e, tarif: "Sizin eklediğiniz kalem", miktar: () => ({ aciklama: "Miktarı siz yazarsınız" }) }, true);
  // Miktarı sıfır çıkan kalem fiyat istemesin diye listelenmez (kullanıcı yazdıysa durur)
  return { liste: liste.filter((k) => k.ek || k.miktar !== 0 || k.degisen.length > 0).sort((x, y) => x.asama - y.asama), cikan };
}

/** Kalemi bugünkü değerleriyle onaylar. Eksiği olan kalem onaylanamaz. */
export function onayla(r: KalemKaydi | undefined, k: Kalem): KalemKaydi {
  if (k.eksik.length) return r ?? {};
  return { ...r, onay: { miktar: k.miktar!, fire: k.fire, malzeme: k.malzeme!, iscilik: k.iscilik!, mk: k.mk, ik: k.ik } };
}

type Taraf = "malzeme" | "iscilik";
const kaynakAlani = (t: Taraf) => (t === "malzeme" ? "mk" : "ik");

/** Fiyatı değiştirir; ilk hâli geri alınabilsin diye saklar. Onay ayrıca verilir. */
export function fiyatDegistir(r: KalemKaydi | undefined, k: Kalem, taraf: Taraf, v: number, kaynak: FiyatKaynagi): KalemKaydi {
  const once = r?.once?.[taraf] ?? { deger: k[taraf], kaynak: k[kaynakAlani(taraf)] };
  return { ...r, [taraf]: v, [kaynakAlani(taraf)]: kaynak, once: { ...r?.once, [taraf]: once } };
}

/**
 * Fiyatı ilk hâline döndürür (ilk hâli boşsa kutu boşalır) ve yeniden onay ister.
 * Vazgeçilen fiyat ortak listeye geçmişse oradan da geri alınır.
 */
export function fiyatGeri(r: KalemKaydi | undefined, k: Kalem, taraf: Taraf, ortak: OrtakFiyat | undefined): { r: KalemKaydi; ortak?: OrtakFiyat } {
  const ka = kaynakAlani(taraf);
  const oteki: Taraf = taraf === "malzeme" ? "iscilik" : "malzeme";
  const once = r?.once?.[taraf];
  const y: KalemKaydi = { ...r, once: { ...r?.once } };
  delete y.once![taraf];
  delete y.onay;
  // Öteki tarafın onaylı fiyatı onayla birlikte kaybolmasın
  if (r?.onay && !var_(r[oteki])) Object.assign(y, { [oteki]: r.onay[oteki], [kaynakAlani(oteki)]: r.onay[kaynakAlani(oteki)] });
  y[taraf] = once?.deger;
  y[ka] = once?.kaynak;
  if (ortak && var_(ortak[taraf]) && ortak[taraf] === k[taraf] && kullanicinin(k[ka])) {
    const eski = once?.kaynak?.tur === "onceki" ? once : undefined;
    return { r: y, ortak: { ...ortak, [taraf]: eski?.deger, [taraf === "malzeme" ? "malzemeTarih" : "iscilikTarih"]: eski?.kaynak?.tarih } };
  }
  return { r: y };
}

/** Onaylanan fiyatın ortak listeye yazılacak hâli. Piyasadan gelen yazılmaz ki her ay yenisi gelsin. */
export function ortakFiyat(k: Kalem, eski: OrtakFiyat | undefined, bugun: string): OrtakFiyat | undefined {
  if (!k.fiyatAnahtari || k.eksik.length) return undefined;
  const y: OrtakFiyat = { ...eski, ad: k.ad, birim: k.birim };
  let yeni = false;
  if ((k.mk?.tur === "siz" || k.mk?.tur === "excel") && (y.malzeme !== k.malzeme || y.malzemeTarih !== (k.mk.tarih ?? bugun))) {
    y.malzeme = k.malzeme;
    y.malzemeTarih = k.mk.tarih ?? bugun;
    yeni = true;
  }
  if ((k.ik?.tur === "siz" || k.ik?.tur === "excel") && (y.iscilik !== k.iscilik || y.iscilikTarih !== (k.ik.tarih ?? bugun))) {
    y.iscilik = k.iscilik;
    y.iscilikTarih = k.ik.tarih ?? bugun;
    yeni = true;
  }
  return yeni ? y : undefined;
}

export function icmal(p: Proje, liste: Kalem[]): Icmal {
  const topla = (l: Kalem[], a: "malzemeTutar" | "iscilikTutar") => l.reduce((t, k) => t + k[a], 0);
  const malzeme = topla(liste, "malzemeTutar");
  const iscilik = topla(liste, "iscilikTutar");
  const yapim = malzeme + iscilik;
  const asamalar: AsamaToplami[] = ASAMALAR.map(({ no, ad }) => {
    const l = liste.filter((k) => k.asama === no);
    const mm = topla(l, "malzemeTutar");
    const ii = topla(l, "iscilikTutar");
    return { no, ad, malzeme: mm, iscilik: ii, toplam: mm + ii, oran: yapim > 0 ? (mm + ii) / yapim : 0, kalem: l.length, gerekli: l.filter((k) => k.durum === "gerekli").length, bekleyen: l.filter((k) => k.durum === "bekliyor").length };
  });
  const genelGider = yapim * p.oranlar.genelGider;
  const beklenmeyen = (yapim + genelGider) * p.oranlar.beklenmeyen;
  const araToplam = yapim + genelGider + beklenmeyen;
  const kdv = araToplam * p.oranlar.kdv;
  const alan = olculer(p.bina, p.katsayi).toplam;
  const gerekli = liste.filter((k) => k.durum === "gerekli").length;
  const bekleyen = liste.filter((k) => k.durum === "bekliyor").length;
  return { asamalar, malzeme, iscilik, yapim, genelGider, beklenmeyen, araToplam, kdv, toplam: araToplam + kdv, m2: alan > 0 ? araToplam / alan : 0, m2Kdvli: alan > 0 ? (araToplam + kdv) / alan : 0, gerekli, bekleyen, taslak: gerekli + bekleyen > 0 || !p.oranlar.onay };
}

/**
 * Karşılaştırma için 2026 yapı yaklaşık birim maliyeti (Resmî Gazete 3.2.2026, 33157).
 * KDV hariçtir; %15 genel gider ve %10 kâr içerir. Hesaba girmez.
 */
export function resmiMaliyet(b: Bina, k: Proje["katsayi"]): { sinif: string; m2: number; adres: string } {
  const o = olculer(b, k);
  const y = o.yapiYuksekligi;
  const [sinif, m2] = (b.katSayisi ?? 0) <= 3 && y <= 21.5 ? ["III-A", 19800] : y <= 21.5 ? ["III-B", 21050] : y <= 30.5 ? ["III-C", 23400] : y <= 51.5 ? ["IV-A", 26450] : ["IV-B", 33900];
  return { sinif: sinif as string, m2: m2 as number, adres: "https://www.resmigazete.gov.tr/eskiler/2026/02/20260203-4.htm" };
}
