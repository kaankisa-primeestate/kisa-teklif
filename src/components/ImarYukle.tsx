"use client";

import { useState } from "react";
import { fmt } from "@/engine/hesap";
import { birlestir, imarOku, type ImarOkuma } from "@/engine/imarOku";
import type { Parsel } from "@/engine/types";

const AD: Record<string, string> = {
  il: "İl",
  ilce: "İlçe",
  mahalle: "Mahalle",
  pafta: "Pafta",
  ada: "Ada",
  parsel: "Parsel",
  taks: "TAKS",
  kaks: "KAKS",
  yencok: "Yençok",
  nizam: "Nizam",
  tapuAlani: "Tapu alanı",
  plan: "Plan",
  kullanim: "Kullanım",
  hmax: "Hmax",
  cekmeOn: "Ön bahçe",
  cekmeYan: "Yan bahçe",
  cekmeArka: "Arka bahçe",
};

/** PDF sayfalarını verilen ölçekte beyaz zemine çizer (en fazla 4 sayfa). */
async function pdfSayfalari(veri: ArrayBuffer, olcek: number): Promise<HTMLCanvasElement[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: veri.slice(0) }).promise;
  const out: HTMLCanvasElement[] = [];
  for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
    const sayfa = await pdf.getPage(i);
    const v = sayfa.getViewport({ scale: olcek });
    const c = document.createElement("canvas");
    c.width = v.width;
    c.height = v.height;
    const ctx = c.getContext("2d")!;
    // Saydam katmanlı sayfalar beyaz zemine basılır; yoksa OCR siyah zemin görür
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await sayfa.render({ canvasContext: ctx, viewport: v, background: "rgb(255,255,255)" }).promise;
    out.push(c);
  }
  return out;
}

async function gorselSayfa(dosya: File, olcek: number): Promise<HTMLCanvasElement[]> {
  const bmp = await createImageBitmap(dosya);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * olcek);
  c.height = Math.round(bmp.height * olcek);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return [c];
}

/**
 * OCR her ölçekte farklı bir değeri bozabiliyor (ör. "968/91" → "968191",
 * "15 Kat" → "1 SK at"). Belge birkaç ölçekte okunur, her alan için en çok
 * tekrarlanan değer seçilir. PDF ölçeği 2 ≈ 144 dpi.
 */
const PDF_OLCEKLERI = [2, 1.5, 3];
const GORSEL_OLCEKLERI = [1, 0.75, 1.5];

export interface Okuma {
  olcek: number;
  metin: string;
}

/** Önce PDF'in kendi metnini dener; yoksa birkaç ölçekte OCR yapar. */
async function oku(dosya: File, ilerle: (s: string) => void): Promise<Okuma[]> {
  const pdfMi = dosya.type === "application/pdf" || dosya.name.toLowerCase().endsWith(".pdf");
  const veri = await dosya.arrayBuffer();
  if (pdfMi) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const pdf = await pdfjs.getDocument({ data: veri.slice(0) }).promise;
    let metin = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
      const c = await (await pdf.getPage(i)).getTextContent();
      metin += c.items.map((x) => ("str" in x ? x.str : "")).join(" ") + "\n";
    }
    if (metin.replace(/\s/g, "").length > 80 && imarOku(metin).bulunan.length >= 3) return [{ olcek: 0, metin }];
  }
  const { createWorker } = await import("tesseract.js");
  const olcekler = pdfMi ? PDF_OLCEKLERI : GORSEL_OLCEKLERI;
  let durum = "";
  const w = await createWorker("tur", 1, {
    logger: (l) => {
      if (l.status === "recognizing text") ilerle(`${durum} %${Math.round(l.progress * 100)}`);
      else if (l.status.includes("loading")) ilerle("Türkçe OCR modeli yükleniyor");
    },
  });
  const out: Okuma[] = [];
  try {
    for (const [i, olcek] of olcekler.entries()) {
      const sayfalar = pdfMi ? await pdfSayfalari(veri, olcek) : await gorselSayfa(dosya, olcek);
      let metin = "";
      for (const [j, c] of sayfalar.entries()) {
        durum = `Okuma ${i + 1}/${olcekler.length} · sayfa ${j + 1}/${sayfalar.length}`;
        metin += (await w.recognize(c)).data.text + "\n";
      }
      out.push({ olcek, metin });
    }
  } finally {
    await w.terminate();
  }
  return out;
}

export default function ImarYukle({ parsel, uygula }: { parsel: Parsel; uygula: (p: Partial<Parsel>) => void }) {
  const [durum, setDurum] = useState<string>("");
  const [sonuc, setSonuc] = useState<ImarOkuma | null>(null);
  const [metin, setMetin] = useState("");
  const [hata, setHata] = useState("");

  const sec = async (dosya: File | undefined) => {
    if (!dosya) return;
    setSonuc(null);
    setHata("");
    setDurum("Belge açılıyor");
    try {
      const okumalar = await oku(dosya, setDurum);
      setMetin(okumalar.map((o) => (okumalar.length > 1 ? `── Okuma, ölçek ${o.olcek} ──\n` : "") + o.metin).join("\n"));
      setSonuc(birlestir(okumalar.map((o) => imarOku(o.metin))));
      setDurum("");
    } catch (e) {
      setDurum("");
      setHata(`Belge okunamadı: ${e instanceof Error ? e.message : String(e)}. Değerleri elle girebilirsiniz.`);
    }
  };

  const yeni = sonuc ? (Object.entries(sonuc.parsel) as [keyof Parsel, unknown][]) : [];
  const farkli = yeni.filter(([k, v]) => parsel[k] !== v);

  return (
    <div className="imar">
      <label className="dosyasec">
        <span>İmar durumu belgesi yükle (PDF veya fotoğraf)</span>
        <input type="file" accept="application/pdf,image/*" onChange={(e) => sec(e.target.files?.[0])} disabled={!!durum} />
      </label>
      <p className="soluk">Belge bu bilgisayarda okunur, hiçbir sunucuya gönderilmez.</p>
      {durum && <p className="durum">{durum}…</p>}
      {hata && <p className="hatamsg">{hata}</p>}
      {sonuc && (
        <div className="okunan">
          {sonuc.bulunan.length === 0 ? (
            <p>Belgede tanınan bir değer bulunamadı.</p>
          ) : (
            <table className="liste">
              <thead>
                <tr>
                  <th>Alan</th>
                  <th>Okunan</th>
                  <th>Formda</th>
                </tr>
              </thead>
              <tbody>
                {sonuc.bulunan.map((b, i) => {
                  const simdi = parsel[b.alan as keyof Parsel];
                  return (
                    <tr key={i} title={b.kaynak}>
                      <td>{AD[b.alan] ?? b.alan}</td>
                      <td>
                        <b>{typeof b.deger === "number" ? fmt(b.deger, b.alan === "yencok" ? 0 : 2) : b.deger}</b>
                      </td>
                      <td className="soluk">{simdi === undefined ? "—" : String(simdi)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {sonuc.notlar.length > 0 && (
            <ul className="notlar">
              {sonuc.notlar.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <div className="dugmeler">
            <button onClick={() => uygula(sonuc.parsel)} disabled={farkli.length === 0}>
              {farkli.length ? `${farkli.length} değeri forma aktar` : "Form zaten güncel"}
            </button>
          </div>
          <details>
            <summary>Okunan metin</summary>
            <pre>{metin}</pre>
          </details>
        </div>
      )}
    </div>
  );
}
