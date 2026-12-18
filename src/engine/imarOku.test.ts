import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { imarOku, sayiOku } from "./imarOku";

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
