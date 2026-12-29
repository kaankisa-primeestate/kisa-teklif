import { describe, expect, it } from "vitest";
import { alternatifler, enYuksekMalikOrani, fizibilite, gereksinimHesabi, hesapla, imarHesabi, mevcutUret, oranTablosu, oturumHesabi, yapiHesabi } from "./hesap";
import { ornek3210 } from "./__ornekler__/ornek3210";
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
    // Artık 64,58; zemine 61,64 sığar, kalan 2,94 müteahhit dairelerine eklenir
    yakin(s.muteahhitDukkan, 61.64);
    yakin(s.yerlesmeyen, 0);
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

  it("hiçbir kat TAKS'ı aşmıyor", () => {
    s.katlar.filter((k) => k.kat <= 10).forEach((k) => expect(k.brut).toBeLessThanOrEqual(s.tabanAlani + 0.01));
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

describe("malikler arası dağıtım", () => {
  const mevcut = [
    { no: 1, kullanim: "daire" as const, kat: 1, cephe: "on" as const, brut: 120, arsaPayi: 60 },
    { no: 2, kullanim: "daire" as const, kat: 1, cephe: "arka" as const, brut: 80, arsaPayi: 40 },
  ];
  const temel = { ...ornek3210, mevcut, paylasim: { malikOrani: 0.6 } };

  it("eski m² oranında: 120 m²'lik daire hakkın %60'ını alır", () => {
    const s = hesapla({ ...temel, paylasim: { malikOrani: 0.6, dagitim: "eskiM2" } });
    const [a, b] = s.eslesmeler;
    yakin(a.hak.emsal / (a.hak.emsal + b.hak.emsal), 0.6, 1e-9);
    expect(s.esitDaireler).toBe(false);
    yakin(a.yeni.alan.emsal, a.hak.emsal);
    yakin(s.malikToplam, s.malikHak);
  });

  it("arsa payı eksikse hata verir ve eşit dağıtır", () => {
    const s = hesapla({ ...temel, mevcut: [mevcut[0], { ...mevcut[1], arsaPayi: undefined }], paylasim: { malikOrani: 0.6, dagitim: "arsaPayi" } });
    expect(s.uyarilar.some((u) => u.seviye === "hata" && u.metin.includes("Arsa payı"))).toBe(true);
    expect(s.esitDaireler).toBe(true);
  });

  it("şerefiye: 1,15 ve 0,90 katsayılı iki eşit daire, 1 milyon TL denkleştirme", () => {
    const s = hesapla({
      ...temel,
      parsel: { ...ornek3210.parsel, tapuAlani: 200 },
      paylasim: { malikOrani: 0.3, hedefNet: 100, m2FiyatNet: 80000, serefiye: { acik: true, zemin: 1, katArtisi: 0, on: 1.15, arka: 0.9 } },
    });
    const [on, arka] = s.eslesmeler;
    yakin(on.yeni.alan.net, 100);
    yakin(on.serefiyeFarki!, 1_000_000, 1);
    yakin(arka.serefiyeFarki!, -1_000_000, 1);
  });
});

describe("boş başlangıç", () => {
  it("yeni teklif boş açılır, örnek girdide eksik yoktur", async () => {
    const { bosGirdi, eksikler } = await import("./bos");
    const bos = bosGirdi();
    expect(bos.mevcut).toHaveLength(0);
    expect(Number.isNaN(bos.parsel.tapuAlani)).toBe(true);
    expect(eksikler(bos)).toContain("Tapu alanı");
    expect(eksikler(ornek3210)).toEqual([]);
  });
});

describe("artan alanın yerleşimi", () => {
  const satissiz: TeklifGirdisi = { ...ornek3210, paylasim: { malikOrani: 0.6 } };

  it("3210/54 satışsız: artık önce zemine, sonra müteahhit katlarına; emsal korunur", () => {
    const s = hesapla(satissiz);
    yakin(s.kullanilanEmsal + s.yerlesmeyen, s.emsalHakki);
    s.katlar.filter((k) => k.kat <= 14).forEach((k) => expect(k.brut).toBeLessThanOrEqual(s.tabanAlani + 0.01));
    yakin(s.yerlesmeyen, 0);
  });

  it("katta 3 daire 3210/54'e sığmaz, malik katı değil müteahhit alanı açıkta kalır", () => {
    const s = hesapla({ ...ornek3210, kurgu: { ...ornek3210.kurgu, kattaDaire: 3 } });
    expect(s.yerlesmeyen).toBeGreaterThan(200);
  });

  it("yarım kalan malik katını müteahhit doldurur (karma kat), cephe korunur", () => {
    const mevcut = mevcutUret({ zeminDukkan: 0, dukkanBrut: 0, zeminDaire: 2, ustKat: 5, kattaDaire: 4, daireBrut: 100 }).slice(0, -1);
    const s = hesapla({ ...satissiz, parsel: { ...ornek3210.parsel, tapuAlani: 1277 }, mevcut, kurgu: { ...ornek3210.kurgu, kattaDaire: 4, malikDukkanEmsal: 0 } });
    expect(s.karmaKat).toBe(5);
    const kat5 = s.yeniBolumler.filter((b) => b.kat === 5);
    expect(kat5.map((b) => b.sahip)).toEqual(["malik", "malik", "malik", "muteahhit"]);
    expect(s.eslesmeler).toHaveLength(21);
    expect(s.eslesmeler.every((e) => !e.cepheDegisti)).toBe(true);
    yakin(s.kullanilanEmsal + s.yerlesmeyen, s.emsalHakki);
  });

  it("her kurguda emsal korunur ve hiçbir malik dairesiz kalmaz", () => {
    for (let ust = 3; ust <= 11; ust++)
      for (const kattaDaire of [2, 3, 4])
        for (const muteahhitKattaDaire of [1, 2, 3])
          for (const malikOrani of [0.5, 0.6, 0.7])
            for (const catiDubleks of [true, false]) {
              const mevcut = mevcutUret({ zeminDukkan: 1, dukkanBrut: 40, zeminDaire: 1, ustKat: ust, kattaDaire: 2, daireBrut: 90 });
              const s = hesapla({ ...satissiz, mevcut, paylasim: { malikOrani }, kurgu: { ...ornek3210.kurgu, kattaDaire, muteahhitKattaDaire, catiDubleks, girisEmsal: 12, kuleEmsal: 12 } });
              yakin(s.kullanilanEmsal + s.yerlesmeyen, s.emsalHakki);
              expect(s.eslesmeler).toHaveLength(mevcut.length);
              yakin(s.yeniBolumler.reduce((t, b) => t + b.alan.emsal, 0) + s.ortakEmsal, s.kullanilanEmsal);
            }
  });

  it("ticaret yoksa zemindeki artık müteahhit dairesi olur", () => {
    const s = hesapla({ ...ornek3210, kurgu: { ...ornek3210.kurgu, zeminTicaret: false } });
    expect(s.yeniBolumler.filter((b) => b.sahip === "muteahhit" && b.kat === 0).map((b) => b.tip)).toEqual(["daire"]);
  });

  it("alternatifler: değere göre sıralı, hatasız, malik hakkı değişmez", () => {
    const l = alternatifler(ornek3210);
    expect(l.length).toBeGreaterThan(1);
    expect(l.filter((a) => a.secili)).toHaveLength(1);
    // Aynı kat 1 ya da 2 daireye bölününce, dubleks yokken toplam değer değişmez
    const v = (mk: number) => l.find((a) => a.kattaDaire === 2 && a.muteahhitKattaDaire === mk && !a.catiDubleks)!.deger;
    yakin(v(1), v(2), 1);
    l.slice(1).forEach((a, i) => expect(a.deger).toBeLessThanOrEqual(l[i].deger));
  });
});

describe("ortak alan ve imar sınırları", () => {
  it("giriş holü ve kule paylaşımdan önce düşülür", () => {
    const s = hesapla({ ...ornek3210, kurgu: { ...ornek3210.kurgu, girisEmsal: 12.6, kuleEmsal: 12 } });
    yakin(s.malikHak, (s.emsalHakki - 24.6) * 0.6);
    yakin(s.kullanilanEmsal, s.emsalHakki);
  });

  it("Kadıköy çekme artışı: 15 katta yan 5,50 m, arka 7,00 m", () => {
    const p = { ...ornek3210.parsel, en: 25, boy: 40, cekmeOn: 5, cekmeYan: 4, cekmeArka: 4 };
    const o = oturumHesabi(p, 15)!;
    yakin(o.yan, 5.5);
    yakin(o.arka, 7);
    yakin(o.alan, 14 * 28);
    yakin(oturumHesabi(p, 5)!.alan, 17 * 31);
  });

  it("dar parselde çekmeler TAKS'tan önce sınırlar", () => {
    const s = hesapla({ ...ornek3210, parsel: { ...ornek3210.parsel, en: 18, boy: 55.34, cekmeOn: 5, cekmeYan: 4, cekmeArka: 4 } });
    expect(s.oturum!.alan).toBeLessThan(s.tabanAlani + 100);
    yakin(s.katKapasitesi * 1.3, Math.min(s.tabanAlani, s.oturum!.alan));
  });

  it("KAKS yoksa hak TAKS × kat", () => {
    yakin(imarHesabi({ ...ornek3210.parsel, tapuAlani: 1000, taks: 0.25, kaks: 0, yencok: 4 }).emsalHakki, 1000);
  });

  it("otopark 672/39: 80 m² altı 3 daireye, dükkân 50 m²'ye 1 araç", () => {
    const b = (tip: "daire" | "dukkan", brut: number) => ({ no: 1, sahip: "malik" as const, tip, kat: 1, cephe: "on" as const, alan: { emsal: brut / 1.3, brut, net: brut * 0.8 } });
    const r = gereksinimHesabi(ornek3210.parsel, [...Array.from({ length: 12 }, () => b("daire", 75)), b("dukkan", 130)]);
    expect(r.otopark).toBe(6);
    yakin(r.siginak, 12 * 3 + 5);
  });
});

describe("1. aşama: yapı hesabı", () => {
  const g: TeklifGirdisi = { ...ornek3210, kurgu: { ...ornek3210.kurgu, girisEmsal: 12, kuleEmsal: 12 } };
  it("3210/54: paylaşılabilir emsal ve net, belgedeki örnekle aynı", () => {
    const y = yapiHesabi(g);
    yakin(y.toplam.emsal, 2061.89);
    yakin(y.paylasilan.emsal, 2037.89);
    yakin(y.paylasilan.net, 2119.4);
    expect(y.enAzKat).toBe(8); // 2050 × 1,3 / 348,63 = 7,64
    expect(y.enCokKat).toBe(15);
  });
  it("mevcut bina ve paylaşım boşken çalışır", async () => {
    const { bosGirdi } = await import("./bos");
    yakin(yapiHesabi({ ...bosGirdi(), parsel: ornek3210.parsel }).toplam.emsal, 2061.89);
  });
  it("emsal kat sınırına sığmıyorsa hata verir", () => {
    expect(yapiHesabi({ ...g, parsel: { ...g.parsel, yencok: 5 } }).uyarilar.some((u) => u.seviye === "hata")).toBe(true);
  });
});

describe("dönüşüm: küçülme, tip ve sınama", () => {
  const ortak = { ...ornek3210.kurgu, girisEmsal: 12, kuleEmsal: 12 };
  const net = [110, 110, 80, 80, 60, 60];
  const mevcut = net.map((n, i) => ({ no: i + 1, kullanim: "daire" as const, kat: Math.floor(i / 2) + 1, cephe: (i % 2 ? "arka" : "on") as "on" | "arka", brut: n / 0.8, net: n }));

  it("3210/54 %60: hak 60,36 net, küçülme %24,5", () => {
    const s = hesapla({ ...ornek3210, kurgu: ortak, paylasim: { malikOrani: 0.6 } });
    yakin(s.hakDaire.net, 60.36);
    yakin(s.eslesmeler.find((e) => e.eski.kullanim === "daire")!.degisim, -0.2455, 1e-3);
  });

  it("eski net oranında herkes aynı yüzdede küçülür", () => {
    const s = hesapla({ ...ornek3210, kurgu: ortak, mevcut, parsel: { ...ornek3210.parsel, tapuAlani: 300 }, paylasim: { malikOrani: 0.6, dagitim: "eskiM2" } });
    const d = s.eslesmeler.map((e) => e.degisim);
    d.forEach((x) => yakin(x, d[0], 1e-9));
    yakin(s.eslesmeler.reduce((t, e) => t + e.hak.net, 0), (300 * 2.07 - 24) * 0.6 * 1.04);
  });

  it("tipleme en çok 3 tip çıkarır, toplam alan ve para korunur", () => {
    const m = Array.from({ length: 12 }, (_, i) => ({ no: i + 1, kullanim: "daire" as const, kat: Math.floor(i / 2) + 1, cephe: (i % 2 ? "arka" : "on") as "on" | "arka", brut: 0, net: 70 + i * 4 }));
    const s = hesapla({ ...ornek3210, kurgu: ortak, mevcut: m, paylasim: { malikOrani: 0.5, dagitim: "eskiM2", tipleme: true, m2FiyatNet: 200000 } });
    expect(new Set(s.eslesmeler.map((e) => e.yeni.alan.net.toFixed(3))).size).toBe(3);
    yakin(s.eslesmeler.reduce((t, e) => t + e.tipBedel, 0), 0, 1);
    yakin(s.eslesmeler.reduce((t, e) => t + e.yeni.alan.emsal, 0), s.malikHak);
  });

  it("eski alanını koruma: her malik en az eski netini alır, farkı öder", () => {
    const s = hesapla({ ...ornek3210, kurgu: ortak, paylasim: { malikOrani: 0.6, dagitim: "eskiM2", hedefEskiOran: 1, m2FiyatNet: 220000 } });
    const e = s.eslesmeler.find((x) => x.eski.kullanim === "daire")!;
    yakin(e.yeni.alan.net, 80);
    yakin(e.bedel, 4320793, 1);
  });

  it("dükkân alanı boşsa eski net korunur; bodrumdaki daire kaybolmaz", () => {
    const m = [{ no: 1, kullanim: "dukkan" as const, kat: 0, cephe: "on" as const, brut: 0, net: 52 }, { ...mevcut[0], no: 2, kat: -1 }, ...mevcut.slice(1).map((b) => ({ ...b, no: b.no + 1 }))];
    const s = hesapla({ ...ornek3210, mevcut: m, kurgu: { ...ortak, malikDukkanEmsal: NaN }, paylasim: { malikOrani: 0.6, dagitim: "eskiM2" } });
    yakin(s.eslesmeler[0].yeni.alan.net, 52);
    expect(s.eslesmeler).toHaveLength(m.length);
  });

  it("m² satışı aynı fiyattan müteahhit cirosunu değiştirmez", () => {
    const g = { ...ornek3210, kurgu: ortak, maliyet: { brutM2: 32000, digerOran: 0.15, hedefKar: 0.2 } };
    const a = fizibilite(g, hesapla(g))!;
    const h = { ...g, paylasim: { malikOrani: 0.6, m2FiyatNet: 220000 } };
    yakin(a.ciro, fizibilite(h, hesapla(h))!.ciro, 1);
    yakin(a.ciro, 2037.89 * 0.4 * 1.04 * 220000, 2000);
    const o = enYuksekMalikOrani(h)!;
    expect(oranTablosu(h, [o])[0].karOrani).toBeGreaterThanOrEqual(0.2);
    expect(oranTablosu(h, [o + 0.005])[0].karOrani).toBeLessThan(0.2);
  });
});

describe("gerçek tekliflerle karşılaştırma", () => {
  const bina = (n: number, katta: number) => Array.from({ length: n }, (_, i) => ({ no: i + 1, kullanim: "daire" as const, kat: Math.floor(i / katta), cephe: (i % katta < Math.ceil(katta / 2) ? "on" : "arka") as "on" | "arka", brut: 120 }));
  it("711/16: 36 malik + 9 müteahhit dairesi, 87,11 emsal / 118 brüt / 95 net", () => {
    const s = hesapla({
      ...ornek3210,
      parsel: { ...ornek3210.parsel, tapuAlani: 1992 },
      mevcut: bina(36, 3),
      katsayilar: { brutEmsal: 118 / 87.11, netBrut: 95 / 118 },
      kurgu: { ...ornek3210.kurgu, kattaDaire: 3, catiAlani: 60, girisEmsal: 12.7, kuleEmsal: 13, malikDukkanEmsal: NaN },
      paylasim: { malikOrani: 3135.96 / (4123.44 - 25.7) },
    });
    yakin(s.malikDaire.emsal, 87.11);
    yakin(s.malikDaire.net, 95);
    const mut = s.yeniBolumler.filter((b) => b.sahip === "muteahhit");
    expect(mut).toHaveLength(9);
    expect(mut.filter((b) => b.tip === "dubleks")).toHaveLength(3);
    expect(s.malikKatSayisi + s.muteahhitKatSayisi).toBe(14);
    yakin(s.muteahhitToplam, 963.99, 2.5); // teklifte 1,8 m² yuvarlama açığı var
  });
  it("2980/43: 20 malik + 8 müteahhit dairesi, 91,70 emsal / 128 brüt / 96 net", () => {
    const s = hesapla({
      ...ornek3210,
      parsel: { ...ornek3210.parsel, tapuAlani: 1277.17 },
      mevcut: bina(20, 2),
      katsayilar: { brutEmsal: 128 / 91.7, netBrut: 96 / 128 },
      kurgu: { ...ornek3210.kurgu, girisEmsal: 5, kuleEmsal: 10, malikDukkanEmsal: NaN },
      paylasim: { malikOrani: 1834 / (2643.74 - 15) },
    });
    yakin(s.malikDaire.emsal, 91.7);
    yakin(s.malikDaire.net, 96);
    expect(s.yeniBolumler.filter((b) => b.sahip === "muteahhit")).toHaveLength(8);
    expect(1 + s.malikKatSayisi + s.muteahhitKatSayisi).toBe(14);
  });
});
