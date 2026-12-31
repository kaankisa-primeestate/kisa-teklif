import { describe, expect, it } from "vitest";
import { hesapla } from "../engine/hesap";
import { ornek3210 } from "../engine/__ornekler__/ornek3210";
import { binaUyarilari, bosProje, eksikBina, olculer, teklifdenBina, KATSAYI } from "./bina";
import { fiyatDegistir, fiyatGeri, icmal, kalemleriKur, onayla, ortakFiyat, type PiyasaFiyatlar } from "./hesap";
import { ASAMALAR, KALEMLER } from "./kalemler";
import { aralik, sayfaOku } from "./piyasa";
import type { Proje } from "./tipler";
import { yapiDenetim } from "./yapiDenetim";

const proje = (ek: Partial<Proje["bina"]> = {}): Proje => {
  const p = bosProje("p1");
  return { ...p, bina: { ...p.bina, katSayisi: 5, katAlani: 300, bodrumKat: 1, bodrumAlani: 400, daire: 10, banyo: 20, merdiven: 1, dukkan: 0, parselAlani: 700, yikimAlani: 900, sureAy: 18, en: 15, boy: 20, ...ek } };
};
const doldur = (p: Proje): Proje => ({ ...p, kayit: Object.fromEntries(kalemleriKur(p, {}, {}).liste.map((k) => [k.id, { malzeme: 100, iscilik: 50, ...(k.miktar === undefined ? { miktar: 1 } : {}) }])) });

describe("maliyet metrajı", () => {
  it("boş projede eksikler sayılır, tam binada kalmaz", () => {
    expect(eksikBina(bosProje("x").bina).length).toBeGreaterThan(5);
    expect(eksikBina(proje().bina)).toEqual([]);
  });

  it("bina ölçüleri elle hesapla aynıdır", () => {
    const o = olculer(proje().bina, KATSAYI);
    expect(o.ustAlan).toBe(1500);
    expect(o.toplam).toBe(1900);
    expect(o.cevre).toBe(70);
    expect(o.cephe).toBe(70 * 15);
    expect(o.pencere + o.doluCephe).toBeCloseTo(o.cephe);
    expect(o.temelKalinlik).toBeCloseTo(0.6);
    expect(o.merdivenKol).toBe(5); // 5 kat + 1 bodrum: 5 ara
    const l = kalemleriKur(proje(), {}, {}).liste;
    const m = (id: string) => l.find((k) => k.id === id)!.miktar!;
    expect(m("beton-temel") + m("beton-ust")).toBeCloseTo(1900 * 0.4);
    expect(m("demir")).toBeCloseTo(95);
    // 5 kat arası × 17 basamak (3,00 / 0,18) × 1,20 m
    expect(m("basamak")).toBeCloseTo(5 * 17 * 1.2);
  });

  it("çok farklı binalarda hiçbir miktar eksi ya da bozuk çıkmaz", () => {
    for (const katSayisi of [1, 2, 5, 12, 20])
      for (const katAlani of [60, 300, 2000])
        for (const bodrumKat of [0, 1, 3])
          for (const [daire, dukkan] of [[0, 4], [10, 0], [30, 3]])
            for (const cati of ["kiremit", "teras"] as const) {
              const p = proje({ katSayisi, katAlani, bodrumKat, bodrumAlani: katAlani * 1.3, daire, banyo: daire * 2, dukkan, dukkanAlani: dukkan * 20, en: undefined, boy: undefined, cati, iksa: true });
              for (const k of kalemleriKur(p, {}, {}).liste) expect(k.miktar === undefined ? k.id === "zemin-iyilestirme" : k.miktar > 0, k.id).toBe(true);
            }
  });

  it("kimlikler tekil, aşamalar geçerli ve her aşamada kalem var", () => {
    expect(new Set(KALEMLER.map((k) => k.id)).size).toBe(KALEMLER.length);
    for (const a of ASAMALAR) expect(KALEMLER.some((k) => k.asama === a.no)).toBe(true);
  });

  it("tekliften gelen bina teklifin alanlarını korur", () => {
    const s = hesapla(ornek3210);
    const b = teklifdenBina(ornek3210, s);
    const o = olculer(b, KATSAYI);
    expect(Math.abs(o.ustAlan / s.toplamBrut - 1)).toBeLessThan(0.02);
    expect(o.bodrum).toBeCloseTo(s.gereksinim.bodrumAlani, 0);
    expect(b.daire! + b.dukkan!).toBe(s.yeniBolumler.length);
    // Teklifte banyo sayısı yok; uydurulmaz, sorulur
    expect(eksikBina(b)).toContain("Toplam banyo ve WC sayısı");
  });
});

describe("fiyat ve onay", () => {
  const piyasa: PiyasaFiyatlar = { c35: { anahtar: "c35", alt: 3350, ust: 3850, fiyat: 3600, kaynak: "x", adres: "https://x", tarih: "2026-12-18" } };
  const bul = (p: Proje, id: string, ortak = {}, py = piyasa) => kalemleriKur(p, ortak, py).liste.find((k) => k.id === id)!;

  it("fiyatı bilinmeyen kalem tahminle doldurulmaz", () => {
    const l = kalemleriKur(proje(), {}, {}).liste;
    // Yapı denetim bedeli tahmin değil, yönetmelikteki hesaptır
    const f = l.filter((k) => k.id !== "yapi-denetim");
    expect(f.every((k) => k.durum === "gerekli")).toBe(true);
    expect(icmal(proje(), f).yapim).toBe(0);
  });

  it("sıra: projedeki değer, önceki onay, piyasa", () => {
    const p = proje();
    expect(bul(p, "beton-temel").malzeme).toBe(3600);
    expect(bul(p, "beton-temel").eksik).toEqual(["işçilik"]);
    const ortak = { "beton-temel": { ad: "", birim: "", malzeme: 3300, iscilik: 400, malzemeTarih: "2026-12-01" } };
    expect(bul(p, "beton-temel", ortak).malzeme).toBe(3300);
    expect(bul(p, "beton-temel", ortak).durum).toBe("bekliyor");
    const q = { ...p, kayit: { "beton-temel": { malzeme: 3000 } } };
    expect(bul(q, "beton-temel", ortak).malzeme).toBe(3000);
    expect(bul(q, "beton-temel", ortak).ilk.malzeme).toBe(3300);
  });

  it("fire yalnızca malzemeye uygulanır", () => {
    const k = bul({ ...proje(), kayit: { demir: { miktar: 100, fire: 0.04, malzeme: 30000, iscilik: 10000 } } }, "demir");
    expect(k.malzemeTutar).toBeCloseTo(100 * 1.04 * 30000);
    expect(k.iscilikTutar).toBeCloseTo(100 * 10000);
  });

  it("bina değişince onay düşer, onaylanan fiyat korunur", () => {
    const p = { ...proje(), kayit: { "beton-temel": { iscilik: 400 } } } as Proje;
    p.kayit["beton-temel"] = onayla(p.kayit["beton-temel"], bul(p, "beton-temel"));
    expect(bul(p, "beton-temel").durum).toBe("degisti");
    // Piyasa sonradan değişse de onaylanan fiyat değişmez
    expect(bul(p, "beton-temel", {}, {}).malzeme).toBe(3600);
    const buyuk = { ...p, bina: { ...p.bina, bodrumAlani: 500 } };
    expect(bul(buyuk, "beton-temel").durum).toBe("bekliyor");
    expect(bul(buyuk, "beton-temel").malzeme).toBe(3600);
  });

  it("kalite değişince kaliteye bağlı eski fiyat kullanılmaz", () => {
    const ortak = { "parke@orta": { ad: "", birim: "", malzeme: 900, iscilik: 100 } };
    expect(bul(proje(), "parke", ortak).malzeme).toBe(900);
    expect(bul(proje({ kalite: "ust" }), "parke", ortak).malzeme).toBeUndefined();
  });

  it("ortak listeye yalnızca kullanıcının yazdığı fiyat girer", () => {
    const p = { ...proje(), kayit: { "beton-temel": { iscilik: 400, ik: { tur: "siz" as const, ad: "Siz", tarih: "2026-12-30" } } } };
    expect(ortakFiyat(bul(p, "beton-temel"), undefined, "2026-12-30")).toEqual({ ad: "Radye temel betonu C35", birim: "m³", iscilik: 400, iscilikTarih: "2026-12-30" });
  });

  it("yanlış yazılan fiyat geri alınınca ilk değer döner, ortak listede iz kalmaz", () => {
    const siz = { tur: "siz" as const, ad: "Siz", tarih: "2026-12-30" };
    let p: Proje = { ...proje(), kayit: { "beton-temel": { iscilik: 400, ik: siz } } };
    const yaz = (r: Proje["kayit"][string]) => (p = { ...p, kayit: { "beton-temel": r } });
    yaz(onayla(p.kayit["beton-temel"], bul(p, "beton-temel")));
    yaz(fiyatDegistir(p.kayit["beton-temel"], bul(p, "beton-temel"), "malzeme", 36000, siz));
    yaz(onayla(p.kayit["beton-temel"], bul(p, "beton-temel")));
    const ortak = { "beton-temel": ortakFiyat(bul(p, "beton-temel"), undefined, "2026-12-30")! };
    expect(ortak["beton-temel"].malzeme).toBe(36000);
    const k = bul(p, "beton-temel", ortak);
    expect([k.malzeme, k.ilk.malzeme, k.durum]).toEqual([36000, 3600, "degisti"]);
    const g = fiyatGeri(p.kayit["beton-temel"], k, "malzeme", ortak["beton-temel"]);
    yaz(g.r);
    expect(g.ortak?.malzeme).toBeUndefined();
    expect(g.ortak?.iscilik).toBe(400);
    const s = bul(p, "beton-temel", { "beton-temel": g.ortak! });
    expect([s.malzeme, s.iscilik, s.durum, s.mk?.tur]).toEqual([3600, 400, "bekliyor", "piyasa"]);
    expect(s.degisen).toEqual(["iscilik"]);
  });

  it("icmal toplanır; onaysız kalem ya da oran varken taslaktır", () => {
    const p = doldur(proje());
    const l = kalemleriKur(p, {}, {}).liste;
    const i = icmal(p, l);
    expect(i.asamalar.reduce((t, a) => t + a.toplam, 0)).toBeCloseTo(i.yapim);
    expect(i.asamalar.reduce((t, a) => t + a.oran, 0)).toBeCloseTo(1);
    expect(i.toplam).toBeCloseTo(i.yapim * 1.1 * 1.05 * 1.2);
    expect(i.taslak).toBe(true);
    const o = { ...p, kayit: Object.fromEntries(l.map((k) => [k.id, onayla(p.kayit[k.id], k)])), oranlar: { ...p.oranlar, onay: true } };
    expect(icmal(o, kalemleriKur(o, {}, {}).liste).taslak).toBe(false);
  });
});

describe("merdiven", () => {
  const mik = (p: Proje, id: string) => kalemleriKur(p, {}, {}).liste.find((k) => k.id === id)!.miktar!;
  it("sayı sorulur, basamak, korkuluk ve yangın kapısı sayıyla artar", () => {
    expect(eksikBina(proje({ merdiven: undefined }).bina)).toEqual(["Merdiven sayısı"]);
    for (const id of ["basamak", "merdiven-korkuluk", "yangin-kapisi"]) expect(mik(proje({ merdiven: 3 }), id)).toBeCloseTo(3 * mik(proje(), id), 0);
    expect(mik(proje({ merdivenEn: 1.5 }), "basamak")).toBeCloseTo(5 * 17 * 1.5);
  });
  it("21,50 m'yi geçen konutta tek merdiven uyarı verir", () => {
    const uyar = (ek: Partial<Proje["bina"]>) => binaUyarilari(proje(ek).bina).some((x) => x.includes("en az 2 merdiven"));
    expect(uyar({})).toBe(false); // 6 × 3 = 18 m
    expect(uyar({ katSayisi: 7 })).toBe(true); // bodrumla 24 m
    expect(uyar({ katSayisi: 7, merdiven: 2 })).toBe(false);
    expect(uyar({ katSayisi: 7, daire: 0 })).toBe(false);
  });
});

describe("yapı denetim bedeli", () => {
  const bedel = (ek: Partial<Proje["bina"]>) => { const b = proje(ek).bina; return yapiDenetim(b, olculer(b, KATSAYI))?.fiyat; };
  it("oran süre ve alana, birim maliyet yapı yüksekliğine göre seçilir", () => {
    expect(bedel({})).toBeCloseTo(19392 * 0.0158); // 1.900 m², 18 ay, 18 m
    expect(bedel({ sureAy: 12 })).toBeCloseTo(19392 * 0.015);
    expect(bedel({ sureAy: 25 })).toBeCloseTo(19392 * 0.0165);
    expect(bedel({ katAlani: 120, bodrumAlani: 400 })).toBeCloseTo(19392 * 0.0184); // tam 1.000 m²
    expect(bedel({ katSayisi: 9 })).toBeCloseTo(19392 * 0.0158); // bodrumla 30 m
    expect(bedel({ katSayisi: 10 })).toBeCloseTo(32320 * 0.0158); // bodrumla 33 m
    expect(bedel({ sureAy: 61 })).toBeUndefined();
    expect(bedel({ daire: 0, dukkan: 4, dukkanAlani: 100 })).toBeUndefined();
  });
  it("bina değişince bedel yenilenir ve yeniden onay ister; ortak listeye girmez", () => {
    const k = (p: Proje) => kalemleriKur(p, { "yapi-denetim": { ad: "", birim: "", iscilik: 1 } }, {}).liste.find((x) => x.id === "yapi-denetim")!;
    let p = proje();
    expect([k(p).durum, k(p).ik?.tur]).toEqual(["bekliyor", "resmi"]);
    p = { ...p, kayit: { "yapi-denetim": onayla(undefined, k(p)) } };
    expect(k(p).durum).toBe("onayli");
    expect(ortakFiyat(k(p), undefined, "2026-12-31")).toBeUndefined();
    const uzun = { ...p, bina: { ...p.bina, sureAy: 30 } };
    expect(k(uzun).durum).toBe("bekliyor");
    expect(k(uzun).iscilik).toBeCloseTo(19392 * 0.0165);
    // Kullanıcının yazdığı bedel bina değişse de durur
    const siz = { ...uzun, kayit: { "yapi-denetim": { iscilik: 250 } } };
    expect([k(siz).iscilik, k(siz).ilk.iscilik]).toEqual([250, k(uzun).iscilik]);
    // Yazıp vazgeçince eski bedel sabitlenmez, binayla değişmeyi sürdürür
    const yaz = { ...p, kayit: { "yapi-denetim": fiyatDegistir(p.kayit["yapi-denetim"], k(p), "iscilik", 250, { tur: "siz", ad: "Siz" }) } };
    const geri = { ...yaz, kayit: { "yapi-denetim": fiyatGeri(yaz.kayit["yapi-denetim"], k(yaz), "iscilik", undefined).r } };
    expect([k(geri).iscilik, k(geri).durum]).toEqual([k(p).iscilik, "bekliyor"]);
    expect(k({ ...geri, bina: uzun.bina }).iscilik).toBe(k(uzun).iscilik);
  });
});

describe("piyasa sayfası", () => {
  const sayfa = (b: string, r: string) => `<script>{"dateModified":"2026-12-18T00:00"}</script><table><tr>${b.split("|").map((x) => `<th>${x}</th>`).join("")}</tr>${r.split("\n").map((x) => `<tr>${x.split("|").map((y) => `<td>${y}</td>`).join("")}</tr>`).join("")}</table>`;
  it("aralık okunur", () => {
    expect(aralik("2.900 - 3.350 TL")).toEqual([2900, 3350]);
    expect(aralik("20,00 - 26,50 TL")).toEqual([20, 26.5]);
    expect(aralik("Teklife göre")).toBeUndefined();
  });
  it("KDV hariç sütun ve ortalama alınır", () => {
    const l = sayfaOku("hazir-beton-fiyatlari/", sayfa("Beton Sınıfı|KDV Hariç m³|KDV Dahil m³ (%20)", "C16/20|2.600 - 2.900 TL|3.120 - 3.480 TL\nC35/45|3.350 - 3.850 TL|4.020 - 4.620 TL"));
    expect(l.map((x) => [x.anahtar, x.fiyat, x.tarih])).toEqual([["grobeton", 2750, "2026-12-18"], ["c35", 3600, "2026-12-18"]]);
  });
  it("sayfa düzeni ya da KDV başlığı değişirse fiyat uydurulmaz", () => {
    expect(sayfaOku("hazir-beton-fiyatlari/", sayfa("Sınıf|Fiyat", "C35/45|4.000 TL"))).toEqual([]);
    expect(sayfaOku("hazir-beton-fiyatlari/", sayfa("Sınıf|KDV Hariç m³", "C35/45|3 TL"))).toEqual([]);
  });
});
