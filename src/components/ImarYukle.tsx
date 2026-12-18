"use client";

import { useState } from "react";
import { fmt } from "@/engine/hesap";
import { imarOku, type ImarOkuma } from "@/engine/imarOku";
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
};

/** PDF sayfalarını OCR için görüntüye çevirir (en fazla 4 sayfa). */
async function pdfSayfalari(dosya: File, ilerle: (s: string) => void): Promise<HTMLCanvasElement[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await dosya.arrayBuffer() }).promise;
  const n = Math.min(pdf.numPages, 4);
  const out: HTMLCanvasElement[] = [];
  for (let i = 1; i <= n; i++) {
    ilerle(`Sayfa ${i}/${n} hazırlanıyor`);
    const sayfa = await pdf.getPage(i);
    const v = sayfa.getViewport({ scale: 3 });
    const c = document.createElement("canvas");
    c.width = v.width;
    c.height = v.height;
    await sayfa.render({ canvasContext: c.getContext("2d")!, viewport: v }).promise;
    out.push(c);
  }
  return out;
}

/** Önce PDF'in kendi metnini dener; yoksa (taranmış belge) OCR yapar. */
async function metniOku(dosya: File, ilerle: (s: string) => void): Promise<string> {
  if (dosya.type === "application/pdf" || dosya.name.toLowerCase().endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const pdf = await pdfjs.getDocument({ data: await dosya.arrayBuffer() }).promise;
    let metin = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
      const c = await (await pdf.getPage(i)).getTextContent();
      metin += c.items.map((x) => ("str" in x ? x.str : "")).join(" ") + "\n";
    }
    if (metin.replace(/\s/g, "").length > 80) return metin;
  }
  const { createWorker } = await import("tesseract.js");
  const kaynaklar: (HTMLCanvasElement | File)[] = dosya.type.startsWith("image/") ? [dosya] : await pdfSayfalari(dosya, ilerle);
  let sira = 0;
  const w = await createWorker("tur", 1, {
    logger: (l) => {
      if (l.status === "recognizing text") ilerle(`Sayfa ${sira}/${kaynaklar.length} okunuyor %${Math.round(l.progress * 100)}`);
      else if (l.status.includes("loading")) ilerle("Türkçe OCR modeli yükleniyor");
    },
  });
  let metin = "";
  for (const k of kaynaklar) {
    sira++;
    metin += (await w.recognize(k)).data.text + "\n";
  }
  await w.terminate();
  return metin;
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
      const t = await metniOku(dosya, setDurum);
      setMetin(t);
      setSonuc(imarOku(t));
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
