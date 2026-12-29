import type {
  Alan,
  Alternatif,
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

const EPS = 0.005;
/** Bundan küçük artık alandan ayrı bir zemin bölümü çıkmaz, müteahhit daireleri büyütülür (emsal m²) */
const EN_KUCUK_ZEMIN = 20;
/** Müteahhit katı malik katının en az bu oranında olabilir; altındaysa kat yapılmaz, alan zemine gider */
const EN_AZ_MUT_KATI = 0.95;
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

/**
 * Hakları en çok 3 daire tipinde toplar. Her tip, içindeki hakların
 * ortalamasıdır; toplam alan değişmez. Haklar tipten %3'ten fazla sapmıyorsa
 * daha az tip kullanılır.
 */
export function tiplere(haklar: Map<number, number>, enCok = 3): Map<number, number> {
  const l = [...haklar.entries()].sort((a, b) => a[1] - b[1]);
  const n = l.length;
  if (n === 0) return new Map();
  const grup = (i: number, j: number) => {
    const x = l.slice(i, j).map((e) => e[1]);
    const ort = x.reduce((t, v) => t + v, 0) / x.length;
    return { ort, sapma: Math.max(...x.map((v) => Math.abs(v - ort) / ort)), hata: x.reduce((t, v) => t + (v - ort) ** 2, 0) };
  };
  let secilen: number[] = [0, n];
  for (let adet = 1; adet <= Math.min(enCok, n); adet++) {
    let enIyi = Infinity;
    const dene = (kes: number[]) => {
      const hata = kes.slice(1).reduce((t, j, i) => t + grup(kes[i], j).hata, 0);
      if (hata < enIyi - 1e-9) {
        enIyi = hata;
        secilen = kes;
      }
    };
    if (adet === 1) dene([0, n]);
    else if (adet === 2) for (let i = 1; i < n; i++) dene([0, i, n]);
    else for (let i = 1; i < n - 1; i++) for (let j = i + 1; j < n; j++) dene([0, i, j, n]);
    if (secilen.slice(1).every((j, i) => grup(secilen[i], j).sapma <= 0.03)) break;
  }
  const out = new Map<number, number>();
  secilen.slice(1).forEach((j, i) => {
    const { ort } = grup(secilen[i], j);
    l.slice(secilen[i], j).forEach(([no]) => out.set(no, ort));
  });
  return out;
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

const kadikoyMu = (p: TeklifGirdisi["parsel"]) => p.ilce.trim().toLocaleLowerCase("tr") === "kadıköy";

/**
 * Çekme mesafelerinden kalan oturum. Kadıköy plan notu 10 (22.05.2026): arka bahçe
 * 5 kattan, yan bahçe 10 kattan sonra kat başına 0,30 m artar. Diğer ilçelerde
 * Planlı Alanlar İmar Yönetmeliği m.23: 4 kattan sonra kat başına 0,50 m.
 * Artış bütün binaya uygulanır (güvenli taraf); parsel dikdörtgen kabul edilir.
 */
export function oturumHesabi(p: TeklifGirdisi["parsel"], kat: number): Oturum | undefined {
  if (!(p.en && p.en > 0) || !(p.boy && p.boy > 0)) return undefined;
  const k = kadikoyMu(p);
  const yan = (p.cekmeYan ?? (k ? 4 : 3)) + Math.max(0, kat - (k ? 10 : 4)) * (k ? 0.3 : 0.5);
  const arka = (p.cekmeArka ?? (k ? 4 : 3)) + Math.max(0, kat - (k ? 5 : 4)) * (k ? 0.3 : 0.5);
  const genislik = Math.max(0, p.en - 2 * yan);
  const derinlik = Math.max(0, p.boy - (p.cekmeOn ?? 5) - arka);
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
  const verilen = g.paylasim.tipleme && daireHavuzu > 0 ? tiplere(alan) : alan;
  const kalanHedefin = daireler.filter((b) => g.paylasim.hedefNet && (hak.get(b.no) ?? 0) > hedefEmsal + EPS).length;
  if (kalanHedefin) {
    uyarilar.push({ seviye: "uyari", metin: `${kalanHedefin} malikin baz hakkı hedef net alanı zaten aşıyor; bu malikler m² satın almaz.` });
  }

  const toplamVerilen = [...verilen.values()].reduce((s, x) => s + x, 0);
  const toplamHak = [...hak.values()].reduce((s, x) => s + x, 0);
  const malikToplam = dukkanToplam + toplamVerilen;
  const muteahhitToplam = paylasilan - malikToplam;
  if (muteahhitToplam < -EPS) {
    uyarilar.push({ seviye: "hata", metin: "Maliklere verilen alan emsal hakkını aşıyor; malik oranını ya da hedef alanı düşürün." });
  }
  const esitDaireler = [...verilen.values()].every((x) => Math.abs(x - toplamVerilen / Math.max(nD, 1)) < EPS);
  // Müteahhit dairesi ve kat kalıbı için tip daire
  const tipEmsal = nD ? toplamVerilen / nD : 0;

  // Adım 3: yeni bina kurgusu
  // Eski binada bodrumda da daire varsa giriş ve bodrum daireleri birlikte yeni zemine sığmayabilir;
  // sığmayanlar (önce bodrumdakiler) üst katlara alınır
  const tahminiKat = Math.min(g.parsel.yencok, tipEmsal > 0 ? 1 + Math.ceil(paylasilan / (kd * tipEmsal)) : 1);
  const zeminSinir = Math.min(tabanAlani, oturumHesabi(g.parsel, tahminiKat)?.alan ?? Infinity) / k.brutEmsal - giris - dukkanToplam;
  const zeminDaireleri: MevcutBolum[] = [];
  let zeminDolu = 0;
  for (const b of daireler.filter((x) => x.kat <= 0).sort((x, y) => y.kat - x.kat)) {
    const a = verilen.get(b.no) ?? 0;
    if (zeminDolu + a > zeminSinir + EPS) continue;
    zeminDolu += a;
    zeminDaireleri.push(b);
  }
  const ustDaireler = daireler.filter((b) => !zeminDaireleri.includes(b));
  const yukari = ustDaireler.filter((b) => b.kat <= 0).length;
  if (yukari) uyarilar.push({ seviye: "uyari", metin: `Giriş ve bodrumdaki dairelerin ${yukari} tanesi yeni zemine sığmıyor; üst katlara yerleştirildi.` });
  const malikKatSayisi = Math.ceil(ustDaireler.length / kd);
  const katEmsal = kd * tipEmsal;
  const km = Math.max(1, Math.round(g.kurgu.muteahhitKattaDaire || kd));
  const catiAlani = g.kurgu.catiDubleks ? g.kurgu.catiAlani : 0;
  const M = Math.max(0, muteahhitToplam);
  // Yarım kalan son malik katındaki boş yerler müteahhide verilir (karma kat)
  const bosYer = malikKatSayisi * kd - ustDaireler.length;
  const karmaSayisi = tipEmsal > 0 ? Math.min(bosYer, Math.floor((M + EPS) / tipEmsal)) : 0;
  if (bosYer > karmaSayisi) {
    uyarilar.push({ seviye: "uyari", metin: `${malikKatSayisi}. katta ${bosYer - karmaSayisi} dairelik yer boş kalıyor; müteahhit payı doldurmaya yetmiyor.` });
  }
  const katLimiti = Math.max(0, g.parsel.yencok - 1 - malikKatSayisi);
  const kalanM = M - karmaSayisi * tipEmsal;
  let muteahhitKatSayisi = katEmsal > 0 ? Math.max(0, Math.floor((kalanM - km * catiAlani + EPS) / katEmsal)) : 0;
  // Son kat birkaç m² eksik kalıyorsa kattan vazgeçilmez, müteahhit daireleri biraz küçültülür
  if (katEmsal > 0 && (kalanM - km * catiAlani) / (muteahhitKatSayisi + 1) >= katEmsal * EN_AZ_MUT_KATI) muteahhitKatSayisi++;
  if (muteahhitKatSayisi > katLimiti) {
    uyarilar.push({ seviye: "uyari", metin: `Kat sınırı (${g.parsel.yencok}) nedeniyle müteahhide ${katLimiti} tam kat verilebiliyor; artan emsal zemine ve müteahhit dairelerine dağıtıldı.` });
    muteahhitKatSayisi = katLimiti;
  }
  // Çatı katı en üst katın müteahhit dairelerine bağlanır; tam kat yoksa karma kattakilere
  const catiSayisi = !(catiAlani > 0) ? 0 : muteahhitKatSayisi > 0 ? km : kalanM + EPS >= karmaSayisi * catiAlani ? karmaSayisi : 0;
  const catiKullan = catiSayisi > 0;
  const cati = catiSayisi * catiAlani;
  const toplamKat = 1 + malikKatSayisi + muteahhitKatSayisi;

  // Bir katın taşıyabileceği emsal: TAKS ve çekme sonrası oturumun küçüğü (çıkmalar dahil kat alanı da TAKS'ı geçemez)
  const oturum = oturumHesabi(g.parsel, toplamKat);
  const oturumAlani = Math.min(tabanAlani, oturum?.alan ?? Infinity);
  const katKapasitesi = oturumAlani / k.brutEmsal;

  // Artan emsal önce zemine (sığdığı kadar), sonra müteahhit dairelerini büyütmeye gider
  const fark = kalanM - muteahhitKatSayisi * katEmsal - cati;
  const katKuculme = fark < 0 && muteahhitKatSayisi > 0 ? fark / muteahhitKatSayisi : 0;
  let artik = Math.max(0, fark);
  const malikZemin = dukkanToplam + zeminDaireleri.reduce((t, b) => t + (verilen.get(b.no) ?? 0), 0);
  const zeminBos = Math.max(0, katKapasitesi - giris - malikZemin);
  const zeminAdayi = g.kurgu.zeminArtaniDukkan ? Math.min(artik, zeminBos) : 0;
  const muteahhitDukkan = zeminAdayi >= EN_KUCUK_ZEMIN ? zeminAdayi : 0;
  artik -= muteahhitDukkan;
  // Büyütme: önce tam müteahhit katları eşit büyür, sonra karma kattaki müteahhit daireleri
  const katBuyume = katKuculme < 0 ? katKuculme : muteahhitKatSayisi > 0 ? Math.min(artik / muteahhitKatSayisi, Math.max(0, katKapasitesi - katEmsal)) : 0;
  artik -= Math.max(0, katBuyume) * muteahhitKatSayisi;
  const karmaMalik = ustDaireler.length - (malikKatSayisi - 1) * kd;
  const karmaBuyume = karmaSayisi > 0 ? Math.min(artik, Math.max(0, katKapasitesi - (karmaMalik + karmaSayisi) * tipEmsal)) : 0;
  artik -= karmaBuyume;
  const yerlesmeyen = artik > EPS ? artik : 0;
  if (yerlesmeyen) {
    uyarilar.push({ seviye: "uyari", metin: `${fmt(yerlesmeyen)} m² emsal bu kurguda hiçbir kata sığmıyor ve boşa gidiyor; alternatifler tablosundan başka bir kurgu seçin.` });
  }
  const zeminKalan = zeminBos - muteahhitDukkan;
  if (muteahhitKatSayisi > 0 && zeminKalan >= tipEmsal && tipEmsal > 0) {
    uyarilar.push({ seviye: "uyari", metin: `Zemin katta ${fmt(zeminKalan)} m² emsallik yer boş kalıyor; müteahhit bölümlerinden biri zemine alınıp bina alçaltılabilir.` });
  }
  if (katBuyume > katEmsal * 0.03) {
    uyarilar.push({ seviye: "uyari", metin: `Müteahhit katları malik katlarından ${fmt(katBuyume)} m² emsal daha büyük; üst katların taşması çıkma sınırı ve taşıyıcı sistem için çizimde kontrol edilmeli.` });
  }

  // Yeni bağımsız bölümler. Malik dairelerinin alanı eşleştirmeden sonra
  // yerleşen malikin hakkına göre yazılır.
  const yeni: YeniBolum[] = [];
  let no = 1;
  for (let i = 0; i < dukkanlar.length; i++) {
    yeni.push({ no: no++, sahip: "malik", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(dukkanToplam / dukkanlar.length, k) });
  }
  zeminDaireleri.forEach((b) => {
    yeni.push({ no: no++, sahip: "malik", tip: "daire", kat: 0, cephe: b.cephe, alan: alanOf(tipEmsal, k) });
  });
  const cepheler = katCepheleri(kd);
  // Karma katta maliklere, eski cephe sayıları tutacak şekilde yer ayrılır
  const onMalik = ustDaireler.filter((b) => b.cephe === "on").length - (malikKatSayisi - 1) * cepheler.filter((c) => c === "on").length;
  for (let kat = 1; kat <= malikKatSayisi; kat++) {
    if (kat < malikKatSayisi || bosYer === 0) {
      for (const c of cepheler) yeni.push({ no: no++, sahip: "malik", tip: "daire", kat, cephe: c, alan: alanOf(tipEmsal, k) });
      continue;
    }
    const onYer = cepheler.filter((c) => c === "on").length;
    const on = Math.min(onYer, Math.max(onMalik, karmaMalik - (kd - onYer), 0), karmaMalik);
    let kalanOn = on;
    let kalanArka = karmaMalik - on;
    let kalanMut = karmaSayisi;
    for (const c of cepheler) {
      const malikYeri = c === "on" ? kalanOn-- > 0 : kalanArka-- > 0;
      if (malikYeri) yeni.push({ no: no++, sahip: "malik", tip: "daire", kat, cephe: c, alan: alanOf(tipEmsal, k) });
      else if (kalanMut-- > 0) {
        const dubleks = muteahhitKatSayisi === 0 && catiKullan;
        yeni.push({
          no: no++,
          sahip: "muteahhit",
          tip: dubleks ? "dubleks" : "daire",
          kat,
          cephe: c,
          alan: alanOf(tipEmsal + karmaBuyume / karmaSayisi + (dubleks ? catiAlani : 0), k),
          catiAlani: dubleks ? alanOf(catiAlani, k) : undefined,
        });
      }
    }
  }
  const mutEmsal = (katEmsal + katBuyume) / km;
  for (let i = 1; i <= muteahhitKatSayisi; i++) {
    const dubleks = catiKullan && i === muteahhitKatSayisi;
    for (const c of katCepheleri(km)) {
      yeni.push({
        no: no++,
        sahip: "muteahhit",
        tip: dubleks ? "dubleks" : "daire",
        kat: malikKatSayisi + i,
        cephe: c,
        alan: alanOf(mutEmsal + (dubleks ? catiAlani : 0), k),
        catiAlani: dubleks ? alanOf(catiAlani, k) : undefined,
      });
    }
  }
  const zeminTicaret = g.kurgu.zeminTicaret !== false;
  if (muteahhitDukkan > EPS) {
    const adet = zeminTicaret ? 1 : Math.max(1, Math.round(muteahhitDukkan / Math.max(tipEmsal, 1)));
    for (let i = 0; i < adet; i++) {
      yeni.push({ no: no++, sahip: "muteahhit", tip: zeminTicaret ? "dukkan" : "daire", kat: 0, cephe: zeminTicaret ? "on" : "arka", alan: alanOf(muteahhitDukkan / adet, k) });
    }
  }

  // Adım 5: eşleştirme; ardından malik dairelerine hakları yazılır
  const ciftler = eslestir(g.mevcut, yeni, (eski, y) => ({ eski, y }), (b) => zeminDaireleri.includes(b));
  for (const { eski, y } of ciftler) {
    y.alan = alanOf(eski.kullanim === "daire" ? (verilen.get(eski.no) ?? tipEmsal) : dukkanEmsal(eski), k);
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
    const alinan = alanOf(daire ? (alan.get(eski.no) ?? 0) - h : 0, k);
    const tipFarki = daire ? alanOf((verilen.get(eski.no) ?? 0) - (alan.get(eski.no) ?? 0), k).net : 0;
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
  if (g.paylasim.tipleme && eslesmeler.some((e) => Math.abs(e.tipFarki) > 0.05) && !(fiyat > 0)) {
    uyarilar.push({ seviye: "uyari", metin: "Daire tipine yuvarlama farkı var; parayla denkleştirmek için m² satış fiyatını girin." });
  }
  // Aynı kolondaki malik daireleri üst üste gelmiyorsa tip kat bozulur
  const imza = (kat: number) => yeni.filter((b) => b.kat === kat && b.sahip === "malik").map((b) => `${b.cephe}${b.alan.net.toFixed(1)}`).sort().join("|");
  const duzenler = new Set(Array.from({ length: Math.max(0, malikKatSayisi - (bosYer ? 1 : 0)) }, (_, i) => imza(i + 1)));
  if (duzenler.size > 1) {
    uyarilar.push({ seviye: "uyari", metin: `Malik katlarında ${duzenler.size} farklı kat düzeni oluşuyor; büyük ve küçük daireler üst üste gelmiyor, mimar taşıyıcı sistemi kontrol etmeli.` });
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
    muteahhitDukkan > EPS && (zeminTicaret ? "müteahhit dükkânı" : "müteahhit dairesi"),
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
  if (catiKullan) {
    katlar.push({ kat: enUst + 1, ad: "Çatı", emsal: cati, brut: cati * k.brutEmsal, bolumler: `${catiSayisi} dubleks üst kat` });
  }
  if (kule > 0) katlar.push({ kat: enUst + 2, ad: "Kule", emsal: kule, brut: kule * k.brutEmsal, bolumler: "merdiven ve asansör kulesi" });
  const kullanilanEmsal = katlar.reduce((s, r) => s + r.emsal, 0);

  // Kontroller
  if (kullanilanEmsal > E + EPS) uyarilar.push({ seviye: "hata", metin: `Kullanılan emsal (${fmt(kullanilanEmsal)}) emsal hakkını (${fmt(E)}) aşıyor.` });
  const sinir = oturum && oturum.alan < tabanAlani ? `çekme sonrası oturum (${fmt(oturumAlani)} m²)` : `taban alanı (${fmt(tabanAlani)} m²)`;
  for (const r of katlar) {
    if (r.kat <= enUst && r.emsal > katKapasitesi + EPS) {
      uyarilar.push({ seviye: "hata", metin: `${r.ad} brütü ${fmt(r.brut)} m²; ${sinir} aşılıyor. Katta daire sayısını ya da daire alanını düşürün.` });
    }
  }
  if (oturum && oturum.genislik < 6) uyarilar.push({ seviye: "hata", metin: `Yan bahçelerden sonra bina genişliği ${fmt(oturum.genislik)} m; en az 6 m gerekir.` });
  const altDaireBrut = catiKullan ? (muteahhitKatSayisi > 0 ? mutEmsal : tipEmsal + karmaBuyume / karmaSayisi) * k.brutEmsal : 0;
  if (kadikoyMu(g.parsel) && catiKullan && catiAlani < altDaireBrut * 0.35 - EPS) {
    uyarilar.push({ seviye: "uyari", metin: `Çatı katı ${fmt(catiAlani)} m²; Kadıköy plan notu 42/k iki meyilli çatı yapılmazsa alt dairenin brütünün en az %35'ini (${fmt(altDaireBrut * 0.35)} m²) emsale saydırıyor. Belediyeden teyit edin.` });
  }
  if (g.parsel.mevcutIskan && g.parsel.mevcutIskan > E * k.brutEmsal + EPS) {
    uyarilar.push({ seviye: "uyari", metin: `Eski ruhsattaki iskân alanı (${fmt(g.parsel.mevcutIskan)} m²) yeni planın brütünden (${fmt(E * k.brutEmsal)} m²) büyük; riskli yapı plan notu (15.12.2025) eski alanla yapım hakkı verebilir. Belediyeden teyit edin.` });
  }
  if (!ortakEmsal) uyarilar.push({ seviye: "uyari", metin: "Giriş holü ve merdiven kulesi emsali girilmemiş; paylaşılan alan olduğundan yüksek görünür." });
  if (1 + enUst > g.parsel.yencok) uyarilar.push({ seviye: "hata", metin: `Kat adedi (${1 + enUst}) yençok sınırını (${g.parsel.yencok}) aşıyor.` });

  const ort = (x: number) => (nD ? x / nD : 0);
  const toplamAlinanEmsal = Math.abs(toplamVerilen - toplamHak) < EPS ? 0 : toplamVerilen - toplamHak;
  return {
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
    muteahhitDukkan,
    ortakEmsal,
    katKapasitesi,
    oturum,
    yerlesmeyen,
    karmaKat: karmaSayisi > 0 ? malikKatSayisi : undefined,
    gereksinim: gereksinimHesabi(g.parsel, yeni),
    kullanilanEmsal,
    yeniBolumler: yeni,
    eslesmeler,
    katlar,
    uyarilar,
  };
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
          deger: muteahhitDegeri(g, s),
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
    const s = hesapla({ ...g, kurgu: { ...g.kurgu, kattaDaire: n } });
    const x = [
      s.uyarilar.filter((u) => u.seviye === "hata").length,
      Math.round(s.yerlesmeyen),
      s.eslesmeler.filter((e) => e.cepheDegisti).length,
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
