import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { birlestir, imarOku, sayiOku } from "./imarOku";

// Gerçek OCR çıktısı (Kadıköy Belediyesi, 3210/54); kişisel bilgiler çıkarıldı.
const kadikoy = readFileSync(join(__dirname, "__ornekler__", "kadikoy-3210-54.txt"), "utf8");

describe("imar durumu okuma", () => {
  it("Kadıköy yazısından ada, parsel ve yapılaşma koşulları", () => {
    const r = imarOku(kadikoy);
    expect(r.parsel).toMatchObject({ il: "İstanbul", ilce: "Kadıköy", mahalle: "Bostancı", pafta: "163", ada: "3210", parsel: "54", taks: 0.35, kaks: 2.07, yencok: 15, nizam: "Ayrık" });
    expect(r.bulunan.find((b) => b.alan === "kullanim")?.deger).toBe("Konut Alanı");
    expect(r.bulunan.find((b) => b.alan === "plan")?.deger).toContain("11.05.2006");
    expect(r.notlar.some((n) => n.includes("yolda"))).toBe(true);
    expect(r.notlar.some((n) => n.includes("Parsel alanı"))).toBe(true);
  });

  it("e-İmar tablo biçimi ve plan gösterimi", () => {
    const r = imarOku(`İl: İSTANBUL İlçe: Maltepe\nAda: 1278 Parsel: 22\nParsel Alanı: 1.277,17 m2\nTAKS: 0,40 KAKS (Emsal): 2,00 Hmax: 21.50 m\nYapılaşma: A-6`);
    expect(r.parsel).toMatchObject({ ilce: "Maltepe", ada: "1278", parsel: "22", taks: 0.4, kaks: 2, tapuAlani: 1277.17, nizam: "Ayrık", yencok: 6 });
  });

  it("OCR virgülü düşürünce ada ile parseli karıştırmaz", () => {
    const r = imarOku("Kadıköy İlçesi, Bostancı Mahallesi, 163 pafta, 3210 ada 54 parsel sayılı yere ait");
    expect(r.parsel).toMatchObject({ ada: "3210", parsel: "54", pafta: "163" });
  });

  it("bulamadığını boş bırakır", () => {
    const r = imarOku("Bu metinde imar bilgisi yok.");
    expect(r.parsel).toEqual({});
  });

  it("sayı biçimleri", () => {
    expect(sayiOku("2.07")).toBe(2.07);
    expect(sayiOku("2,07")).toBe(2.07);
    expect(sayiOku("1.277,17")).toBe(1277.17);
    expect(sayiOku("996.08")).toBe(996.08);
  });
});

// Kadıköy Belediyesi e-İmar (Netcad) çıktısı: ekran görüntüsü PDF, 144 dpi'de OCR edildi.
const eimar = readFileSync(join(__dirname, "__ornekler__", "kadikoy-eimar-968-91.txt"), "utf8");

describe("e-İmar tablo biçimi (Netcad)", () => {
  it("harf araları kaymış OCR metninden bütün değerler", () => {
    const r = imarOku(eimar);
    expect(r.parsel).toMatchObject({
      il: "İstanbul",
      ilce: "Kadıköy",
      mahalle: "Suadiye",
      pafta: "123",
      ada: "968",
      parsel: "91",
      tapuAlani: 610.08,
      taks: 0.35,
      kaks: 2.07,
      yencok: 15,
      nizam: "Ayrık",
      cekmeOn: 5,
      cekmeYan: 4,
      cekmeArka: 4,
    });
    expect(r.notlar.some((n) => n.includes("Parsel alanı"))).toBe(false);
  });

  it("yençok'taki 5 S okunsa da 15 kat; tek başına S'den sayı üretmez", () => {
    expect(imarOku("B inaY üksekliği Y ençok:1 SK at").parsel.yencok).toBe(15);
    expect(imarOku("B inaY üksekliği Y ençok SK at").parsel.yencok).toBeUndefined();
  });

  it("farklı ölçeklerdeki okumaları oylayarak birleştirir", () => {
    const a = imarOku("İlçe K ADIKÖY A da/Parsel 968191\nB inaY üksekliği Y ençok:1 5K at\nA rkaB ahçe m in.âm");
    const b = imarOku("İlçe K ADIKÖY A dalParsel 968/91\nB inaY üksekliği Y ençok:i SK at\nA rkaB ahçe m in.4m");
    const c = imarOku("İlçe K ADIKÖY A da/Parsel 968/91\nB inaY üksekliği Y ençok:1 5K at");
    const r = birlestir([a, b, c]);
    expect(r.parsel).toMatchObject({ ada: "968", parsel: "91", yencok: 15, cekmeArka: 4 });
    expect(r.bulunan.find((b) => b.alan === "ada")?.guven).toBe("kesin");
    expect(r.bulunan.find((b) => b.alan === "cekmeArka")?.guven).toBe("belirsiz");
    const eksikArka = birlestir([imarOku("Y anB ahçe m in.4m\nA rkaB ahçe m in.âm"), imarOku("Y anB ahçe m in.4m")]);
    expect(eksikArka.okunamayan).toEqual(expect.arrayContaining(["cekmeOn", "cekmeArka"]));
    const celiski = birlestir([imarOku("maxTAKS:0.35"), imarOku("maxTAKS:0.85"), imarOku("maxTAKS:0.35")]);
    expect(celiski.bulunan.find((b) => b.alan === "taks")).toMatchObject({ deger: 0.35, guven: "belirsiz", adaylar: [0.35, 0.85] });
  });
});
