import type {
  Alan,
  Alternatif,
  Cephe,
  Eslesme,
  KatSatiri,
  Gereksinim,
  MevcutBolum,
  Oturum,
  TeklifGirdisi,
  TeklifSonucu,
  Uyari,
  YeniBolum,
} from "./types";

const EPS = 0.005;
/** Bundan küçük artık alandan ayrı bir zemin bölümü çıkmaz, müteahhit daireleri büyütülür (emsal m²) */
const EN_KUCUK_ZEMIN = 20;
/** Bodrumda araç başına manevra dahil alan kabulü, m² (yönetmelik asgarisi 20) */
const ARAC_ALANI = 30;
/** Su deposu, hidrofor, elektrik, sirkülasyon için kabul, m² */
const TEKNIK_ALAN = 60;

/** Emsal alanından brüt ve net alanı türetir. */
export function alanOf(emsal: number, k: { brutEmsal: number; netBrut: number }): Alan {
  const brut = emsal * k.brutEmsal;
  return { emsal, brut, net: brut * k.netBrut };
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
export function agirliklar(daireler: MevcutBolum[], yontem: TeklifGirdisi["paylasim"]["dagitim"], uyarilar: Uyari[]): Map<number, number> {
  const w = new Map<number, number>();
  const esit = () => daireler.forEach((b) => w.set(b.no, 1 / daireler.length));
  if (!yontem || yontem === "esit" || daireler.length === 0) {
    esit();
    return w;
  }
  const deger = (b: MevcutBolum) => (yontem === "eskiM2" ? b.brut : (b.arsaPayi ?? 0));
  const eksik = daireler.filter((b) => !(deger(b) > 0));
  if (eksik.length) {
    uyarilar.push({
      seviye: "hata",
      metin: `${yontem === "eskiM2" ? "Eski brüt m²" : "Arsa payı"} ${eksik.length} dairede girilmemiş (BB ${eksik.map((b) => b.no).join(", ")}); eşit dağıtım kullanıldı.`,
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
  const zeminDaireleri = daireler.filter((b) => b.kat === 0);
  const ustDaireler = daireler.filter((b) => b.kat > 0);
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
  const dukkanToplam = dukkanlar.length * g.kurgu.malikDukkanEmsal;
  const daireHavuzu = malikHak - dukkanToplam;
  const w = agirliklar(daireler, g.paylasim.dagitim, uyarilar);
  const hedefEmsal = g.paylasim.hedefNet ? g.paylasim.hedefNet / (k.brutEmsal * k.netBrut) : 0;
  const hak = new Map<number, number>();
  const verilen = new Map<number, number>();
  for (const b of daireler) {
    const h = daireHavuzu * (w.get(b.no) ?? 0);
    hak.set(b.no, h);
    verilen.set(b.no, Math.max(h, hedefEmsal));
  }
  const kalanHedefin = daireler.filter((b) => g.paylasim.hedefNet && (hak.get(b.no) ?? 0) > hedefEmsal + EPS).length;
  if (kalanHedefin) {
    uyarilar.push({ seviye: "uyari", metin: `${kalanHedefin} malikin baz hakkı hedef net alanı zaten aşıyor; bu malikler m² satın almaz.` });
  }

  const toplamVerilen = [...verilen.values()].reduce((s, x) => s + x, 0);
  const toplamHak = [...hak.values()].reduce((s, x) => s + x, 0);
  const malikToplam = dukkanToplam + toplamVerilen;
  const muteahhitToplam = paylasilan - malikToplam;
  if (muteahhitToplam < -EPS) {
    uyarilar.push({ seviye: "hata", metin: "Maliklere verilen alan emsal hakkını aşıyor; hedef net alanı düşürün." });
  }
  const esitDaireler = [...verilen.values()].every((x) => Math.abs(x - toplamVerilen / Math.max(nD, 1)) < EPS);
  // Müteahhit dairesi ve kat kalıbı için tip daire
  const tipEmsal = g.paylasim.hedefNet ? Math.max(hedefEmsal, nD ? toplamVerilen / nD : 0) : nD ? toplamVerilen / nD : 0;

  // Adım 3: yeni bina kurgusu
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
  let artik = Math.max(0, kalanM - muteahhitKatSayisi * katEmsal - cati);
  const malikZemin = dukkanToplam + zeminDaireleri.reduce((t, b) => t + (verilen.get(b.no) ?? 0), 0);
  const zeminBos = Math.max(0, katKapasitesi - giris - malikZemin);
  const zeminAdayi = g.kurgu.zeminArtaniDukkan ? Math.min(artik, zeminBos) : 0;
  const muteahhitDukkan = zeminAdayi >= EN_KUCUK_ZEMIN ? zeminAdayi : 0;
  artik -= muteahhitDukkan;
  // Büyütme: önce tam müteahhit katları eşit büyür, sonra karma kattaki müteahhit daireleri
  const katBuyume = muteahhitKatSayisi > 0 ? Math.min(artik / muteahhitKatSayisi, Math.max(0, katKapasitesi - katEmsal)) : 0;
  artik -= katBuyume * muteahhitKatSayisi;
  const karmaMalik = ustDaireler.length - (malikKatSayisi - 1) * kd;
  const karmaBuyume = karmaSayisi > 0 ? Math.min(artik, Math.max(0, katKapasitesi - (karmaMalik + karmaSayisi) * tipEmsal)) : 0;
  artik -= karmaBuyume;
  const yerlesmeyen = artik > EPS ? artik : 0;
  if (yerlesmeyen) {
    uyarilar.push({ seviye: "uyari", metin: `${fmt(yerlesmeyen)} m² emsal bu kurguda hiçbir kata sığmıyor ve boşa gidiyor; alternatifler tablosundan başka bir kurgu seçin.` });
  }
  if (katBuyume > katEmsal * 0.03) {
    uyarilar.push({ seviye: "uyari", metin: `Müteahhit katları malik katlarından ${fmt(katBuyume)} m² emsal daha büyük; üst katların taşması çıkma sınırı ve taşıyıcı sistem için çizimde kontrol edilmeli.` });
  }

  // Yeni bağımsız bölümler. Malik dairelerinin alanı eşleştirmeden sonra
  // yerleşen malikin hakkına göre yazılır.
  const yeni: YeniBolum[] = [];
  let no = 1;
  for (let i = 0; i < dukkanlar.length; i++) {
    yeni.push({ no: no++, sahip: "malik", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(g.kurgu.malikDukkanEmsal, k) });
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
  const ciftler = eslestir(g.mevcut, yeni, (eski, y) => ({ eski, y }));
  for (const { eski, y } of ciftler) {
    if (eski.kullanim === "daire") y.alan = alanOf(verilen.get(eski.no) ?? tipEmsal, k);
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
    const h = daire ? (hak.get(eski.no) ?? 0) : g.kurgu.malikDukkanEmsal;
    const alinan = alanOf(daire ? (verilen.get(eski.no) ?? 0) - h : 0, k);
    const eskiNet = eski.net ?? eski.brut * k.netBrut;
    const agirlik = daire ? (w.get(eski.no) ?? 0) : 0;
    return {
      eski,
      yeni: y,
      hak: alanOf(h, k),
      alinan,
      bedel: alinan.net * fiyat,
      cepheDegisti: eski.kullanim === "daire" && eski.cephe !== y.cephe,
      kuculdu: y.alan.net < eskiNet - EPS,
      agirlik,
      katsayi: ser && daire ? konumKatsayisi(y.kat, y.cephe, ser) : undefined,
      serefiyeFarki: ser && daire ? prim({ eski, y }) - agirlik * toplamPrim : undefined,
    };
  });
  const kucukler = eslesmeler.filter((e) => e.kuculdu && e.eski.kullanim === "daire").length;
  if (kucukler) uyarilar.push({ seviye: "uyari", metin: `${kucukler} malikin yeni dairesi eski dairesinden küçük (net).` });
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
  const toplamAlinanEmsal = toplamVerilen - toplamHak;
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
  for (const kattaDaire of new Set([g.kurgu.kattaDaire, 2, 3, 4])) {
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
    mevcut.filter((b) => b.kullanim === "daire" && b.kat === 0),
    malik.filter((b) => b.tip === "daire" && b.kat === 0),
  );
  const ust = mevcut.filter((b) => b.kullanim === "daire" && b.kat > 0);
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
