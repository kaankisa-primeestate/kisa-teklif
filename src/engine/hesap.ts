import type {
  Alan,
  Alternatif,
  ArtanYolu,
  ArtanSecenek,
  Cephe,
  Eslesme,
  Fizibilite,
  KatSecenegi,
  KatSatiri,
  Gereksinim,
  MevcutBolum,
  Oturum,
  OranSatiri,
  TeklifGirdisi,
  TeklifSonucu,
  Uyari,
  YapiHesabi,
  YeniBolum,
} from "./types";
import { denetle, parselKurallari } from "./kurallar";

const EPS = 0.005;
/** Bundan küçük alandan ayrı bir zemin dükkânı çıkmaz, emsal m² */
const EN_KUCUK_DUKKAN = 20;
/** Zeminde ayrı daire için en az net alan, m² */
const EN_KUCUK_DAIRE_NET = 40;
/** Bundan küçük çatı katı kullanışlı değildir, daire başına emsal m² */
const EN_KUCUK_CATI = 12;
/** Kat kazanmak ya da eksiği kapatmak için daireler en çok bu oranda küçültülür */
const EN_COK_KUCULTME = 0.1;
/** Bundan küçük artık yuvarlama sayılır, kullanıcıya sorulmaz, emsal m² */
const KARAR_ESIGI = 2;
/**
 * 5 m mahyalı kırma çatıda (m.40/4) net alana sayılan 1,80 m'den yüksek bölümün
 * (m.4/1-ğ) kat alanına oranı: kenarlardan 1,80/5 oranında içeri çekilir, (1 − 0,36)².
 */
export const CATI_ORANI = 0.41;
/** Bodrumda araç başına manevra dahil alan kabulü, m² (yönetmelik asgarisi 20) */
const ARAC_ALANI = 30;
/** Su deposu, hidrofor, elektrik, sirkülasyon için kabul, m² */
const TEKNIK_ALAN = 60;

/** Emsal alanından brüt ve net alanı türetir. */
export function alanOf(emsal: number, k: { brutEmsal: number; netBrut: number }): Alan {
  const brut = emsal * k.brutEmsal;
  return { emsal, brut, net: brut * k.netBrut };
}

/** Eski net alan: girilmişse o, yoksa brütten tahmin. */
export function eskiNetOf(b: MevcutBolum, k: { netBrut: number }): number {
  return b.net && b.net > 0 ? b.net : b.brut * k.netBrut;
}

/** Katta n daire varsa cephe dağılımı: ilk yarısı ön, kalanı arka. */
export function katCepheleri(n: number): Cephe[] {
  const on = Math.ceil(n / 2);
  return Array.from({ length: n }, (_, i) => (i < on ? "on" : "arka"));
}

/** Adım 1: hesaba esas arsa alanı, taban alanı, emsal hakkı. */
export function imarHesabi(p: TeklifGirdisi["parsel"]) {
  const arsaEsas = p.tapuAlani * p.hisse - p.terk;
  const tabanAlani = arsaEsas * p.taks;
  // KAKS 0 girilirse (planda yalnız TAKS ve yükseklik varsa) hak, taban alanı × kat adedidir
  return { arsaEsas, tabanAlani, emsalHakki: p.kaks === 0 ? tabanAlani * p.yencok : arsaEsas * p.kaks };
}

export const kadikoyMu = (p: TeklifGirdisi["parsel"]) => p.ilce.trim().toLocaleLowerCase("tr") === "kadıköy";

/** Zemin dahil n katlı binanın yaklaşık yüksekliği, m */
export const binaYuksekligi = (p: TeklifGirdisi["parsel"], kat: number) => (p.zeminYuksekligi || 3) + Math.max(0, kat - 1) * (p.katYuksekligi || 3);

/**
 * Çekme mesafelerinden kalan oturum. Kadıköy plan notu 10 (22.05.2026): arka bahçe
 * 5 kattan, yan bahçe 10 kattan sonra kat başına 0,30 m artar. Diğer ilçelerde
 * PAİY m.23/1-ç: 4 kattan sonra kat başına 0,50 m; kat adedi yüksekliğin üçe
 * bölünmesiyle bulunur (m.23/1-d). 60,50 m ve üstünde bütün bahçeler en az 15 m (m.23/1-g).
 * Eksik katlı binada bahçe, planın azami katına göre bırakılır (m.23/8, m.25/1).
 * Artış bütün binaya uygulanır, katlar geri çekilmez; parsel dikdörtgen kabul edilir.
 */
export function oturumHesabi(p: TeklifGirdisi["parsel"], yapilanKat: number): Oturum | undefined {
  if (!(p.en && p.en > 0) || !(p.boy && p.boy > 0)) return undefined;
  const k = kadikoyMu(p);
  const kat = p.bahceYapilanKat ? yapilanKat : Math.max(yapilanKat, p.yencok || 0);
  const h = binaYuksekligi(p, kat);
  const hesapKat = k ? kat : Math.floor(h / 3 + 1e-9) + (h % 3 > 2.5 && h % 3 < 3 - 1e-9 ? 1 : 0);
  const cokYuksek = h >= 60.5 ? 15 + Math.floor((h - 60.5) / (p.katYuksekligi || 3)) * 0.5 : 0;
  const bitisik = (p.nizam ?? "").toLocaleLowerCase("tr").includes("bitişik");
  const yan = bitisik ? 0 : Math.max(cokYuksek, (p.cekmeYan ?? (k ? 4 : 3)) + Math.max(0, hesapKat - (k ? 10 : 4)) * (k ? 0.3 : 0.5));
  const arka = Math.max(cokYuksek, (p.cekmeArka ?? (k ? 4 : 3)) + Math.max(0, hesapKat - (k ? 5 : 4)) * (k ? 0.3 : 0.5));
  const genislik = Math.max(0, p.en - 2 * yan);
  const derinlik = Math.max(0, p.boy - Math.max(cokYuksek, p.cekmeOn ?? 5) - arka);
  return { genislik, derinlik, alan: genislik * derinlik, yan, arka };
}

/** Otopark (Otopark Yönetmeliği Ek-1), sığınak (10 ve üzeri konut) ve bodrum ön tahmini. */
export function gereksinimHesabi(p: TeklifGirdisi["parsel"], yeni: YeniBolum[]): Gereksinim {
  let arac = 0;
  let kisi = 0;
  const konut = yeni.filter((b) => b.tip !== "dukkan");
  for (const b of konut) {
    arac += b.alan.brut <= 80 ? 1 / 3 : b.alan.brut <= 120 ? 1 / 2 : b.alan.brut <= 180 ? 1 : 2;
    kisi += b.alan.net < 50 ? 2 : b.alan.net < 75 ? 3 : 4;
  }
  const ticari = yeni.filter((b) => b.tip === "dukkan").reduce((s, b) => s + b.alan.emsal, 0);
  const otopark = Math.ceil(arac + ticari / 50 - 1e-9);
  const siginak = konut.length >= 10 ? kisi + ticari / 20 : 0;
  const bodrumAlani = otopark * ARAC_ALANI + siginak + TEKNIK_ALAN;
  // Kadıköy plan notu (15.05.2014): bodrum komşu sınırından en az 1 m çekilir
  const kat = p.en && p.boy ? Math.max(0, p.en - 2) * Math.max(0, p.boy - (p.cekmeOn ?? 5) - 1) : 0;
  return { otopark, siginak, bodrumAlani, bodrumKat: kat > 0 ? Math.ceil(bodrumAlani / kat) : undefined };
}

/** Daire maliklerinin baz haktan pay ağırlıkları (toplamı 1). */
export function agirliklar(daireler: MevcutBolum[], yontem: TeklifGirdisi["paylasim"]["dagitim"], uyarilar: Uyari[], netBrut = 0.8): Map<number, number> {
  const w = new Map<number, number>();
  const esit = () => daireler.forEach((b) => w.set(b.no, 1 / daireler.length));
  if (!yontem || yontem === "esit" || daireler.length === 0) {
    esit();
    return w;
  }
  const deger = (b: MevcutBolum) => (yontem === "eskiM2" ? eskiNetOf(b, { netBrut }) : (b.arsaPayi ?? 0));
  const eksik = daireler.filter((b) => !(deger(b) > 0));
  if (eksik.length) {
    uyarilar.push({
      seviye: "hata",
      metin: `${yontem === "eskiM2" ? "Eski net m²" : "Arsa payı"} ${eksik.length} dairede girilmemiş (BB ${eksik.map((b) => b.no).join(", ")}); eşit dağıtım kullanıldı.`,
    });
    esit();
    return w;
  }
  const toplam = daireler.reduce((s, b) => s + deger(b), 0);
  daireler.forEach((b) => w.set(b.no, deger(b) / toplam));
  return w;
}

/** Yeni dairenin konum katsayısı: kat × cephe. */
export function konumKatsayisi(kat: number, cephe: Cephe, s: NonNullable<TeklifGirdisi["paylasim"]["serefiye"]>): number {
  const k = kat === 0 ? s.zemin : 1 + (kat - 1) * s.katArtisi;
  return k * (cephe === "on" ? s.on : s.arka);
}

export function hesapla(g: TeklifGirdisi): TeklifSonucu {
  const k = g.katsayilar;
  const uyarilar: Uyari[] = [];
  const { arsaEsas, tabanAlani, emsalHakki: E } = imarHesabi(g.parsel);

  const daireler = g.mevcut.filter((b) => b.kullanim === "daire");
  const dukkanlar = g.mevcut.filter((b) => b.kullanim === "dukkan");
  const nD = daireler.length;
  const kd = g.kurgu.kattaDaire;

  if (nD === 0) uyarilar.push({ seviye: "hata", metin: "Mevcut binada daire yok." });

  // Adım 4: baz paylaşım ve her dairenin hakkı
  // Giriş holü ve merdiven kulesi kimsenin payı değildir; paylaşımdan önce düşülür
  const giris = g.kurgu.girisEmsal || 0;
  const kule = g.kurgu.kuleEmsal || 0;
  const ortakEmsal = giris + kule;
  const paylasilan = E - ortakEmsal;
  const malikHak = paylasilan * g.paylasim.malikOrani;
  const muteahhitHak = paylasilan - malikHak;
  // Dükkân için alan girilmemişse her dükkân eski net alanını korur
  const dukkanEmsal = (b: MevcutBolum) =>
    Number.isFinite(g.kurgu.malikDukkanEmsal) ? g.kurgu.malikDukkanEmsal : eskiNetOf(b, k) / (k.brutEmsal * k.netBrut);
  const dukkanToplam = dukkanlar.reduce((t, b) => t + dukkanEmsal(b), 0);
  const daireHavuzu = malikHak - dukkanToplam;
  const w = agirliklar(daireler, g.paylasim.dagitim, uyarilar, k.netBrut);
  const hedefEmsal = g.paylasim.hedefNet ? g.paylasim.hedefNet / (k.brutEmsal * k.netBrut) : 0;
  const hak = new Map<number, number>();
  const alan = new Map<number, number>();
  const hedefOf = (b: MevcutBolum) => Math.max(hedefEmsal, ((g.paylasim.hedefEskiOran || 0) * eskiNetOf(b, k)) / (k.brutEmsal * k.netBrut));
  for (const b of daireler) {
    const h = daireHavuzu * (w.get(b.no) ?? 0);
    hak.set(b.no, h);
    alan.set(b.no, Math.max(h, hedefOf(b)));
  }
  if (daireHavuzu <= 0 && nD > 0) uyarilar.push({ seviye: "hata", metin: "Malik payı dükkânlara bile yetmiyor; malik oranını ya da dükkân alanını düzeltin." });
  const kalanHedefin = daireler.filter((b) => g.paylasim.hedefNet && (hak.get(b.no) ?? 0) > hedefEmsal + EPS).length;
  if (kalanHedefin) {
    uyarilar.push({ seviye: "uyari", metin: `${kalanHedefin} malikin baz hakkı hedef net alanı zaten aşıyor; bu malikler m² satın almaz.` });
  }

  const toplamHak = [...hak.values()].reduce((s, x) => s + x, 0);
  const toplamAlan = [...alan.values()].reduce((s, x) => s + x, 0);
  if (paylasilan - dukkanToplam - toplamAlan < -EPS) {
    uyarilar.push({ seviye: "hata", metin: "Maliklere verilen alan emsal hakkını aşıyor; malik oranını ya da hedef alanı düşürün." });
  }
  const tipEmsal = nD ? toplamAlan / nD : 0;

  // Adım 3: yeni bina kurgusu
  // Eski binada bodrumda da daire varsa giriş ve bodrum daireleri birlikte yeni zemine sığmayabilir;
  // sığmayanlar (önce bodrumdakiler) üst katlara alınır
  const tahminiKat = Math.min(g.parsel.yencok, tipEmsal > 0 ? 1 + Math.ceil(paylasilan / (kd * tipEmsal)) : 1);
  const zeminSinir = Math.min(tabanAlani, oturumHesabi(g.parsel, tahminiKat)?.alan ?? Infinity) / k.brutEmsal - giris - dukkanToplam;
  const zeminDaireleri: MevcutBolum[] = [];
  let zeminDolu = 0;
  for (const b of daireler.filter((x) => x.kat <= 0).sort((x, y) => y.kat - x.kat)) {
    const a = alan.get(b.no) ?? 0;
    if (zeminDolu + a > zeminSinir + EPS) continue;
    zeminDolu += a;
    zeminDaireleri.push(b);
  }
  const ustDaireler = daireler.filter((b) => !zeminDaireleri.includes(b));
  const yukari = ustDaireler.filter((b) => b.kat <= 0).length;
  if (yukari) uyarilar.push({ seviye: "uyari", metin: `Giriş ve bodrumdaki dairelerin ${yukari} tanesi yeni zemine sığmıyor; üst katlara yerleştirildi.` });
  const malikKatSayisi = Math.ceil(ustDaireler.length / kd);
  const km = Math.max(1, Math.round(g.kurgu.muteahhitKattaDaire || kd));
  const muteahhitPayi = Math.max(0, paylasilan - dukkanToplam - toplamAlan);
  // Yarım kalan son malik katındaki boş yerler müteahhide verilir (karma kat)
  const bosYer = malikKatSayisi * kd - ustDaireler.length;
  const karmaMalik = ustDaireler.length - (malikKatSayisi - 1) * kd;
  const cepheler = katCepheleri(kd);
  const kolon = new Map<YeniBolum, number>();

  // Malik katlarının yerleri; alanlar kat plağı belli olunca yazılır
  const sifir = alanOf(0, k);
  const yeni: YeniBolum[] = [];
  let no = 1;
  for (let i = 0; i < dukkanlar.length; i++) {
    yeni.push({ no: no++, sahip: "malik", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(dukkanToplam / dukkanlar.length, k) });
  }
  zeminDaireleri.forEach((b) => yeni.push({ no: no++, sahip: "malik", tip: "daire", kat: 0, cephe: b.cephe, alan: sifir }));
  // Karma katta maliklere, eski cephe sayıları tutacak şekilde yer ayrılır
  const onYer = cepheler.filter((c) => c === "on").length;
  const onMalik = ustDaireler.filter((b) => b.cephe === "on").length - (malikKatSayisi - 1) * onYer;
  const karmaOn = Math.min(onYer, Math.max(onMalik, karmaMalik - (kd - onYer), 0), karmaMalik);
  for (let kat = 1; kat <= malikKatSayisi; kat++) {
    const karma = kat === malikKatSayisi && bosYer > 0;
    let on = karmaOn;
    let arka = karmaMalik - karmaOn;
    cepheler.forEach((c, i) => {
      const malik = !karma || (c === "on" ? on-- > 0 : arka-- > 0);
      const y: YeniBolum = { no: no++, sahip: malik ? "malik" : "muteahhit", tip: "daire", kat, cephe: c, alan: sifir };
      kolon.set(y, i);
      yeni.push(y);
    });
  }

  // Adım 5: eşleştirme. Cephe korunur; aynı cephede birden fazla kolon varsa
  // benzer haklar aynı kolonda toplanır, kolon içinde kat sırası korunur.
  const ciftler = eslestir(g.mevcut, yeni, (eski, y) => ({ eski, y }), (b) => zeminDaireleri.includes(b));
  const hakki = (b: MevcutBolum) => alan.get(b.no) ?? 0;
  for (const c of ["on", "arka"] as const) {
    const grup = ciftler.filter((x) => kolon.has(x.y) && x.y.cephe === c);
    const kolonlar = [...new Set(grup.map((x) => kolon.get(x.y)!))].sort((a, b) => a - b);
    if (kolonlar.length < 2 || grup.every((x) => Math.abs(hakki(x.eski) - hakki(grup[0].eski)) < EPS)) continue;
    const yerler = new Map(kolonlar.map((i) => [i, grup.map((x) => x.y).filter((y) => kolon.get(y) === i).sort((a, b) => a.kat - b.kat)]));
    const eskiler = grup.map((x) => x.eski).sort((a, b) => hakki(b) - hakki(a) || a.kat - b.kat || a.no - b.no);
    const yeniYer = new Map<MevcutBolum, YeniBolum>();
    let bas = 0;
    for (const i of kolonlar) {
      const l = yerler.get(i)!;
      eskiler.slice(bas, bas + l.length).sort((a, b) => a.kat - b.kat || a.no - b.no).forEach((b, j) => yeniYer.set(b, l[j]));
      bas += l.length;
    }
    for (const x of grup) x.y = yeniYer.get(x.eski)!;
  }

  // Kolonun dairesi, o kolondaki maliklerin ortalama hakkıdır; her normal katta aynıdır.
  // Böylece bütün normal katlar tek bir kat plağına oturur, çıkma doğmaz (m.5/30-b).
  const kolonAlani = cepheler.map((_, i) => {
    const l = ciftler.filter((x) => kolon.get(x.y) === i).map((x) => hakki(x.eski));
    return l.length ? l.reduce((t, x) => t + x, 0) / l.length : tipEmsal;
  });
  const tipAlan = (eski: MevcutBolum, y: YeniBolum) => (kolon.has(y) ? kolonAlani[kolon.get(y)!] : hakki(eski));
  const plak = malikKatSayisi > 0 ? kolonAlani.reduce((t, x) => t + x, 0) : kd * tipEmsal;
  const karmaAlan = yeni.filter((b) => b.sahip === "muteahhit").reduce((t, b) => t + kolonAlani[kolon.get(b)!], 0);

  // Müteahhit katları: malik katıyla aynı plakta, payının yettiği ve yençokun izin verdiği kadar
  const katLimiti = Math.max(0, g.parsel.yencok - 1 - malikKatSayisi);
  const catiUst = (n: number) => (n > 0 ? plak / km : bosYer > 0 ? karmaAlan / bosYer : 0);
  const catiIst = (n: number) => (g.kurgu.catiDubleks ? Math.min(g.kurgu.catiAlani || 0, catiUst(n)) : 0);
  const catiYeri = (n: number) => (n > 0 ? km : bosYer);
  const gerek = (n: number) => karmaAlan + n * plak + catiIst(n) * catiYeri(n);
  let muteahhitKatSayisi = 0;
  while (plak > 0 && muteahhitKatSayisi < katLimiti && gerek(muteahhitKatSayisi + 1) <= muteahhitPayi + EPS) muteahhitKatSayisi++;
  let catiSayisi = catiYeri(muteahhitKatSayisi);
  let kalan = muteahhitPayi - karmaAlan - muteahhitKatSayisi * plak;
  let cati = Math.min(Math.max(0, kalan), catiIst(muteahhitKatSayisi) * catiSayisi);
  if (!catiSayisi || cati / catiSayisi < EN_KUCUK_CATI) cati = 0;
  kalan -= cati;
  const ilkArtan = Math.abs(kalan) < EPS ? 0 : kalan;

  // Bir katın taşıyabileceği emsal: TAKS ve bahçelerden kalan oturumun küçüğü (m.20/3)
  const kapasite = (n: number) => Math.min(tabanAlani, oturumHesabi(g.parsel, 1 + malikKatSayisi + n)?.alan ?? Infinity) / k.brutEmsal;
  const malikZemin = dukkanToplam + zeminDaireleri.reduce((t, b) => t + hakki(b), 0);
  let katKapasitesi = kapasite(muteahhitKatSayisi);
  let oran = 1;
  const mutZemin = { dukkan: 0, daire: 0 };
  const zeminBos = () => Math.max(0, katKapasitesi - giris - malikZemin - mutZemin.dukkan - mutZemin.daire);
  const normalAlan = () => (malikKatSayisi + muteahhitKatSayisi) * plak;
  const enKucukDaire = EN_KUCUK_DAIRE_NET / (k.brutEmsal * k.netBrut);
  const catiSinir = () => Math.min(catiSayisi * catiUst(muteahhitKatSayisi), CATI_ORANI * plak * oran);
  /** Bir kat fazla yapmak için bütün normal katların küçülme oranı */
  const katOrani = () => 1 - (gerek(muteahhitKatSayisi + 1) - muteahhitPayi) / (normalAlan() + plak);
  const pay = (x: number) => `%${fmt(x * 100, 1)}`;

  const neden: Record<ArtanYolu, () => string | undefined> = {
    sat: () => (normalAlan() <= 0 || katKapasitesi - plak * oran < 0.05 ? `Katlar zaten ${fmt(katKapasitesi * k.brutEmsal, 0)} m² brütlük kat sınırında; daireler büyütülemez.` : undefined),
    dukkan: () =>
      g.kurgu.zeminTicaret === false
        ? "Zeminde ticaret izni yok olarak işaretlendi."
        : kalan < EN_KUCUK_DUKKAN
          ? `Artan alan ayrı bir dükkân için küçük; en az ${EN_KUCUK_DUKKAN} m² emsal gerekir.`
          : zeminBos() < EN_KUCUK_DUKKAN
            ? `Zeminde yalnızca ${fmt(zeminBos(), 0)} m² emsallik yer var.`
            : undefined,
    zeminDaire: () => (Math.min(kalan, zeminBos()) < enKucukDaire - EPS ? `Zemine sığan ${fmt(alanOf(Math.max(0, Math.min(kalan, zeminBos())), k).net, 0)} m² net, bir daire için küçük (en az ${EN_KUCUK_DAIRE_NET} m²).` : undefined),
    dubleks: () =>
      !catiSayisi
        ? "En üst katta müteahhit dairesi yok; çatı katı yalnızca son kattaki daireye bağlanabilir (m.40/7)."
        : catiSinir() - cati < 0.05
          ? "Çatı katı, çatı eğimi içinde kalan alanın sınırında."
          : (cati + Math.min(kalan, catiSinir() - cati)) / catiSayisi < EN_KUCUK_CATI
            ? `Daire başına ${EN_KUCUK_CATI} m² emsalin altında çatı katı kullanışlı olmaz.`
            : undefined,
    kat: () =>
      muteahhitKatSayisi >= katLimiti
        ? `Bina yençok sınırında (${g.parsel.yencok} kat).`
        : katOrani() < 1 - EN_COK_KUCULTME
          ? `Bir kat daha için bütün dairelerin ${pay(1 - katOrani())} küçülmesi gerekir.`
          : undefined,
    kucult: () => (ilkArtan < 0 && 1 + ilkArtan / normalAlan() < 1 - EN_COK_KUCULTME ? `Dairelerin ${pay(-ilkArtan / normalAlan())} küçülmesi gerekir; malik oranını ya da katta daire sayısını değiştirin.` : undefined),
    birak: () => undefined,
  };
  const olanak = Object.fromEntries((Object.keys(neden) as ArtanYolu[]).map((id) => [id, { uygun: !neden[id](), neden: neden[id]() }])) as TeklifSonucu["artan"]["olanak"];

  const yollar = g.kurgu.artan ?? [];
  if (ilkArtan < 0 && yollar.includes("kucult") && olanak.kucult.uygun) {
    oran = 1 + ilkArtan / normalAlan();
    kalan = 0;
  } else if (ilkArtan > EPS && yollar.includes("kat") && olanak.kat.uygun) {
    oran = katOrani();
    muteahhitKatSayisi++;
    catiSayisi = km;
    cati = catiIst(muteahhitKatSayisi) * km;
    kalan = Math.max(0, cati - plak * oran);
    cati -= kalan;
    katKapasitesi = kapasite(muteahhitKatSayisi);
  }
  for (const yol of yollar) {
    if (kalan <= EPS || yol === "birak") break;
    if (yol === "kat" || yol === "kucult" || neden[yol]()) continue;
    if (yol === "sat") {
      const al = Math.min(kalan, normalAlan() * (katKapasitesi / plak - oran));
      oran += al / normalAlan();
      kalan -= al;
    } else if (yol === "dubleks") {
      const al = Math.min(kalan, catiSinir() - cati);
      cati += al;
      kalan -= al;
    } else {
      const al = Math.min(kalan, zeminBos());
      mutZemin[yol === "dukkan" ? "dukkan" : "daire"] += al;
      kalan -= al;
    }
  }
  if (!cati) catiSayisi = 0;
  const yerlesmeyen = kalan > EPS ? kalan : 0;
  const oturum = oturumHesabi(g.parsel, 1 + malikKatSayisi + muteahhitKatSayisi);
  if (kalan < -EPS) {
    uyarilar.push({ seviye: "hata", metin: `Malik katlarını tamamlamak için ${fmt(-kalan)} m² emsal eksik; son kat yarım kalamaz. Aşağıdaki seçeneklerden birini, malik oranını ya da katta daire sayısını değiştirin.` });
  } else if (yollar.includes("birak") && yerlesmeyen > KARAR_ESIGI) {
    uyarilar.push({ seviye: "uyari", metin: `${fmt(yerlesmeyen)} m² emsal seçiminizle kullanılmıyor.` });
  }

  // Alanlar yazılır
  for (const y of yeni) if (kolon.has(y)) y.alan = alanOf(kolonAlani[kolon.get(y)!] * oran, k);
  for (const { eski, y } of ciftler) if (!kolon.has(y)) y.alan = alanOf(eski.kullanim === "daire" ? hakki(eski) : dukkanEmsal(eski), k);
  for (let i = 1; i <= muteahhitKatSayisi; i++) {
    for (const c of katCepheleri(km)) {
      yeni.push({ no: no++, sahip: "muteahhit", tip: "daire", kat: malikKatSayisi + i, cephe: c, alan: alanOf((plak * oran) / km, k) });
    }
  }
  if (cati > EPS) {
    const sonKat = malikKatSayisi + muteahhitKatSayisi;
    for (const y of yeni.filter((b) => b.sahip === "muteahhit" && b.kat === sonKat)) {
      y.tip = "dubleks";
      y.catiAlani = alanOf(cati / catiSayisi, k);
      y.alan = alanOf(y.alan.emsal + cati / catiSayisi, k);
    }
  }
  if (mutZemin.dukkan > EPS) yeni.push({ no: no++, sahip: "muteahhit", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(mutZemin.dukkan, k) });
  if (mutZemin.daire > EPS) {
    const adet = Math.max(1, Math.min(Math.floor(mutZemin.daire / enKucukDaire + EPS), Math.round(mutZemin.daire / Math.max(plak / kd, 1))));
    for (let i = 0; i < adet; i++) yeni.push({ no: no++, sahip: "muteahhit", tip: "daire", kat: 0, cephe: "arka", alan: alanOf(mutZemin.daire / adet, k) });
  }

  const toplamVerilen = ciftler.filter((c) => c.eski.kullanim === "daire").reduce((t, c) => t + c.y.alan.emsal, 0);
  const malikToplam = dukkanToplam + toplamVerilen;
  const muteahhitToplam = paylasilan - malikToplam;
  if (!(g.paylasim.m2FiyatNet && g.paylasim.m2FiyatNet > 0) && Math.abs(oran - 1) > 1e-6) {
    uyarilar.push({ seviye: "hata", metin: "Kat plağı değiştiği için malikler m² alıyor ya da iade ediyor; bedeli hesaplamak için m² satış fiyatını girin." });
  }

  const fiyat = g.paylasim.m2FiyatNet ?? 0;
  const ser = g.paylasim.serefiye?.acik ? g.paylasim.serefiye : undefined;
  const birim = ser ? (ser.birimDeger ?? fiyat) : 0;
  if (ser && !(birim > 0)) uyarilar.push({ seviye: "uyari", metin: "Şerefiye için birim değer ya da m² satış fiyatı girilmeli." });
  const daireCiftleri = ciftler.filter((c) => c.eski.kullanim === "daire");
  const prim = (c: (typeof ciftler)[number]) => (ser ? c.y.alan.net * birim * (konumKatsayisi(c.y.kat, c.y.cephe, ser) - 1) : 0);
  const toplamPrim = daireCiftleri.reduce((s, c) => s + prim(c), 0);

  const eslesmeler: Eslesme[] = ciftler.map(({ eski, y }) => {
    const daire = eski.kullanim === "daire";
    const h = daire ? (hak.get(eski.no) ?? 0) : dukkanEmsal(eski);
    // Kat plağının büyümesi (küçülmesi) de m² alışı (iadesi) olarak malikin hesabına yazılır
    const taban = daire ? tipAlan(eski, y) : h;
    const alinan = alanOf(daire ? (alan.get(eski.no) ?? 0) - h + (y.alan.emsal - taban) : 0, k);
    const tipFarki = daire ? alanOf(taban - (alan.get(eski.no) ?? 0), k).net : 0;
    const eskiNet = eskiNetOf(eski, k);
    const agirlik = daire ? (w.get(eski.no) ?? 0) : 0;
    return {
      eski,
      yeni: y,
      hak: alanOf(h, k),
      alinan,
      bedel: alinan.net * fiyat,
      cepheDegisti: eski.kullanim === "daire" && eski.cephe !== y.cephe,
      eskiNet,
      eskiNetTahmin: !(eski.net && eski.net > 0),
      degisim: eskiNet > 0 ? y.alan.net / eskiNet - 1 : 0,
      tipFarki,
      tipBedel: tipFarki * fiyat,
      kuculdu: y.alan.net < eskiNet - EPS,
      agirlik,
      katsayi: ser && daire ? konumKatsayisi(y.kat, y.cephe, ser) : undefined,
      serefiyeFarki: ser && daire ? prim({ eski, y }) - agirlik * toplamPrim : undefined,
    };
  });
  const kucukler = eslesmeler.filter((e) => e.kuculdu && e.eski.kullanim === "daire").length;
  if (kucukler) uyarilar.push({ seviye: "uyari", metin: `${kucukler} malikin yeni dairesi eski dairesinden küçük (net).` });
  const kucSinir = g.paylasim.kuculmeSiniri;
  if (kucSinir && kucSinir > 0) {
    const asan = eslesmeler.filter((e) => e.eski.kullanim === "daire" && -e.degisim > kucSinir + 1e-6);
    if (asan.length)
      uyarilar.push({ seviye: "uyari", metin: `${asan.length} daire %${fmt(kucSinir * 100, 0)} küçülme sınırını aşıyor (BB ${asan.map((e) => e.eski.no).join(", ")}); oranı artırın ya da m² satışı önerin.` });
  }
  if (eslesmeler.some((e) => e.eskiNetTahmin)) {
    uyarilar.push({ seviye: "uyari", metin: `${eslesmeler.filter((e) => e.eskiNetTahmin).length} bölümün eski neti girilmemiş; brüt × ${fmt(k.netBrut)} ile tahmin edildi. Küçülme yüzdesi kesin değildir.` });
  }
  const minik = yeni.filter((b) => b.tip !== "dukkan" && b.alan.net < 40).length;
  if (minik) uyarilar.push({ seviye: "uyari", metin: `${minik} yeni daire 40 m² netin altında; bu bölgede kullanışlı bir daire planı çıkması zor.` });
  if (eslesmeler.some((e) => Math.abs(e.tipFarki) > 0.05) && !(fiyat > 0)) {
    uyarilar.push({ seviye: "uyari", metin: "Daire tipine yuvarlama farkı var; parayla denkleştirmek için m² satış fiyatını girin." });
  }
  const buyukFark = eslesmeler.filter((e) => Math.abs(e.tipFarki) > 0.15 * e.yeni.alan.net);
  if (buyukFark.length) {
    uyarilar.push({ seviye: "uyari", metin: `${buyukFark.length} malikin dairesi, kolonlar üst üste gelsin diye hakkından %15'ten fazla farklı büyüklükte (BB ${buyukFark.map((e) => e.eski.no).join(", ")}). Katta daire sayısını değiştirmek farkı azaltabilir.` });
  }
  if (g.ticari.yarisiBizden) {
    const eskiBrut = g.parsel.mevcutIskan && g.parsel.mevcutIskan > 0 ? g.parsel.mevcutIskan : g.mevcut.reduce((t, b) => t + (b.brut > 0 ? b.brut : eskiNetOf(b, k) / k.netBrut), 0);
    if (E * k.brutEmsal > eskiBrut * 1.5) {
      uyarilar.push({ seviye: "uyari", metin: `Yeni brüt alan (${fmt(E * k.brutEmsal, 0)} m²) eski binanın 1,5 katını (${fmt(eskiBrut * 1.5, 0)} m²) aşıyor; Yarısı Bizden desteği riskte.` });
    }
  }
  const cepheDegisen = eslesmeler.filter((e) => e.cepheDegisti).length;
  if (cepheDegisen) uyarilar.push({ seviye: "uyari", metin: `${cepheDegisen} malik farklı cepheye geçiyor; şerefiye farkı konuşulmalı.` });

  // Kat tablosu
  const katlar: KatSatiri[] = [];
  const katToplami = (kat: number) => yeni.filter((b) => b.kat === kat).reduce((s, b) => s + b.alan.emsal - (b.catiAlani?.emsal ?? 0), 0);
  const zeminEmsal = katToplami(0) + giris;
  const zeminTanim = [
    dukkanlar.length && `${dukkanlar.length} dükkân`,
    zeminDaireleri.length && `${zeminDaireleri.length} daire`,
    mutZemin.dukkan > EPS && "müteahhit dükkânı",
    mutZemin.daire > EPS && "müteahhit dairesi",
    giris > 0 && "giriş holü",
  ].filter(Boolean).join(", ");
  katlar.push({ kat: 0, ad: "Zemin", emsal: zeminEmsal, brut: zeminEmsal * k.brutEmsal, bolumler: zeminTanim });
  const enUst = malikKatSayisi + muteahhitKatSayisi;
  for (let kat = 1; kat <= enUst; kat++) {
    const b = yeni.filter((x) => x.kat === kat);
    const emsal = katToplami(kat);
    const adlar = (["malik", "muteahhit"] as const)
      .map((sahip) => {
        const l = b.filter((x) => x.sahip === sahip);
        if (!l.length) return "";
        return `${l.length} ${sahip === "malik" ? "malik dairesi" : l[0].tip === "dubleks" ? "müteahhit dubleksi (alt kat)" : "müteahhit dairesi"}`;
      })
      .filter(Boolean);
    katlar.push({ kat, ad: `${kat}. kat`, emsal, brut: emsal * k.brutEmsal, bolumler: adlar.join(", ") });
  }
  if (cati > EPS) {
    katlar.push({ kat: enUst + 1, ad: "Çatı", emsal: cati, brut: cati * k.brutEmsal, bolumler: `${catiSayisi} dubleks üst kat` });
  }
  if (kule > 0) katlar.push({ kat: enUst + 2, ad: "Kule", emsal: kule, brut: kule * k.brutEmsal, bolumler: "merdiven ve asansör kulesi" });
  const kullanilanEmsal = katlar.reduce((s, r) => s + r.emsal, 0);

  // Kontroller
  if (oturum && oturum.genislik < 6) uyarilar.push({ seviye: "hata", metin: `Yan bahçelerden sonra bina genişliği ${fmt(oturum.genislik)} m; en az 6 m gerekir.` });
  const catiAlani = catiSayisi ? cati / catiSayisi : 0;
  const altDaireBrut = catiSayisi ? yeni.filter((b) => b.catiAlani).reduce((t, b) => t + b.alan.brut - b.catiAlani!.brut, 0) / catiSayisi : 0;
  if (kadikoyMu(g.parsel) && catiSayisi > 0 && catiAlani < altDaireBrut * 0.35 - EPS) {
    uyarilar.push({ seviye: "uyari", metin: `Çatı katı ${fmt(catiAlani)} m²; Kadıköy plan notu 42/k iki meyilli çatı yapılmazsa alt dairenin brütünün en az %35'ini (${fmt(altDaireBrut * 0.35)} m²) emsale saydırıyor. Belediyeden teyit edin.` });
  }
  if (g.parsel.mevcutIskan && g.parsel.mevcutIskan > E * k.brutEmsal + EPS) {
    uyarilar.push({ seviye: "uyari", metin: `Eski ruhsattaki iskân alanı (${fmt(g.parsel.mevcutIskan)} m²) yeni planın brütünden (${fmt(E * k.brutEmsal)} m²) büyük; riskli yapı plan notu (15.12.2025) eski alanla yapım hakkı verebilir. Belediyeden teyit edin.` });
  }
  if (!ortakEmsal) uyarilar.push({ seviye: "uyari", metin: "Giriş holü ve merdiven kulesi emsali girilmemiş; paylaşılan alan olduğundan yüksek görünür." });
  const ort = (x: number) => (nD ? x / nD : 0);
  const esitDaireler = eslesmeler.filter((e) => e.eski.kullanim === "daire").every((e) => Math.abs(e.yeni.alan.emsal - toplamVerilen / Math.max(nD, 1)) < EPS);
  const toplamAlinanEmsal = Math.abs(toplamVerilen - toplamHak) < EPS ? 0 : toplamVerilen - toplamHak;
  const sonuc: TeklifSonucu = {
    arsaEsas,
    tabanAlani,
    emsalHakki: E,
    toplamBrut: E * k.brutEmsal,
    malikHak,
    muteahhitHak,
    esitDaireler,
    hakDaire: alanOf(ort(toplamHak), k),
    malikDaire: alanOf(ort(toplamVerilen), k),
    alinanDaire: alanOf(ort(toplamAlinanEmsal), k),
    toplamAlinan: alanOf(toplamAlinanEmsal, k),
    toplamBedel: alanOf(toplamAlinanEmsal, k).net * fiyat,
    malikToplam,
    muteahhitToplam,
    sonMalikOrani: malikToplam / paylasilan,
    malikKatSayisi,
    muteahhitKatSayisi,
    muteahhitDukkan: mutZemin.dukkan + mutZemin.daire,
    ortakEmsal,
    katPlagi: plak * oran,
    catiEmsal: cati,
    artan: { ilk: ilkArtan, kararBekleyen: yerlesmeyen > KARAR_ESIGI && !yollar.includes("birak") ? yerlesmeyen : 0, olanak },
    katKapasitesi,
    oturum,
    yerlesmeyen,
    karmaKat: bosYer > 0 ? malikKatSayisi : undefined,
    gereksinim: gereksinimHesabi(g.parsel, yeni),
    kullanilanEmsal,
    yeniBolumler: yeni,
    eslesmeler,
    katlar,
    kurallar: [],
    uyarilar,
  };
  sonuc.kurallar = denetle(g, sonuc);
  for (const r of sonuc.kurallar) if (r.durum === "ihlal") uyarilar.push({ seviye: "hata", metin: `${r.aciklama} (${r.madde})` });
  return sonuc;
}

/**
 * Artan (ya da eksik) emsal için uygulanabilir yollar. Her satır, seçilirse çıkacak
 * binanın gerçek hesabıdır; imara sığmayan yol nedeni ile kapalı döner.
 */
export function artanSecenekleri(g: TeklifGirdisi, s: TeklifSonucu): ArtanSecenek[] {
  const secili = g.kurgu.artan ?? [];
  const dene = (artan: ArtanYolu[]) => hesapla({ ...g, kurgu: { ...g.kurgu, artan } });
  const bos = dene(["birak"]);
  const toplamDeger = (x: TeklifSonucu) => muteahhitDegeri(g, x) + x.toplamBedel;
  const temel = toplamDeger(bos);
  const ekle = s.artan.kararBekleyen > 0 ? secili.filter((x) => x !== "birak") : [];
  const yollar: ArtanYolu[] = s.artan.ilk < 0 ? ["kucult"] : ["sat", "dukkan", "zeminDaire", "dubleks", "kat", "birak"];
  return yollar.map((id) => {
    const acik = secili.includes(id);
    const o = s.artan.olanak[id];
    const y = acik ? s : dene([...ekle, id]);
    const once = ekle.length && !acik ? s.yerlesmeyen : s.artan.ilk;
    const yetersiz = !acik && id !== "birak" && id !== "kucult" && id !== "kat" && once - y.yerlesmeyen < EPS;
    return {
      id,
      secili: acik,
      uygun: o.uygun && !yetersiz,
      neden: o.neden ?? (yetersiz ? "Kalan alan bu yol için yetersiz." : undefined),
      kullanilan: y.kullanilanEmsal - bos.kullanilanEmsal,
      kalan: y.yerlesmeyen,
      malikNet: y.toplamAlinan.net - bos.toplamAlinan.net,
      malikBedel: y.toplamBedel - bos.toplamBedel,
      muteahhitNet: y.yeniBolumler.filter((b) => b.sahip === "muteahhit").reduce((t, b) => t + b.alan.net, 0) - bos.yeniBolumler.filter((b) => b.sahip === "muteahhit").reduce((t, b) => t + b.alan.net, 0),
      malikDaireNet: y.malikDaire.net,
      zeminNet: alanOf(y.muteahhitDukkan, g.katsayilar).net,
      catiNet: alanOf(y.catiEmsal, g.katsayilar).net,
      toplamKat: 1 + y.malikKatSayisi + y.muteahhitKatSayisi,
      deger: toplamDeger(y) - temel,
    };
  });
}

/** Müteahhit bölümlerinin satış değeri: net × fiyat × konum katsayısı (kat başına artış şerefiyedeki gibi). */
export function muteahhitDegeri(g: TeklifGirdisi, s: TeklifSonucu): number {
  const konut = g.satis?.konutNet || g.paylasim.m2FiyatNet || 0;
  const dukkan = g.satis?.dukkanNet || konut;
  const ser = g.paylasim.serefiye ?? { acik: false, zemin: 0.9, katArtisi: 0.01, on: 1.05, arka: 0.95 };
  // Tam müteahhit katı kaça bölünürse bölünsün iki cepheyi de kaplar; cephe ortalaması alınır
  const katsayi = (b: YeniBolum) =>
    b.kat > s.malikKatSayisi ? (konumKatsayisi(b.kat, "on", ser) + konumKatsayisi(b.kat, "arka", ser)) / 2 : konumKatsayisi(b.kat, b.cephe, ser);
  return s.yeniBolumler
    .filter((b) => b.sahip === "muteahhit")
    .reduce((t, b) => t + b.alan.net * (b.tip === "dukkan" ? dukkan : konut * katsayi(b)), 0);
}

/**
 * Aynı paylaşımla kurulabilecek binaları dener ve müteahhit satış değerine göre
 * sıralar. Malik hakları hepsinde aynıdır; hatalı kurgular elenir.
 */
export function alternatifler(g: TeklifGirdisi): Alternatif[] {
  const out: Alternatif[] = [];
  const simdiki = Math.max(1, Math.round(g.kurgu.muteahhitKattaDaire || g.kurgu.kattaDaire));
  const catilar = g.kurgu.catiAlani > 0 ? [true, false] : [false];
  for (const kattaDaire of new Set([g.kurgu.kattaDaire, 2, 3, 4, 5, 6])) {
    for (const mk of new Set([simdiki, 1, 2, 3, 4])) {
      for (const catiDubleks of catilar) {
        const s = hesapla({ ...g, kurgu: { ...g.kurgu, kattaDaire, muteahhitKattaDaire: mk, catiDubleks } });
        if (s.uyarilar.some((u) => u.seviye === "hata")) continue;
        const d = s.yeniBolumler.filter((b) => b.sahip === "muteahhit" && b.tip !== "dukkan");
        // Tam müteahhit katı yoksa müteahhit kat düzeni sonucu değiştirmez; tekrarları alma
        if (!s.muteahhitKatSayisi && mk !== simdiki) continue;
        // 40 m² netin altı ve 250 m² netin üstü bu bölgede satılabilir daire sayılmaz
        if (d.some((b) => b.alan.net < 40 || b.alan.net > 250)) continue;
        out.push({
          kattaDaire,
          muteahhitKattaDaire: mk,
          catiDubleks,
          dukkan: s.yeniBolumler.filter((b) => b.sahip === "muteahhit" && b.tip === "dukkan").reduce((t, b) => t + b.alan.net, 0),
          daireSayisi: d.length,
          ortNet: d.length ? d.reduce((t, b) => t + b.alan.net, 0) / d.length : 0,
          yerlesmeyen: s.yerlesmeyen,
          deger: muteahhitDegeri(g, s) + s.toplamBedel + alanOf(s.artan.kararBekleyen, g.katsayilar).net * (g.satis?.konutNet || g.paylasim.m2FiyatNet || 0),
          cepheDegisen: s.eslesmeler.filter((e) => e.cepheDegisti).length,
          secili: kattaDaire === g.kurgu.kattaDaire && mk === simdiki && catiDubleks === g.kurgu.catiDubleks,
        });
      }
    }
  }
  return out.sort((a, b) => b.deger - a.deger || a.yerlesmeyen - b.yerlesmeyen);
}

/**
 * Adım 5 — cephe grubu içinde sıra korumalı eşleştirme.
 * Dükkânlar dükkânlara, zemin daireleri zemin dairelerine, üst kat daireleri
 * aynı cephedeki yeni dairelere kat sırasıyla eşlenir. Bir grupta artan
 * bölümler diğer cephenin boş kalan yerlerine sırayla aktarılır.
 */
export function eslestir<T>(
  mevcut: MevcutBolum[],
  yeni: YeniBolum[],
  yap: (eski: MevcutBolum, y: YeniBolum) => T,
  /** Yeni zeminde kalacak eski daireler; verilmezse giriş ve bodrumdakilerin hepsi */
  zeminde: (b: MevcutBolum) => boolean = (b) => b.kat <= 0,
): T[] {
  const sira = (a: { kat: number; no: number }, b: { kat: number; no: number }) => a.kat - b.kat || a.no - b.no;
  const malik = yeni.filter((b) => b.sahip === "malik");
  const out: { no: number; t: T }[] = [];
  const esle = (eskiler: MevcutBolum[], yeniler: YeniBolum[]) => {
    const e = [...eskiler].sort(sira);
    const y = [...yeniler].sort(sira);
    e.forEach((b, i) => y[i] && out.push({ no: b.no, t: yap(b, y[i]) }));
    return { kalanEski: e.slice(y.length), kalanYeni: y.slice(e.length) };
  };

  esle(mevcut.filter((b) => b.kullanim === "dukkan"), malik.filter((b) => b.tip === "dukkan"));
  esle(
    mevcut.filter((b) => b.kullanim === "daire" && zeminde(b)),
    malik.filter((b) => b.tip === "daire" && b.kat === 0),
  );
  const ust = mevcut.filter((b) => b.kullanim === "daire" && !zeminde(b));
  const ustYeni = malik.filter((b) => b.tip === "daire" && b.kat > 0);
  const on = esle(ust.filter((b) => b.cephe === "on"), ustYeni.filter((b) => b.cephe === "on"));
  const arka = esle(ust.filter((b) => b.cephe === "arka"), ustYeni.filter((b) => b.cephe === "arka"));
  esle([...on.kalanEski, ...arka.kalanEski], [...on.kalanYeni, ...arka.kalanYeni]);

  return out.sort((a, b) => a.no - b.no).map((x) => x.t);
}

export function fmt(x: number, d = 2): string {
  return (Math.abs(x) < 0.005 ? 0 : x).toLocaleString("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function tl(x: number): string {
  return Math.round(x).toLocaleString("tr-TR") + " TL";
}

/** Eşit daireli mevcut binayı hızlı tanımlamak için yardımcı. */
export function mevcutUret(o: {
  zeminDukkan: number;
  dukkanBrut: number;
  zeminDaire: number;
  ustKat: number;
  kattaDaire: number;
  daireBrut: number;
}): MevcutBolum[] {
  const list: MevcutBolum[] = [];
  let no = 1;
  for (let i = 0; i < o.zeminDukkan; i++) list.push({ no: no++, kullanim: "dukkan", kat: 0, cephe: "on", brut: o.dukkanBrut });
  for (let i = 0; i < o.zeminDaire; i++) list.push({ no: no++, kullanim: "daire", kat: 0, cephe: "arka", brut: o.daireBrut });
  const c = katCepheleri(o.kattaDaire);
  for (let kat = 1; kat <= o.ustKat; kat++) {
    for (const cephe of c) list.push({ no: no++, kullanim: "daire", kat, cephe, brut: o.daireBrut });
  }
  return list;
}

/** Elimizdeki gerçek avan proje ve tekliflerde net / emsal: 1,02 (717/65) ile 1,09 (711/16) arası. */
const NET_EMSAL_ARALIK: [number, number] = [1.02, 1.09];

/** 1. aşama: yalnızca imar verisi, ortak alan ve katsayılarla çıkan yapı. */
export function yapiHesabi(g: TeklifGirdisi): YapiHesabi {
  const p = g.parsel;
  const k = g.katsayilar;
  const uyarilar: Uyari[] = [];
  const { arsaEsas, tabanAlani, emsalHakki: E } = imarHesabi(p);
  const giris = g.kurgu.girisEmsal || 0;
  const kule = g.kurgu.kuleEmsal || 0;
  const paylasilan = alanOf(E - giris - kule, k);

  const secenekler: KatSecenegi[] = [];
  for (let kat = 1; kat <= p.yencok; kat++) {
    const oturum = oturumHesabi(p, kat);
    const enCokBrut = Math.min(tabanAlani, oturum?.alan ?? Infinity);
    const gereken = alanOf((E - kule) / kat, k);
    secenekler.push({ kat, gereken, enCokBrut, oturum, sigar: gereken.brut <= enCokBrut + EPS && !(oturum && oturum.genislik < 6) });
  }
  const sigan = secenekler.filter((x) => x.sigar);
  if (!sigan.length) {
    const enCok = Math.max(0, ...secenekler.map((x) => (x.kat * x.enCokBrut) / k.brutEmsal));
    uyarilar.push({ seviye: "hata", metin: `Emsalin tamamı ${p.yencok} kata sığmıyor; en çok ${fmt(enCok)} m² emsal kullanılabiliyor. Bahçe mesafelerini, kat sınırını ve TAKS'ı kontrol edin.` });
  }
  if (p.taks > 1) uyarilar.push({ seviye: "hata", metin: "TAKS 1'den büyük olamaz; virgülü kontrol edin." });
  else if (p.taks > 0.6) uyarilar.push({ seviye: "uyari", metin: `TAKS ${fmt(p.taks)} alışılmadık derecede yüksek; belgeden kontrol edin.` });
  if (p.kaks > 5) uyarilar.push({ seviye: "uyari", metin: `KAKS ${fmt(p.kaks)} alışılmadık derecede yüksek; belgeden kontrol edin.` });
  if (!(p.hisse > 0 && p.hisse <= 1)) uyarilar.push({ seviye: "hata", metin: "Hisse oranı 0 ile 1 arasında olmalı." });
  if (p.en && p.boy && Math.abs((p.en * p.boy) / (p.tapuAlani - p.terk) - 1) > 0.03) {
    uyarilar.push({ seviye: "uyari", metin: `Cephe × derinlik ${fmt(p.en * p.boy)} m², net parsel ${fmt(p.tapuAlani - p.terk)} m². Parsel dikdörtgen değilse oturum yalnızca yaklaşıktır.` });
  }
  for (const r of parselKurallari(p)) if (r.durum === "uyari") uyarilar.push({ seviye: "uyari", metin: `${r.ad} ${r.deger}, ${r.sinir} olmalı (${r.madde}). ${r.aciklama}` });
  if (!p.en || !p.boy) uyarilar.push({ seviye: "uyari", metin: "Parsel cephesi ve derinliği girilmedi; bahçe mesafelerinin binayı daraltıp daraltmadığı denetlenemiyor." });
  if (!giris && !kule) uyarilar.push({ seviye: "uyari", metin: "Giriş holü ve merdiven kulesi emsali girilmemiş; paylaşılan alan olduğundan yüksek görünür." });

  const eski = p.mevcutIskan && p.mevcutIskan > 0 ? p.mevcutIskan : undefined;
  const toplam = alanOf(E, k);
  return {
    arsaEsas,
    tabanAlani,
    toplam,
    ortak: alanOf(giris + kule, k),
    paylasilan,
    netAralik: [paylasilan.emsal * NET_EMSAL_ARALIK[0], paylasilan.emsal * NET_EMSAL_ARALIK[1]],
    secenekler,
    enAzKat: sigan[0]?.kat,
    enCokKat: sigan.at(-1)?.kat,
    eskiHak: eski ? { brut: eski, net: eski * k.netBrut, avantajli: eski > toplam.brut + EPS } : undefined,
    uyarilar,
  };
}

/** Katta daire sayısı boş bırakılınca kullanılan öneri: hatasız, en az boşa giden, cepheyi koruyan, eski düzene en yakın. */
export function onerilenKattaDaire(g: TeklifGirdisi): number {
  const katlar = new Map<number, number>();
  for (const b of g.mevcut) if (b.kullanim === "daire" && b.kat > 0) katlar.set(b.kat, (katlar.get(b.kat) ?? 0) + 1);
  const eski = Math.max(2, ...katlar.values());
  let secim = 2;
  let puan: number[] = [];
  for (const n of [1, 2, 3, 4, 5, 6, 8]) {
    // Artan alan için henüz karar verilmediyse sığıp sığmadığı kat plağını büyüterek sınanır
    const s = hesapla({ ...g, kurgu: { ...g.kurgu, kattaDaire: n, artan: g.kurgu.artan ?? ["sat"] } });
    const x = [
      s.uyarilar.filter((u) => u.seviye === "hata").length,
      Math.round(s.yerlesmeyen),
      s.eslesmeler.filter((e) => e.cepheDegisti).length,
      s.eslesmeler.filter((e) => Math.abs(e.tipFarki) > 0.15 * e.yeni.alan.net).length,
      Math.abs(n - eski),
    ];
    const ilk = puan.findIndex((v, i) => v !== x[i]);
    if (!puan.length || (ilk >= 0 && x[ilk] < puan[ilk])) {
      puan = x;
      secim = n;
    }
  }
  return secim;
}

const dolu = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);

/** 5. adım: bu oranla müteahhidin eline ne kalır. Maliyet ya da satış fiyatı yoksa tanımsız. */
export function fizibilite(g: TeklifGirdisi, s: TeklifSonucu): Fizibilite | undefined {
  const m = g.maliyet?.brutM2;
  const konut = g.satis?.konutNet || g.paylasim.m2FiyatNet;
  if (!dolu(m) || !(m > 0) || !dolu(konut) || !(konut > 0)) return undefined;
  const dukkan = g.satis?.dukkanNet || konut;
  const satisGeliri = s.yeniBolumler.filter((b) => b.sahip === "muteahhit").reduce((t, b) => t + b.alan.net * (b.tip === "dukkan" ? dukkan : konut), 0);
  const ciro = satisGeliri + s.toplamBedel;
  const insaat = s.kullanilanEmsal * g.katsayilar.brutEmsal * m;
  const bodrum = s.gereksinim.bodrumAlani * m;
  const say = g.mevcut.length;
  const kira = say * ((dolu(g.ticari.kiraAylik) ? g.ticari.kiraAylik : 0) * (dolu(g.ticari.sureAy) ? g.ticari.sureAy : 0) + (dolu(g.ticari.tasinma) ? g.ticari.tasinma : 0));
  const diger = (insaat + bodrum) * (dolu(g.maliyet?.digerOran) ? g.maliyet.digerOran : 0);
  const gider = insaat + bodrum + kira + diger;
  return { satisGeliri, malikOdemesi: s.toplamBedel, ciro, insaat, bodrum, kira, diger, gider, kar: ciro - gider, karOrani: ciro > 0 ? (ciro - gider) / ciro : 0 };
}

/** Malik oranını değiştirerek küçülme ile müteahhit kârını yan yana koyar. */
export function oranTablosu(g: TeklifGirdisi, oranlar: number[]): OranSatiri[] {
  return oranlar.flatMap((malikOrani) => {
    const s = hesapla({ ...g, paylasim: { ...g.paylasim, malikOrani } });
    const f = fizibilite(g, s);
    if (!f) return [];
    const d = s.eslesmeler.filter((e) => e.eski.kullanim === "daire");
    const eski = d.reduce((t, e) => t + e.eskiNet, 0);
    const hak = d.reduce((t, e) => t + e.hak.net, 0);
    return [{ malikOrani, hakNet: d.length ? hak / d.length : 0, degisim: eski > 0 ? hak / eski - 1 : 0, kar: f.kar, karOrani: f.karOrani, uygun: !s.uyarilar.some((u) => u.seviye === "hata") }];
  });
}

/** Hedef kârı sağlayan en yüksek malik oranı (yarım puan adımlarla). */
export function enYuksekMalikOrani(g: TeklifGirdisi): number | undefined {
  const hedef = g.maliyet?.hedefKar;
  if (!dolu(hedef)) return undefined;
  const l = oranTablosu(g, Array.from({ length: 101 }, (_, i) => 0.4 + i * 0.005));
  return l.filter((x) => x.uygun && x.karOrani >= hedef).at(-1)?.malikOrani;
}
