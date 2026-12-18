import type { Parsel } from "./types";

/** İmar durumu belgesinden okunan bir değer ve bulunduğu metin parçası. */
export interface Bulunan {
  alan: keyof Parsel | "plan" | "kullanim" | "hmax";
  deger: string | number;
  kaynak: string;
  /** kesin: bütün okumalar aynı; belirsiz: okumalar çelişti ya da yalnız bir okumada bulundu */
  guven?: "kesin" | "belirsiz";
  /** Belirsizse okumalarda çıkan bütün değerler */
  adaylar?: (string | number)[];
}

export interface ImarOkuma {
  parsel: Partial<Parsel>;
  bulunan: Bulunan[];
  notlar: string[];
  /** Belgede olması beklenen ama okunamayan alanlar */
  okunamayan: (keyof Parsel)[];
}

/** İmar belgesinde olması beklenen alanlar. Bahçe mesafeleri, biri bile okunduysa beklenir. */
const BEKLENEN: (keyof Parsel)[] = ["il", "ilce", "mahalle", "pafta", "ada", "parsel", "tapuAlani", "taks", "kaks", "yencok", "nizam"];
const CEKMELER: (keyof Parsel)[] = ["cekmeOn", "cekmeYan", "cekmeArka"];
export function okunamayanlar(parsel: Partial<Parsel>): (keyof Parsel)[] {
  const beklenen = CEKMELER.some((k) => parsel[k] !== undefined) ? [...BEKLENEN, ...CEKMELER] : BEKLENEN;
  return beklenen.filter((k) => parsel[k] === undefined);
}

const PARSEL_ALANLARI: string[] = ["il", "ilce", "mahalle", "pafta", "ada", "parsel", "taks", "kaks", "yencok", "nizam", "tapuAlani", "cekmeOn", "cekmeYan", "cekmeArka"];
const HARF = "A-Za-zÇĞİÖŞÜçğıöşü";

/** "2.07", "2,07", "1.234,56" ve "996.08" biçimlerini sayıya çevirir. */
export function sayiOku(s: string): number {
  const t = s.trim();
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) return Number(t.replace(/\./g, "").replace(",", "."));
  return Number(t.replace(",", "."));
}

/** OCR'ın sık karıştırdığı karakterleri düzeltir; metni tek satıra indirger. */
function temizle(metin: string): string {
  return metin
    .replace(/\r/g, "")
    .replace(/[“”"]/g, '"')
    .replace(/\s*\n\s*/g, " ")
    .replace(/\s{2,}/g, " ");
}

function cevre(metin: string, i: number, uzunluk: number): string {
  return metin.slice(Math.max(0, i - 30), i + uzunluk + 30).trim();
}

/**
 * İmar durumu yazısının OCR metninden parsel ve imar değerlerini çeker.
 * Bulamadığı alanı boş bırakır; hiçbir değeri tahmin etmez.
 */
export function imarOku(hamMetin: string): ImarOkuma {
  const m = temizle(hamMetin);
  const parsel: Partial<Parsel> = {};
  const bulunan: Bulunan[] = [];
  const notlar: string[] = [];

  const bul = <K extends Bulunan["alan"]>(alan: K, re: RegExp, donustur: (r: RegExpExecArray) => string | number | undefined) => {
    const r = re.exec(m);
    if (!r) return undefined;
    const deger = donustur(r);
    if (deger === undefined || deger === "" || (typeof deger === "number" && !Number.isFinite(deger))) return undefined;
    bulunan.push({ alan, deger, kaynak: cevre(m, r.index, r[0].length) });
    if (PARSEL_ALANLARI.includes(alan)) {
      (parsel as Record<string, unknown>)[alan] = deger;
    }
    return deger;
  };

  // Ada / parsel / pafta: "3210 ada, 54 parsel" ya da "Ada: 3210 Parsel: 54"
  // Önce etiketli biçim ("Ada: 1278"), sonra metin içi biçim ("3210 ada")
  // 1) "3210 ada, 54 parsel" (virgül OCR'da düşebilir)  2) "Ada: 1278"  3) "3210 ada"
  const birlikte = /(\d{1,6})\s*ada[\s,;]+(\d{1,6})\s*parsel/i.exec(m);
  if (birlikte) {
    parsel.ada = birlikte[1];
    parsel.parsel = birlikte[2];
    const k = cevre(m, birlikte.index, birlikte[0].length);
    bulunan.push({ alan: "ada", deger: birlikte[1], kaynak: k }, { alan: "parsel", deger: birlikte[2], kaynak: k });
  } else {
    if (bul("ada", /\bada\s*(?:no\s*)?[:.]\s*(\d{1,6})/i, (r) => r[1]) === undefined) bul("ada", /(\d{1,6})\s*ada\b/i, (r) => r[1]);
    if (bul("parsel", /\bparsel\s*(?:no\s*)?[:.]\s*(\d{1,6})/i, (r) => r[1]) === undefined) bul("parsel", /(\d{1,6})\s*parsel\b/i, (r) => r[1]);
  }
  if (bul("pafta", /\bpafta\s*(?:no)?\s*[:.]\s*([\dA-Z\-/]{1,10})/i, (r) => r[1]) === undefined) bul("pafta", /(\d{1,5}[A-Z]?)\s*pafta\b/i, (r) => r[1]);

  // İlçe ve mahalle: önce "X İlçesi, Y Mahallesi", sonra "X- Y Mahallesi"
  const ilceYollari = [
    new RegExp(`İlçe\\s*[:.]\\s*([${HARF}]+)`),
    new RegExp(`([${HARF}]+)\\s+İlçesi`, "i"),
    new RegExp(`([${HARF}]+)\\s*-\\s*[${HARF}]+\\s+Mahallesi`),
  ];
  for (const re of ilceYollari) if (bul("ilce", re, (r) => baslik(r[1])) !== undefined) break;
  // Mahalle: ada/parsel ifadesine en yakın "… Mahallesi" (alıcının adres satırındaki "Mah." kısaltması atlanır)
  const adaYeri = m.search(/\d+\s*ada\b|\bada\s*[:.]?\s*\d/i);
  const mahalleler = [...m.matchAll(new RegExp(`([${HARF}]+)\\s+Mahallesi`, "g"))];
  if (mahalleler.length) {
    const sec = adaYeri < 0 ? mahalleler[0] : mahalleler.reduce((a, b) => (Math.abs(b.index! - adaYeri) < Math.abs(a.index! - adaYeri) ? b : a));
    parsel.mahalle = baslik(sec[1]);
    bulunan.push({ alan: "mahalle", deger: parsel.mahalle, kaynak: cevre(m, sec.index!, sec[0].length) });
  }
  bul("il", /(İSTANBUL|ANKARA|İZMİR|KOCAELİ|BURSA|ANTALYA|TEKİRDAĞ|SAKARYA)\b/, (r) => baslik(r[1]));

  // Yapılaşma koşulları
  bul("taks", /(?:max\.?\s*)?T\.?A\.?K\.?S\.?\s*[:=]?\s*(\d+[.,]\d+)/i, (r) => sayiOku(r[1]));
  bul("kaks", /(?:max\.?\s*)?(?:K\.?A\.?K\.?S\.?|emsal)\s*(?:\(emsal\))?\s*[:=]?\s*(\d+[.,]\d+)/i, (r) => sayiOku(r[1]));
  const yencok = bul("yencok", /yen\s*çok\s*[:=]?\s*(\d{1,2})\s*(?:kat)?/i, (r) => Number(r[1]));
  const hmax = bul("hmax", /h\s*max\s*[:=]?\s*(serbest|\d+[.,]?\d*\s*m?)/i, (r) => r[1].trim());
  if (yencok === undefined && hmax !== undefined) {
    notlar.push(`Kat sınırı yençok değil Hmax olarak verilmiş (${hmax}); kat adedi kat yüksekliğine göre elle girilmeli.`);
  }

  // Nizam: "Ayrık Nizam" ya da plan gösterimi "A-5", "B-4", "BL-6"
  const nizam = bul("nizam", /\b(ayrık|bitişik|blok|ikiz)\s+nizam/i, (r) => baslik(r[1]));
  if (nizam === undefined) {
    const kod = /\b(BL|A|B)\s*-\s*(\d{1,2})\b/.exec(m);
    if (kod) {
      const ad = { A: "Ayrık", B: "Bitişik", BL: "Blok" }[kod[1] as "A" | "B" | "BL"];
      parsel.nizam = ad;
      bulunan.push({ alan: "nizam", deger: `${ad} (${kod[0].replace(/\s/g, "")})`, kaynak: cevre(m, kod.index, kod[0].length) });
      if (parsel.yencok === undefined) {
        parsel.yencok = Number(kod[2]);
        bulunan.push({ alan: "yencok", deger: Number(kod[2]), kaynak: cevre(m, kod.index, kod[0].length) });
      }
    }
  }

  // Parsel alanı belgede yazıyorsa
  bul("tapuAlani", /(?:parsel|tapu|zemin)\s*alan[ıi]\s*[:=]?\s*(\d{1,3}(?:\.\d{3})*,\d+|\d+[.,]\d+)\s*m/i, (r) => sayiOku(r[1]));

  bul("plan", /(\d{2}[./]\d{2}[./]\d{4})\s*(?:t\.?\s*)?onaylı\s+([^,;]*?(?:İmar Planı|Planı))/i, (r) => `${r[2].trim()} (${r[1]})`);
  bul("kullanim", new RegExp(`\\b([${HARF}]+(?:\\s+[${HARF}]+)?)\\s+Alanında`), (r) => `${baslik(r[1])} Alanı`);

  tabloBicimi(hamMetin, m, parsel, bulunan);

  if (/yolda\s+kal|yola\s+terk|terke\s+tabi|kısmen\s+.*yol/i.test(m)) {
    notlar.push("Belgede parselin bir kısmının yolda kaldığı ya da terke tabi olduğu yazıyor. Terk alanı belediyeden öğrenilip forma girilmeli.");
  }
  if (/riskli\s+yapı/i.test(m)) notlar.push("Belgede riskli yapı ifadesi geçiyor.");
  if (parsel.tapuAlani === undefined) notlar.push("Parsel alanı belgede bulunamadı; tapudan girilmeli.");

  return { parsel, bulunan, notlar, okunamayan: okunamayanlar(parsel) };
}

const ISTANBUL_ILCELERI = [
  "Adalar", "Arnavutköy", "Ataşehir", "Avcılar", "Bağcılar", "Bahçelievler", "Bakırköy", "Başakşehir", "Bayrampaşa", "Beşiktaş",
  "Beykoz", "Beylikdüzü", "Beyoğlu", "Büyükçekmece", "Çatalca", "Çekmeköy", "Esenler", "Esenyurt", "Eyüpsultan", "Fatih",
  "Gaziosmanpaşa", "Güngören", "Kadıköy", "Kağıthane", "Kartal", "Küçükçekmece", "Maltepe", "Pendik", "Sancaktepe", "Sarıyer",
  "Silivri", "Sultanbeyli", "Sultangazi", "Şile", "Şişli", "Tuzla", "Ümraniye", "Üsküdar", "Zeytinburnu",
];

/** Büyük harfli bir değeri, arkasından gelen etiketin ("Pafta", "YanBahçe") başında keser. */
const BUYUK = "[A-ZÇĞİÖŞÜ]";
const DEGER = `(${BUYUK}{3,}?)(?=${BUYUK}[a-zçğıöşü]|[^A-Za-zÇĞİÖŞÜçğıöşü]|$)`;

/**
 * Tablo biçimli e-İmar çıktıları (Netcad). Bu belgeler ekran görüntüsü
 * olduğundan OCR harf aralarına boşluk koyar ("Y ençok:1 5K at",
 * "m axT AKS:0.35") ve etiketle değer aynı satırda yan yana durur. Boşluklar
 * atılmış metinde etiket–değer çiftleri aranır; yalnızca önceki adımlarda
 * bulunamayan alanlar doldurulur.
 */
function tabloBicimi(ham: string, m: string, parsel: Partial<Parsel>, bulunan: Bulunan[]) {
  const k = ham.replace(/\s+/g, "");
  const yaz = (alan: Bulunan["alan"], deger: string | number | undefined, kaynak: string) => {
    if (deger === undefined || deger === "" || (typeof deger === "number" && !Number.isFinite(deger))) return;
    if (PARSEL_ALANLARI.includes(alan)) {
      if ((parsel as Record<string, unknown>)[alan] !== undefined) return;
      (parsel as Record<string, unknown>)[alan] = deger;
    } else if (bulunan.some((b) => b.alan === alan)) return;
    bulunan.push({ alan, deger, kaynak });
  };
  const ara = (re: RegExp) => re.exec(k);

  // Ada/Parsel: "AdalParsel968/91", "Ada/Parsel968/91" (eğik çizgi l, I ya da | okunabilir)
  let r = ara(/Ada[\/lI|]*Parsel[:.]?(\d{1,6})[\/lI|](\d{1,6})/i);
  if (r) {
    yaz("ada", r[1], r[0]);
    yaz("parsel", r[2], r[0]);
  }
  r = ara(/Pafta[:.]?(\d{1,5}[A-Z]?)(?!\d)/);
  if (r) yaz("pafta", r[1], r[0]);

  // İlçe: belediye başlığından ya da "İlçe KADIKÖY" satırından
  r = /([A-ZÇĞİÖŞÜ]{3,})\s+BELEDİYE/.exec(m) ?? ara(new RegExp(`İl[çc]e[:.]?${DEGER}`));
  if (r) yaz("ilce", baslik(r[1]), r[0]);
  const ilce = parsel.ilce?.toLocaleLowerCase("tr");
  if (ilce && ISTANBUL_ILCELERI.some((x) => x.toLocaleLowerCase("tr") === ilce)) yaz("il", "İstanbul", `${parsel.ilce} bir İstanbul ilçesi`);

  r = ara(new RegExp(`(?:Tapu|İdari|Idari)?Mahalle(?:si)?[:.]?${DEGER}`));
  if (r) yaz("mahalle", baslik(r[1]), r[0]);

  // Yençok: OCR 5'i S, 0'ı O, 1'i I/l okuyabilir
  // OCR 5'i S okuyabilir ("1 SK at"); yalnızca ilk karakter rakamsa düzeltilir,
  // tek başına "SK at" gibi bir okumadan sayı üretilmez
  r = ara(/Y[öo]?ençok[:=]?(\d[\dSO]?)Kat/i);
  if (r) yaz("yencok", Number(r[1].replace(/S/g, "5").replace(/O/g, "0")), r[0]);
  r = ara(/max\.?TAKS[:=]?(\d+[.,]\d+)/i);
  if (r) yaz("taks", sayiOku(r[1]), r[0]);
  r = ara(/max\.?KAKS[:=]?(\d+[.,]\d+)/i);
  if (r) yaz("kaks", sayiOku(r[1]), r[0]);

  // "İnşaatNizamıAYRIK"; OCR N harfini düşürebilir ("İnşaat izamı AYRIK")
  r = ara(new RegExp(`N?izam[ıi][:.]?${DEGER}`));
  if (r && /^(AYRIK|BİTİŞİK|BLOK|İKİZ)$/.test(r[1])) yaz("nizam", baslik(r[1]), r[0]);

  // Parsel alanı: "610,08 m² (Belirtilen fonksiyon alanı…"
  r = /(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+[.,]\d{1,2})\s*m\S{0,2}\s*\(?\s*Belirtilen/i.exec(m) ?? ara(/ParselAlan[ıi][^0-9]{0,6}(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+[.,]\d{1,2})m/i);
  if (r) yaz("tapuAlani", sayiOku(r[1]), r[0]);

  // Bahçe mesafeleri: "ÖnBahçemin.5m", "YanBahçemin4m"
  for (const [alan, re] of [
    ["cekmeOn", /[ÖO]nBahçe(?:min\.?)?(\d+(?:[.,]\d+)?)m/i],
    ["cekmeYan", /YanBahçe(?:min\.?)?(\d+(?:[.,]\d+)?)m/i],
    ["cekmeArka", /ArkaBahçe(?:min\.?)?(\d+(?:[.,]\d+)?)m/i],
  ] as const) {
    r = ara(re);
    if (r) yaz(alan, sayiOku(r[1]), r[0]);
  }

  // Plan: "(11.5.2006): ( 1/1000 ölçekli)…"
  r = /\((\d{1,2}\.\d{1,2}\.\d{4})\)\s*:\s*\(\s*(1\/\d{3,5})/.exec(m);
  if (r) yaz("plan", `${r[2]} ölçekli uygulama imar planı (${r[1]})`, r[0]);
}

function baslik(s: string): string {
  const k = s.toLocaleLowerCase("tr");
  return k.charAt(0).toLocaleUpperCase("tr") + k.slice(1);
}

/**
 * Aynı belgenin farklı ölçeklerdeki OCR okumalarını birleştirir. OCR her
 * ölçekte farklı bir alanı bozabildiği için her alanda en çok tekrarlanan
 * değer seçilir; eşitlikte ilk okumanın değeri kalır. Okumaların çeliştiği
 * alanlar not olarak bildirilir.
 */
export function birlestir(okumalar: ImarOkuma[]): ImarOkuma {
  if (okumalar.length === 1) {
    // Tek okuma = PDF'in kendi metin katmanı; OCR belirsizliği yok
    const o = okumalar[0];
    return { ...o, bulunan: o.bulunan.map((b) => ({ ...b, guven: "kesin" as const })) };
  }
  const parsel: Partial<Parsel> = {};
  const bulunan: Bulunan[] = [];
  const notlar = new Set<string>();
  const alanlar = new Set<Bulunan["alan"]>();
  okumalar.forEach((o) => o.bulunan.forEach((b) => alanlar.add(b.alan)));
  for (const alan of alanlar) {
    const sayim = new Map<string, { n: number; b: Bulunan }>();
    for (const o of okumalar) {
      const b = o.bulunan.find((x) => x.alan === alan);
      if (!b) continue;
      const anahtar = String(b.deger);
      const v = sayim.get(anahtar);
      if (v) v.n++;
      else sayim.set(anahtar, { n: 1, b });
    }
    const adaylar = [...sayim.values()];
    const en = adaylar.reduce((a, b) => (b.n > a.n ? b : a));
    const kesin = adaylar.length === 1 && en.n >= 2;
    bulunan.push({ ...en.b, guven: kesin ? "kesin" : "belirsiz", adaylar: kesin ? undefined : adaylar.map((a) => a.b.deger) });
    if (PARSEL_ALANLARI.includes(alan)) (parsel as Record<string, unknown>)[alan] = en.b.deger;
  }
  // Notlar: herhangi bir okumada çıkan uyarılar; ama bir alan sonunda bulunduysa "bulunamadı" notu düşer
  for (const o of okumalar) for (const n of o.notlar) if (!(n.startsWith("Parsel alanı belgede bulunamadı") && parsel.tapuAlani !== undefined)) notlar.add(n);
  return { parsel, bulunan, notlar: [...notlar], okunamayan: okunamayanlar(parsel) };
}
