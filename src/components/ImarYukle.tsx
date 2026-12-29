"use client";

import { Check, LoaderCircle, TriangleAlert, Upload, X } from "lucide-react";
import { useState } from "react";
import { fmt } from "@/engine/hesap";
import { birlestir, imarOku, type ImarOkuma } from "@/engine/imarOku";
import type { Parsel } from "@/engine/types";
import { Acilir, Dugme, Iskelet, Kart, Not, Rozet, Tablo, Uyarilar, cx } from "./ui";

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

const goster = (alan: string, v: unknown) => (typeof v === "number" ? fmt(v, alan === "yencok" ? 0 : 2) : String(v));

export default function ImarYukle({ parsel, uygula }: { parsel: Parsel; uygula: (o: ImarOkuma) => void }) {
  const [durum, setDurum] = useState<string>("");
  const [sonuc, setSonuc] = useState<ImarOkuma | null>(null);
  const [metin, setMetin] = useState("");
  const [hata, setHata] = useState("");
  const [dosyaAdi, setDosyaAdi] = useState("");
  const [surukle, setSurukle] = useState(false);

  const sec = async (dosya: File | undefined) => {
    if (!dosya) return;
    setDosyaAdi(dosya.name);
    setSonuc(null);
    setAktarildi(false);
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

  const [aktarildi, setAktarildi] = useState(false);
  const belirsiz = sonuc ? sonuc.bulunan.filter((b) => b.guven === "belirsiz" && b.alan in sonuc.parsel).length : 0;

  const formda = (v: unknown) => (v === undefined || (typeof v === "number" && !Number.isFinite(v)) || v === "" ? "—" : String(v));

  return (
    <Kart baslik="İmar durumu belgesi" aciklama="Belge bu cihazda okunur, hiçbir sunucuya gönderilmez.">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setSurukle(true);
        }}
        onDragLeave={() => setSurukle(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSurukle(false);
          if (!durum) sec(e.dataTransfer.files[0]);
        }}
        className={cx(
          "grid cursor-pointer justify-items-center gap-1 rounded-lg border border-dashed px-4 py-7 text-center transition-all has-focus-visible:border-ana has-focus-visible:ring-3 has-focus-visible:ring-ana/15",
          surukle ? "border-ana bg-slate-100" : "border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100",
          !!durum && "pointer-events-none opacity-60",
        )}
      >
        <Upload className="mb-2 size-5 text-slate-500" aria-hidden />
        <span className="text-sm font-medium break-all">{dosyaAdi || "PDF ya da fotoğraf seçin"}</span>
        <span className="text-[13px] text-slate-500">{dosyaAdi ? "Başka belge seçmek için dokunun" : "veya dosyayı buraya sürükleyin"}</span>
        <input type="file" className="sr-only" accept="application/pdf,image/*" onChange={(e) => sec(e.target.files?.[0])} disabled={!!durum} />
      </label>

      {durum && (
        <div role="status" className="grid gap-3">
          <p className="flex items-center gap-2 text-[13px] text-slate-600 tabular-nums">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {durum}
          </p>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid grid-cols-3 gap-3">
              <Iskelet className="h-5" />
              <Iskelet className="h-5" />
              <Iskelet className="h-5" />
            </div>
          ))}
        </div>
      )}
      {hata && <Uyarilar l={[{ seviye: "hata", metin: hata }]} />}
      {sonuc && (
        <>
          {sonuc.bulunan.length === 0 ? (
            <Not>Belgede tanınan bir değer bulunamadı. Alanları aşağıdan elle doldurabilirsiniz.</Not>
          ) : (
            <Tablo sik>
              <thead>
                <tr>
                  <th>Alan</th>
                  <th>Okunan</th>
                  <th>Durum</th>
                  <th>Formda</th>
                </tr>
              </thead>
              <tbody>
                {sonuc.bulunan.map((b, i) => (
                  <tr key={i} title={b.kaynak}>
                    <td className="text-slate-500">{AD[b.alan] ?? b.alan}</td>
                    <td className="font-medium">{goster(b.alan, b.deger)}</td>
                    <td>
                      {b.guven === "belirsiz" ? (
                        <Rozet tur="uyari" ikon={TriangleAlert} title={b.adaylar && b.adaylar.length > 1 ? `Okumalar: ${b.adaylar.map((a) => goster(b.alan, a)).join(" / ")}` : "Yalnızca bir okumada bulundu"}>
                          Kontrol edin
                        </Rozet>
                      ) : (
                        <Rozet tur="iyi" ikon={Check}>
                          Okundu
                        </Rozet>
                      )}
                    </td>
                    <td className="text-slate-500">{formda(parsel[b.alan as keyof Parsel])}</td>
                  </tr>
                ))}
                {sonuc.okunamayan.map((k) => (
                  <tr key={k}>
                    <td className="text-slate-500">{AD[k] ?? k}</td>
                    <td>—</td>
                    <td>
                      <Rozet tur="hata" ikon={X}>
                        Okunamadı
                      </Rozet>
                    </td>
                    <td className="text-slate-500">{formda(parsel[k])}</td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
          <Uyarilar l={sonuc.notlar.map((metin) => ({ seviye: "uyari", metin }))} />
          <Dugme
            tur={aktarildi ? "ikincil" : "ana"}
            ikon={aktarildi ? Check : undefined}
            onClick={() => {
              uygula(sonuc);
              setAktarildi(true);
            }}
            disabled={sonuc.bulunan.length === 0 || aktarildi}
          >
            {aktarildi ? "Forma aktarıldı" : "Değerleri forma aktar"}
          </Dugme>
          {(belirsiz > 0 || sonuc.okunamayan.length > 0) && (
            <Not>Emin olunamayan ve okunamayan alanlar formda da işaretli kalır. Belgeden bakıp düzeltin ya da “Doğru” ile onaylayın; işaretler kalkmadan teklif dosyası oluşmaz.</Not>
          )}
          <Acilir baslik="Okunan metin">
            <pre className="max-h-52 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs whitespace-pre-wrap text-slate-600">{metin}</pre>
          </Acilir>
        </>
      )}
    </Kart>
  );
}
