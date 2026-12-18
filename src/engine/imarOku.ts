import type { Parsel } from "./types";

/** İmar durumu belgesinden okunan bir değer ve bulunduğu metin parçası. */
export interface Bulunan {
  alan: keyof Parsel | "plan" | "kullanim" | "hmax";
  deger: string | number;
  kaynak: string;
}

export interface ImarOkuma {
  parsel: Partial<Parsel>;
  bulunan: Bulunan[];
  notlar: string[];
}

const PARSEL_ALANLARI: string[] = ["il", "ilce", "mahalle", "pafta", "ada", "parsel", "taks", "kaks", "yencok", "nizam", "tapuAlani"];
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

  if (/yolda\s+kal|yola\s+terk|terke\s+tabi|kısmen\s+.*yol/i.test(m)) {
    notlar.push("Belgede parselin bir kısmının yolda kaldığı ya da terke tabi olduğu yazıyor. Terk alanı belediyeden öğrenilip forma girilmeli.");
  }
  if (/riskli\s+yapı/i.test(m)) notlar.push("Belgede riskli yapı ifadesi geçiyor.");
  if (parsel.tapuAlani === undefined) notlar.push("Parsel alanı belgede bulunamadı; tapudan girilmeli.");

  return { parsel, bulunan, notlar };
}

function baslik(s: string): string {
  const k = s.toLocaleLowerCase("tr");
  return k.charAt(0).toLocaleUpperCase("tr") + k.slice(1);
}
