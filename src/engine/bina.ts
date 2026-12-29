import type { BinaTarifi, BirimSatiri, KatGrubu, MevcutBolum, OrtakYer } from "./types";

// Mevcut binanın kat kat tarifi. Gruplar yukarıdan aşağıya sıralıdır:
// çatı, normal katlar (farklı düzende birden çok grup olabilir), zemin, bodrumlar.

export const ORTAK_ADLARI: Record<OrtakYer, string> = {
  giris: "Giriş holü",
  otopark: "Otopark",
  kapici: "Kapıcı dairesi",
  siginak: "Sığınak",
  depo: "Depo / kömürlük",
  piyes: "Alttaki dairenin çatı katı",
};

/** O katta anlamlı olan ortak kullanımlar */
export const ORTAK_SECENEK: Record<KatGrubu["tur"], OrtakYer[]> = {
  cati: ["piyes", "depo"],
  normal: [],
  zemin: ["giris", "otopark", "kapici", "depo"],
  bodrum: ["otopark", "siginak", "depo", "kapici"],
};

const gecerli = (x: number | undefined): x is number => x !== undefined && Number.isInteger(x) && x > 0;
const kimlik = () => Math.random().toString(36).slice(2, 9);

export const yeniBirim = (kullanim: BirimSatiri["kullanim"], adet = 1, cephe: BirimSatiri["cephe"] = kullanim === "dukkan" ? "on" : adet > 1 ? "karma" : "arka"): BirimSatiri => ({ id: kimlik(), kullanim, adet, cephe });

export const yeniGrup = (tur: KatGrubu["tur"], birimler: BirimSatiri[] = [], ortak: OrtakYer[] = [], katSayisi = 1): KatGrubu => ({ id: kimlik(), tur, katSayisi, birimler, ortak });

/** Sık görülen eski bina tipleri. Normal kat sayısı boş gelir, kullanıcı girer. */
export const BINA_TIPLERI: { ad: string; tarif: string; kur: () => BinaTarifi }[] = [
  { ad: "Altı dükkân, arkası daire", tarif: "Girişte dükkânlar ve bir daire, üstte 2’şer daire", kur: () => ({ gruplar: [yeniGrup("normal", [yeniBirim("daire", 2)], [], NaN), yeniGrup("zemin", [yeniBirim("dukkan", 3), yeniBirim("daire", 1)], ["giris"])] }) },
  { ad: "Girişte de daire", tarif: "Girişte 2, üst katlarda 2’şer daire", kur: () => ({ gruplar: [yeniGrup("normal", [yeniBirim("daire", 2)], [], NaN), yeniGrup("zemin", [yeniBirim("daire", 2)], ["giris"])] }) },
  { ad: "Girişi boş", tarif: "Giriş otopark, üst katlarda 2’şer daire", kur: () => ({ gruplar: [yeniGrup("normal", [yeniBirim("daire", 2)], [], NaN), yeniGrup("zemin", [], ["giris", "otopark"])] }) },
  { ad: "Girişi tümüyle dükkân", tarif: "Girişte dükkânlar, üst katlarda 2’şer daire", kur: () => ({ gruplar: [yeniGrup("normal", [yeniBirim("daire", 2)], [], NaN), yeniGrup("zemin", [yeniBirim("dukkan", 2)], ["giris"])] }) },
  { ad: "Bodrumunda daire olan", tarif: "Bodrumda 1, girişte ve üstte 2’şer daire", kur: () => ({ gruplar: [yeniGrup("normal", [yeniBirim("daire", 2)], [], NaN), yeniGrup("zemin", [yeniBirim("daire", 2)], ["giris"]), yeniGrup("bodrum", [yeniBirim("daire", 1)], ["depo"])] }) },
  { ad: "Boş başla", tarif: "Katları kendiniz kurun", kur: () => ({ gruplar: [yeniGrup("normal", [], [], NaN), yeniGrup("zemin")] }) },
];

/** Her grubun kat numaraları (alttan üste). Zemin 0, bodrumlar −1, −2… */
export function grupKatlari(t: BinaTarifi): Map<string, number[]> {
  const m = new Map<string, number[]>();
  const z = t.gruplar.findIndex((x) => x.tur === "zemin");
  let kat = 0;
  for (let i = z; i >= 0; i--) {
    const x = t.gruplar[i];
    m.set(x.id, Array.from({ length: gecerli(x.katSayisi) ? x.katSayisi : 0 }, () => kat++));
  }
  kat = -1;
  for (const x of t.gruplar.slice(z + 1)) {
    m.set(x.id, Array.from({ length: gecerli(x.katSayisi) ? x.katSayisi : 0 }, () => kat--).reverse());
  }
  return m;
}

function cepheler(b: BirimSatiri): MevcutBolum["cephe"][] {
  return Array.from({ length: b.adet }, (_, i) => (b.cephe === "karma" ? (i < Math.ceil(b.adet / 2) ? "on" : "arka") : b.cephe));
}

/** Tariften bağımsız bölüm listesi; numaralar en alt kattan başlar. */
export function tariftenListe(t: BinaTarifi): MevcutBolum[] {
  const katlar = grupKatlari(t);
  const l: MevcutBolum[] = [];
  for (const g of [...t.gruplar].reverse()) {
    (katlar.get(g.id) ?? []).forEach((kat, sira) => {
      // Bodrumlar aşağı doğru sayılır; anahtar kat eklenince de aynı katı göstermeli
      const katAnahtari = g.tur === "bodrum" ? (katlar.get(g.id)!.length - 1 - sira) : sira;
      for (const b of g.birimler)
        cepheler(b).forEach((cephe, i) =>
          l.push({ no: 0, kullanim: b.kullanim, kat, cephe, brut: b.brut ?? 0, net: b.net, oda: b.oda, arsaPayi: b.arsaPayi, kaynak: `${g.id}:${katAnahtari}:${b.id}:${i}` }),
        );
    });
  }
  return l.sort((a, b) => a.kat - b.kat).map((b, i) => ({ ...b, no: i + 1 }));
}

/**
 * Tarif değişince listeyi yeniler. Tek tek düzeltilen değerler (`elle`), elle eklenen
 * ve elle silinen bölümler korunur.
 */
export function listeyiYenile(eski: BinaTarifi | undefined, yeni: BinaTarifi, mevcut: MevcutBolum[]): MevcutBolum[] {
  const varolan = new Map(mevcut.filter((b) => b.kaynak).map((b) => [b.kaynak, b]));
  const silinen = new Set((eski ? tariftenListe(eski) : []).map((b) => b.kaynak).filter((k) => !varolan.has(k)));
  const ekler = mevcut.filter((b) => !b.kaynak);
  const l = tariftenListe(yeni)
    .filter((b) => !silinen.has(b.kaynak))
    .map((b) => {
      const v = varolan.get(b.kaynak);
      if (!v) return b;
      const korunan = Object.fromEntries((v.elle ?? []).map((k) => [k, v[k]]));
      return { ...b, ruhsatsiz: v.ruhsatsiz, elle: v.elle, ...korunan } as MevcutBolum;
    });
  const dolu = new Set([...ekler, ...l.filter((b) => b.elle?.includes("no"))].map((b) => b.no));
  let no = 1;
  for (const b of l) {
    if (b.elle?.includes("no")) continue;
    while (dolu.has(no)) no++;
    b.no = no++;
  }
  return [...l, ...ekler];
}

/** Önceki sürümde girilmiş listeden tarif çıkarır; hiçbir bölümün bilgisi değişmez. */
export function listedenTarif(mevcut: MevcutBolum[]): { bina: BinaTarifi; mevcut: MevcutBolum[] } {
  const tam = mevcut.filter((b) => Number.isInteger(b.kat));
  const enAlt = Math.min(0, ...tam.map((b) => b.kat));
  const enUst = Math.max(0, ...tam.map((b) => b.kat));
  const imza = (b: MevcutBolum) => JSON.stringify([b.kullanim, b.cephe, b.oda || "", b.brut || 0, b.net || 0, b.arsaPayi || 0]);
  const gruplar: KatGrubu[] = [];
  const anahtar = new Map<MevcutBolum, string>();
  let onceki: { imza: string; g: KatGrubu } | undefined;
  for (let kat = enAlt; kat <= enUst; kat++) {
    const tip = new Map<string, MevcutBolum[]>();
    for (const b of tam.filter((x) => x.kat === kat).sort((a, b) => a.no - b.no)) tip.set(imza(b), [...(tip.get(imza(b)) ?? []), b]);
    const katImza = JSON.stringify([...tip].map(([k, v]) => [k, v.length]));
    const tur = kat < 0 ? "bodrum" : kat === 0 ? "zemin" : "normal";
    let g: KatGrubu;
    if (tur === "normal" && onceki?.imza === katImza) {
      g = onceki.g;
      g.katSayisi++;
    } else {
      g = { id: `k${kat}`, tur, katSayisi: 1, ortak: [], birimler: [...tip.values()].map((v, i) => ({ id: `b${i}`, kullanim: v[0].kullanim, adet: v.length, cephe: v[0].cephe, oda: v[0].oda, brut: v[0].brut || undefined, net: v[0].net || undefined, arsaPayi: v[0].arsaPayi || undefined })) };
      gruplar.unshift(g);
    }
    [...tip.values()].forEach((v, s) => v.forEach((b, i) => anahtar.set(b, `${g.id}:${g.katSayisi - 1}:b${s}:${i}`)));
    onceki = tur === "normal" ? { imza: katImza, g } : undefined;
  }
  return { bina: { gruplar }, mevcut: mevcut.map((b) => (anahtar.has(b) ? { ...b, kaynak: anahtar.get(b), elle: ["no"] } : b)) };
}

/** Kat numarasına göre ortak kullanımlar; bölümü olmayan katlar da listede yer alır. */
export function katOrtaklari(t: BinaTarifi | undefined): Map<number, { ortak: OrtakYer[]; cati: boolean }> {
  const m = new Map<number, { ortak: OrtakYer[]; cati: boolean }>();
  if (!t) return m;
  const katlar = grupKatlari(t);
  for (const g of t.gruplar) for (const k of katlar.get(g.id) ?? []) m.set(k, { ortak: g.ortak, cati: g.tur === "cati" });
  return m;
}

/** “1 bodrum + zemin (otopark) + 4 kat + çatı” */
export function binaOzeti(t: BinaTarifi): string {
  const say = (tur: KatGrubu["tur"]) => t.gruplar.filter((g) => g.tur === tur).reduce((x, g) => x + (gecerli(g.katSayisi) ? g.katSayisi : 0), 0);
  const z = t.gruplar.find((g) => g.tur === "zemin");
  const dukkan = z?.birimler.some((b) => b.kullanim === "dukkan");
  const daire = z?.birimler.some((b) => b.kullanim === "daire");
  const zemin = dukkan && daire ? "dükkân ve daire" : dukkan ? "dükkân" : daire ? "daire" : z?.ortak.includes("otopark") ? "otopark" : "boş";
  return [say("bodrum") && `${say("bodrum")} bodrum`, `zemin (${zemin})`, say("normal") && `${say("normal")} kat`, say("cati") && "çatı katı"].filter(Boolean).join(" + ");
}
