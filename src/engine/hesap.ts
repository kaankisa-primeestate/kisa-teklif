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

  // Adım 4: baz paylaşım
  const malikHak = E * g.paylasim.malikOrani;
  const muteahhitHak = E - malikHak;
  const dukkanToplam = dukkanlar.length * g.kurgu.malikDukkanEmsal;
  const hakDaireEmsal = nD ? (malikHak - dukkanToplam) / nD : 0;
  const hedefEmsal = g.paylasim.hedefNet ? g.paylasim.hedefNet / (k.brutEmsal * k.netBrut) : 0;
  const daireEmsal = Math.max(hakDaireEmsal, hedefEmsal);
  if (g.paylasim.hedefNet && hedefEmsal < hakDaireEmsal - EPS) {
    uyarilar.push({
      seviye: "uyari",
      metin: "Hedef net alan baz hakkın altında kalıyor; malikler baz hakkı kadar alan alır, m² satışı olmaz.",
    });
  }

  const malikToplam = dukkanToplam + nD * daireEmsal;
  const alinanDaireEmsal = daireEmsal - hakDaireEmsal;
  const muteahhitToplam = E - malikToplam;
  if (muteahhitToplam < -EPS) {
    uyarilar.push({ seviye: "hata", metin: "Maliklere verilen alan emsal hakkını aşıyor; hedef net alanı düşürün." });
  }

  // Adım 3: yeni bina kurgusu
  const malikKatSayisi = Math.ceil(ustDaireler.length / kd);
  if (ustDaireler.length % kd !== 0) {
    uyarilar.push({ seviye: "uyari", metin: `Üst kattaki ${ustDaireler.length} daire katta ${kd} daireye tam bölünmüyor; bir katta eksik daire kalır.` });
  }
  const katEmsal = kd * daireEmsal;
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
  let artik = Math.max(0, muteahhitToplam) - muteahhitKatSayisi * katEmsal - (catiKullan ? cati : 0);
  if (artik < 0) artik = 0;
  const muteahhitDukkan = g.kurgu.zeminArtaniDukkan ? artik : 0;
  if (!g.kurgu.zeminArtaniDukkan && artik > EPS) {
    uyarilar.push({ seviye: "uyari", metin: `${fmt(artik)} m² emsal kullanılmadan kalıyor.` });
  }

  // Yeni bağımsız bölümler (numara: zemin dükkân, zemin daire, katlar yukarı doğru, müteahhit dükkânı en son)
  const yeni: YeniBolum[] = [];
  let no = 1;
  for (let i = 0; i < dukkanlar.length; i++) {
    yeni.push({ no: no++, sahip: "malik", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(g.kurgu.malikDukkanEmsal, k) });
  }
  zeminDaireleri.forEach((b) => {
    yeni.push({ no: no++, sahip: "malik", tip: "daire", kat: 0, cephe: b.cephe, alan: alanOf(daireEmsal, k) });
  });
  const cepheler = katCepheleri(kd);
  let kalanUst = ustDaireler.length;
  for (let kat = 1; kat <= malikKatSayisi; kat++) {
    for (const c of cepheler) {
      if (kalanUst-- <= 0) break;
      yeni.push({ no: no++, sahip: "malik", tip: "daire", kat, cephe: c, alan: alanOf(daireEmsal, k) });
    }
  }
  for (let i = 1; i <= muteahhitKatSayisi; i++) {
    const kat = malikKatSayisi + i;
    const dubleks = catiKullan && i === muteahhitKatSayisi;
    for (const c of cepheler) {
      const emsal = daireEmsal + (dubleks ? g.kurgu.catiAlani : 0);
      yeni.push({
        no: no++,
        sahip: "muteahhit",
        tip: dubleks ? "dubleks" : "daire",
        kat,
        cephe: c,
        alan: alanOf(emsal, k),
        catiAlani: dubleks ? alanOf(g.kurgu.catiAlani, k) : undefined,
      });
    }
  }
  if (muteahhitDukkan > EPS) {
    yeni.push({ no: no++, sahip: "muteahhit", tip: "dukkan", kat: 0, cephe: "on", alan: alanOf(muteahhitDukkan, k) });
  }

  // Adım 5: eşleştirme
  const hakDaire = alanOf(hakDaireEmsal, k);
  const alinanDaire = alanOf(alinanDaireEmsal, k);
  const fiyat = g.paylasim.m2FiyatNet ?? 0;
  const eslesmeler = eslestir(g.mevcut, yeni, (eski, y): Eslesme => {
    const daire = eski.kullanim === "daire";
    const hak = daire ? hakDaire : alanOf(g.kurgu.malikDukkanEmsal, k);
    const alinan = daire ? alinanDaire : alanOf(0, k);
    const eskiNet = eski.net ?? eski.brut * k.netBrut;
    return {
      eski,
      yeni: y,
      hak,
      alinan,
      bedel: alinan.net * fiyat,
      cepheDegisti: eski.cephe !== y.cephe,
      kuculdu: y.alan.net < eskiNet - EPS,
    };
  });
  const kucukler = eslesmeler.filter((e) => e.kuculdu && e.eski.kullanim === "daire").length;
  if (kucukler) uyarilar.push({ seviye: "uyari", metin: `${kucukler} malikin yeni dairesi eski dairesinden küçük (net).` });
  const cepheDegisen = eslesmeler.filter((e) => e.cepheDegisti).length;
  if (cepheDegisen) uyarilar.push({ seviye: "uyari", metin: `${cepheDegisen} malik farklı cepheye geçiyor; şerefiye farkı konuşulmalı.` });

  // Kat tablosu
  const katlar: KatSatiri[] = [];
  const zeminEmsal = yeni.filter((b) => b.kat === 0).reduce((s, b) => s + b.alan.emsal, 0);
  const zeminTanim = [
    dukkanlar.length && `${dukkanlar.length} dükkân`,
    zeminDaireleri.length && `${zeminDaireleri.length} daire`,
    muteahhitDukkan > EPS && "müteahhit dükkânı",
  ].filter(Boolean).join(", ");
  katlar.push({ kat: 0, ad: "Zemin", emsal: zeminEmsal, brut: zeminEmsal * k.brutEmsal, bolumler: zeminTanim });
  const enUst = malikKatSayisi + muteahhitKatSayisi;
  for (let kat = 1; kat <= enUst; kat++) {
    const b = yeni.filter((x) => x.kat === kat);
    const emsal = b.length * daireEmsal;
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

  return {
    arsaEsas,
    tabanAlani,
    emsalHakki: E,
    toplamBrut: E * k.brutEmsal,
    malikHak,
    muteahhitHak,
    hakDaire,
    malikDaire: alanOf(daireEmsal, k),
    alinanDaire,
    toplamAlinan: alanOf(alinanDaireEmsal * nD, k),
    toplamBedel: alinanDaire.net * nD * fiyat,
    malikToplam,
    muteahhitToplam: E - malikToplam,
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
  const out: T[] = [];
  const esle = (eskiler: MevcutBolum[], yeniler: YeniBolum[]) => {
    const e = [...eskiler].sort(sira);
    const y = [...yeniler].sort(sira);
    e.forEach((b, i) => y[i] && out.push(yap(b, y[i])));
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

  return out.sort((a, b) => {
    const ea = (a as Eslesme).eski;
    const eb = (b as Eslesme).eski;
    return ea && eb ? ea.no - eb.no : 0;
  });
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
