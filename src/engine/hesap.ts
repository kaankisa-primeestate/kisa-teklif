import type {
  Alan,
  Cephe,
  Eslesme,
  KatSatiri,
  MevcutBolum,
  TeklifGirdisi,
  TeklifSonucu,
  Uyari,
  YeniBolum,
} from "./types";

const EPS = 0.005;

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
  return { arsaEsas, tabanAlani: arsaEsas * p.taks, emsalHakki: arsaEsas * p.kaks };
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
  const malikHak = E * g.paylasim.malikOrani;
  const muteahhitHak = E - malikHak;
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
  const muteahhitToplam = E - malikToplam;
  if (muteahhitToplam < -EPS) {
    uyarilar.push({ seviye: "hata", metin: "Maliklere verilen alan emsal hakkını aşıyor; hedef net alanı düşürün." });
  }
  const esitDaireler = [...verilen.values()].every((x) => Math.abs(x - toplamVerilen / Math.max(nD, 1)) < EPS);
  // Müteahhit dairesi ve kat kalıbı için tip daire
  const tipEmsal = g.paylasim.hedefNet ? Math.max(hedefEmsal, nD ? toplamVerilen / nD : 0) : nD ? toplamVerilen / nD : 0;

  // Adım 3: yeni bina kurgusu
  const malikKatSayisi = Math.ceil(ustDaireler.length / kd);
  if (ustDaireler.length % kd !== 0) {
    uyarilar.push({ seviye: "uyari", metin: `Üst kattaki ${ustDaireler.length} daire katta ${kd} daireye tam bölünmüyor; bir katta eksik daire kalır.` });
  }
  const katEmsal = kd * tipEmsal;
  const cati = g.kurgu.catiDubleks ? kd * g.kurgu.catiAlani : 0;
  const katLimiti = Math.max(0, g.parsel.yencok - 1 - malikKatSayisi);
  let muteahhitKatSayisi = 0;
  if (muteahhitToplam > EPS && katEmsal > 0) {
    muteahhitKatSayisi = Math.floor((muteahhitToplam - cati + EPS) / katEmsal);
    if (muteahhitKatSayisi > katLimiti) {
      uyarilar.push({ seviye: "uyari", metin: `Kat sınırı (${g.parsel.yencok}) nedeniyle müteahhide ${katLimiti} kat verilebiliyor; kalan emsal zemine düşüyor.` });
      muteahhitKatSayisi = katLimiti;
    }
    muteahhitKatSayisi = Math.max(0, muteahhitKatSayisi);
  }
  const catiKullan = g.kurgu.catiDubleks && muteahhitKatSayisi > 0;
  const artik = Math.max(0, Math.max(0, muteahhitToplam) - muteahhitKatSayisi * katEmsal - (catiKullan ? cati : 0));
  const muteahhitDukkan = g.kurgu.zeminArtaniDukkan ? artik : 0;
  if (!g.kurgu.zeminArtaniDukkan && artik > EPS) {
    uyarilar.push({ seviye: "uyari", metin: `${fmt(artik)} m² emsal kullanılmadan kalıyor.` });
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
  let kalanUst = ustDaireler.length;
  for (let kat = 1; kat <= malikKatSayisi; kat++) {
    for (const c of cepheler) {
      if (kalanUst-- <= 0) break;
      yeni.push({ no: no++, sahip: "malik", tip: "daire", kat, cephe: c, alan: alanOf(tipEmsal, k) });
    }
  }
  for (let i = 1; i <= muteahhitKatSayisi; i++) {
    const kat = malikKatSayisi + i;
    const dubleks = catiKullan && i === muteahhitKatSayisi;
    for (const c of cepheler) {
      yeni.push({
        no: no++,
        sahip: "muteahhit",
        tip: dubleks ? "dubleks" : "daire",
        kat,
        cephe: c,
        alan: alanOf(tipEmsal + (dubleks ? g.kurgu.catiAlani : 0), k),
        catiAlani: dubleks ? alanOf(g.kurgu.catiAlani, k) : undefined,
      });
    }
  }
  if (muteahhitDukkan > EPS) {
    yeni.push({ no: no++, sahip: "muteahhit", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(muteahhitDukkan, k) });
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
  const zeminEmsal = katToplami(0);
  const zeminTanim = [
    dukkanlar.length && `${dukkanlar.length} dükkân`,
    zeminDaireleri.length && `${zeminDaireleri.length} daire`,
    muteahhitDukkan > EPS && "müteahhit dükkânı",
  ].filter(Boolean).join(", ");
  katlar.push({ kat: 0, ad: "Zemin", emsal: zeminEmsal, brut: zeminEmsal * k.brutEmsal, bolumler: zeminTanim });
  const enUst = malikKatSayisi + muteahhitKatSayisi;
  for (let kat = 1; kat <= enUst; kat++) {
    const b = yeni.filter((x) => x.kat === kat);
    const emsal = katToplami(kat);
    const sahip = b[0]?.sahip === "muteahhit" ? (b[0].tip === "dubleks" ? "dubleks alt kat" : "müteahhit dairesi") : "malik dairesi";
    katlar.push({ kat, ad: `${kat}. kat`, emsal, brut: emsal * k.brutEmsal, bolumler: `${b.length} ${sahip}` });
  }
  if (catiKullan) {
    katlar.push({ kat: enUst + 1, ad: "Çatı", emsal: cati, brut: cati * k.brutEmsal, bolumler: `${kd} dubleks üst kat` });
  }
  const kullanilanEmsal = katlar.reduce((s, r) => s + r.emsal, 0);

  // Kontroller
  if (kullanilanEmsal > E + EPS) uyarilar.push({ seviye: "hata", metin: `Kullanılan emsal (${fmt(kullanilanEmsal)}) emsal hakkını (${fmt(E)}) aşıyor.` });
  const zeminBrut = zeminEmsal * k.brutEmsal;
  if (zeminBrut > tabanAlani + EPS) {
    uyarilar.push({
      seviye: "uyari",
      metin: `Zemin brütü ${fmt(zeminBrut)} m², taban alanı ${fmt(tabanAlani)} m²; ${fmt(zeminBrut - tabanAlani)} m² fazla. Zeminde balkon olmadığından gerçek brüt daha düşük olabilir, mimari çizimde kontrol edilmeli.`,
    });
  }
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
    sonMalikOrani: malikToplam / E,
    malikKatSayisi,
    muteahhitKatSayisi,
    muteahhitDukkan,
    kullanilanEmsal,
    yeniBolumler: yeni,
    eslesmeler,
    katlar,
    uyarilar,
  };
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
