import { describe, expect, it } from "vitest";
import { BINA_TIPLERI, binaOzeti, grupKatlari, katOrtaklari, listedenTarif, listeyiYenile, tariftenListe, yeniBirim, yeniGrup } from "./bina";
import { hesapla, onerilenKattaDaire } from "./hesap";
import { eksik2 } from "./bos";
import { ornek3210 } from "./__ornekler__/ornek3210";
import type { BinaTarifi } from "./types";

const kur = (i: number, kat = 4, brut = 100): BinaTarifi => {
  const t = BINA_TIPLERI[i].kur();
  return { gruplar: t.gruplar.map((g) => ({ ...g, katSayisi: g.tur === "normal" ? kat : g.katSayisi, birimler: g.birimler.map((b) => ({ ...b, brut: b.kullanim === "dukkan" ? 30 : brut })) })) };
};
const katta = (t: BinaTarifi, kat: number) => tariftenListe(t).filter((b) => b.kat === kat);

describe("mevcut bina tarifi", () => {
  it("altında 3 dükkân ve daire olan bina", () => {
    const t = kur(0);
    expect(katta(t, 0).map((b) => b.kullanim)).toEqual(["dukkan", "dukkan", "dukkan", "daire"]);
    expect(tariftenListe(t).map((b) => b.no)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });
  it("girişinde de 2 daire olan bina", () => {
    expect(katta(kur(1), 0).map((b) => b.cephe)).toEqual(["on", "arka"]);
  });
  it("girişi boş bina: bölümler 1. kattan başlar, zemin çizimde kalır", () => {
    const t = kur(2);
    expect(katta(t, 0)).toEqual([]);
    expect(Math.min(...tariftenListe(t).map((b) => b.kat))).toBe(1);
    expect(katOrtaklari(t).get(0)?.ortak).toContain("otopark");
    expect(binaOzeti(t)).toBe("zemin (otopark) + 4 kat");
  });
  it("bodrumlar aşağı, çatı en üste sayılır", () => {
    const t = kur(1);
    const u = { gruplar: [yeniGrup("cati", [yeniBirim("daire")]), ...t.gruplar, yeniGrup("bodrum"), yeniGrup("bodrum")] };
    expect(u.gruplar.map((g) => grupKatlari(u).get(g.id))).toEqual([[5], [1, 2, 3, 4], [0], [-1], [-2]]);
  });
  it("kat sayısı girilmeden eksik gösterir", () => {
    const bina = BINA_TIPLERI[2].kur();
    expect(eksik2({ ...ornek3210, bina, mevcut: tariftenListe(bina) })).toEqual(["Normal kat sayısı"]);
  });

  it("tarif değişince elle düzeltilen, eklenen ve silinen bölümler korunur", () => {
    const t = kur(1);
    let l = listeyiYenile(undefined, t, []);
    l = l.map((b) => (b.no === 5 ? { ...b, net: 91, elle: ["net" as const] } : b)).filter((b) => b.no !== 7);
    l.push({ no: 40, kullanim: "daire", kat: 4, cephe: "on", brut: 55 });
    const y = { gruplar: t.gruplar.map((g) => ({ ...g, katSayisi: g.tur === "normal" ? 5 : 1, birimler: g.birimler.map((b) => ({ ...b, net: 80 })) })) };
    const s = listeyiYenile(t, y, l);
    expect(s).toHaveLength(12);
    expect(s.filter((b) => b.net === 91)).toHaveLength(1);
    expect(s.find((b) => b.no === 40)?.brut).toBe(55);
    expect(new Set(s.map((b) => b.no)).size).toBe(12);
  });
  it("eski kayıttan tarif çıkarır, liste değişmez", () => {
    const { bina, mevcut } = listedenTarif(ornek3210.mevcut);
    expect(bina.gruplar.map((g) => [g.tur, g.katSayisi])).toEqual([["normal", 9], ["zemin", 1]]);
    const yeniden = listeyiYenile(bina, bina, mevcut);
    const sade = (l: typeof mevcut) => l.map((b) => [b.no, b.kullanim, b.kat, b.cephe, b.brut]).sort((a, b) => Number(a[0]) - Number(b[0]));
    expect(sade(yeniden)).toEqual(sade(ornek3210.mevcut));
  });

  it.each(BINA_TIPLERI.slice(0, 5).map((x, i) => [x.ad, i] as const))("%s: hesap tutar, her malike bir bölüm düşer", (_, i) => {
    const bina = kur(i, 5, 90);
    const g = { ...ornek3210, bina, mevcut: tariftenListe(bina), kurgu: { ...ornek3210.kurgu, malikDukkanEmsal: NaN } };
    const s = hesapla({ ...g, kurgu: { ...g.kurgu, kattaDaire: onerilenKattaDaire(g) } });
    expect(s.uyarilar.filter((u) => u.seviye === "hata")).toEqual([]);
    expect(s.eslesmeler).toHaveLength(g.mevcut.length);
    // Zemin, taban alanını aşmaz
    expect(s.yeniBolumler.filter((b) => b.kat === 0).reduce((t, b) => t + b.alan.brut, 0)).toBeLessThanOrEqual(s.tabanAlani + 0.01);
    expect(new Set(s.eslesmeler.map((e) => e.yeni.no)).size).toBe(g.mevcut.length);
    for (const e of s.eslesmeler) expect(e.yeni.tip === "dukkan").toBe(e.eski.kullanim === "dukkan");
  });
});
