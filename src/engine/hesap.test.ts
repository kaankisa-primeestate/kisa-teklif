import { describe, expect, it } from "vitest";
import { hesapla, imarHesabi } from "./hesap";
import { ornek3210 } from "./ornek";
import type { TeklifGirdisi } from "./types";

const yakin = (x: number, beklenen: number, hassasiyet = 0.01) => expect(Math.abs(x - beklenen)).toBeLessThan(hassasiyet);

describe("Bostancı 3210/54 — m² satışlı paylaşım", () => {
  const s = hesapla(ornek3210);

  it("imar hesabı", () => {
    yakin(s.tabanAlani, 348.63);
    yakin(s.emsalHakki, 2061.89);
    yakin(s.toplamBrut, 2680.45);
  });

  it("baz paylaşım ve satın alma", () => {
    yakin(s.malikHak, 1237.13);
    yakin(s.hakDaire.emsal, 58.8);
    yakin(s.malikDaire.net, 90);
    yakin(s.malikDaire.brut, 112.5);
    yakin(s.alinanDaire.net, 28.85);
    yakin(s.toplamAlinan.emsal, 527.1);
    yakin(s.toplamBedel, 120600345, 1);
    yakin(s.alinanDaire.net * 220000, 6347387, 1);
  });

  it("müteahhit tarafı: 1 dubleks katı ve zemin dükkânı", () => {
    yakin(s.muteahhitToplam, 297.65);
    expect(s.malikKatSayisi).toBe(9);
    expect(s.muteahhitKatSayisi).toBe(1);
    yakin(s.muteahhitDukkan, 64.58);
    yakin(s.sonMalikOrani * 100, 85.56);
    yakin(s.kullanilanEmsal, s.emsalHakki);
  });

  it("25 bağımsız bölüm, 22 eşleştirme, cephe korunuyor", () => {
    expect(s.yeniBolumler).toHaveLength(25);
    expect(s.yeniBolumler.filter((b) => b.tip === "dubleks")).toHaveLength(2);
    expect(s.eslesmeler).toHaveLength(22);
    expect(s.eslesmeler.every((e) => !e.cepheDegisti)).toBe(true);
    const e = s.eslesmeler.find((x) => x.eski.kat === 5 && x.eski.cephe === "arka")!;
    expect(e.yeni.kat).toBe(5);
    expect(e.yeni.cephe).toBe("arka");
  });

  it("zemin TAKS'ı az farkla aşıyor, uyarı veriyor", () => {
    expect(s.uyarilar.some((u) => u.metin.startsWith("Zemin brütü"))).toBe(true);
    expect(s.uyarilar.some((u) => u.seviye === "hata")).toBe(false);
  });
});

describe("m² satışı olmadan %60/40", () => {
  const g: TeklifGirdisi = { ...ornek3210, paylasim: { malikOrani: 0.6 } };
  const s = hesapla(g);
  it("malikler baz hakkı alır, kat sınırı devreye girer", () => {
    yakin(s.malikDaire.emsal, 58.8);
    yakin(s.toplamBedel, 0);
    expect(s.muteahhitKatSayisi).toBe(5);
    expect(s.uyarilar.some((u) => u.metin.startsWith("Kat sınırı"))).toBe(true);
  });
});

describe("katta 4 daireden 2 daireye geçiş", () => {
  const mevcut = [];
  let no = 1;
  for (let kat = 1; kat <= 5; kat++)
    for (const c of ["on", "on", "arka", "arka"] as const) mevcut.push({ no: no++, kullanim: "daire" as const, kat, cephe: c, brut: 70 });
  const s = hesapla({ ...ornek3210, mevcut, paylasim: { malikOrani: 0.6 }, kurgu: { ...ornek3210.kurgu, zeminArtaniDukkan: true } });
  it("eski 1. katın iki ön dairesi yeni 1. ve 2. katın ön dairelerine gider", () => {
    const onlar = s.eslesmeler.filter((e) => e.eski.kat === 1 && e.eski.cephe === "on").map((e) => e.yeni.kat);
    expect(onlar).toEqual([1, 2]);
    expect(s.eslesmeler.every((e) => !e.cepheDegisti)).toBe(true);
  });
});

describe("Bostancı 672/39 — hisseli parsel", () => {
  it("A blok hissesiyle arsa, TAKS ve emsal", () => {
    const r = imarHesabi({ ...ornek3210.parsel, tapuAlani: 2195.68, hisse: 195.863 / 864.2, taks: 0.35, kaks: 2.07 });
    yakin(r.arsaEsas, 497.63);
    yakin(r.tabanAlani, 174.17);
    yakin(r.emsalHakki, 1030.09);
  });
});
