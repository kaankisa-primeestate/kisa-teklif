import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bosProje, olculer } from "./bina";
import { birlestir, type Durum } from "./depo";
import { fiyatListesi, fiyatListesiOku, maliyetExcel } from "./dosyalar";
import { xlsxOku, xlsxYaz } from "./excel";
import { icmal, kalemleriKur } from "./hesap";
import { sayiOku } from "./sayi";
import type { Proje } from "./tipler";

const p: Proje = { ...bosProje("p1", "Örnek"), bina: { ...bosProje("p1").bina, katSayisi: 5, katAlani: 300, bodrumKat: 1, bodrumAlani: 400, daire: 10, banyo: 20, parselAlani: 700, yikimAlani: 0, sureAy: 18 } };
const { liste } = kalemleriKur(p, {}, {});

describe("Excel", () => {
  it("yazılan dosya aynı okunur, formül gibi başlayan metin metin kalır", () => {
    const b = xlsxYaz([{ ad: "A", genislik: [10], satirlar: [["Başlık & <x>", "ğüşıöç"], ["=1+1", 12.5], [undefined, { f: "B2*2", v: 25 }]] }]);
    expect(xlsxOku(b)[0]).toEqual([["Başlık & <x>", "ğüşıöç"], ["=1+1", 12.5], [undefined, 25]]);
  });

  it("doldurulan fiyat listesi doğru kaleme döner", () => {
    const s = xlsxOku(fiyatListesi(liste))[0];
    const sat = (kod: string) => s.find((r) => r[0] === kod)!;
    Object.assign(sat("demir"), { 6: 31000, 7: "9.500,50" });
    Object.assign(sat("parke@orta"), { 6: "bilmiyorum" });
    s.push(["parke@ust", "", "", "", "", 1, 5, 5]);
    const o = fiyatListesiOku(xlsxYaz([{ ad: "Sayfa1", genislik: [], satirlar: s }]), liste);
    expect(o.fiyatlar).toEqual([{ id: "demir", malzeme: 31000, iscilik: 9500.5 }]);
    expect(o.taninmayan).toBe(1);
    expect(o.bozuk).toEqual(["Parke"]);
  });

  it("başka bir dosya kabul edilmez", () => {
    expect(() => fiyatListesiOku(xlsxYaz([{ ad: "A", genislik: [], satirlar: [["x"]] }]), liste)).toThrow(/fiyat listesi değil/);
  });

  it("maliyet dosyası üretilir", () => {
    const q = { ...p, kayit: Object.fromEntries(liste.map((k, i) => [k.id, { malzeme: 100 + i, iscilik: 50 + i }])) };
    const l = kalemleriKur(q, {}, {}).liste;
    const i = icmal(q, l);
    const b = maliyetExcel(q, l, i, olculer(q.bina, q.katsayi).toplam);
    expect(xlsxOku(b)[1].length).toBe(l.length + 1);
    if (process.env.XLSX_CIKTI) writeFileSync(process.env.XLSX_CIKTI, b);
  });
});

describe("sayı okuma", () => {
  it.each([["3.600,50", 3600.5], ["3600.5", 3600.5], ["1.250.000", 1250000], ["31.933", 31933], ["1250", 1250], ["0", 0], ["12,5", 12.5], ["1 500 TL", 1500]])("%s", (a, b) => expect(sayiOku(a)).toBe(b));
  it("boş tanımsız, bozuk NaN", () => {
    expect(sayiOku("  ")).toBeUndefined();
    for (const x of ["abc", "-5", "1,2,3", "1.2.3"]) expect(sayiOku(x), x).toBeNaN();
  });
});

describe("ortak kayıtla birleştirme", () => {
  const d = (projeler: Durum["projeler"]): Durum => ({ projeler, fiyatlar: {}, silinen: [], baglanti: "bekliyor", gonderiliyor: false });
  const s = (id: string, ad: string, surum = 1) => ({ tur: "maliyet", id, veri: { ...p, id, ad }, surum });
  it("sunucudaki alınır, gönderilmemiş yerel değişiklik ezilmez", () => {
    const y = birlestir(d({ a: { veri: { ...p, ad: "yerel" }, surum: 1, kirli: true }, b: { veri: { ...p, ad: "eski" }, surum: 1, kirli: false } }), [s("a", "uzak", 2), s("b", "yeni", 2), s("c", "c")]);
    expect([y.projeler.a.veri.ad, y.projeler.b.veri.ad, y.projeler.c.veri.ad]).toEqual(["yerel", "yeni", "c"]);
  });
  it("başka cihazda silinen gider; boş veri tabanında yerel projeler silinmez", () => {
    const yerel = d({ a: { veri: p, surum: 3, kirli: false } });
    expect(birlestir(yerel, [s("b", "b")]).projeler.a).toBeUndefined();
    expect(birlestir(yerel, []).projeler.a).toMatchObject({ surum: 0, kirli: true });
  });
});
