import { ArrowRight, Check, CheckCheck, Download, FileSpreadsheet, FileUp, Printer } from "lucide-react";
import { useRef, useState } from "react";
import { fiyatListesi, fiyatListesiOku, indir, maliyetExcel, type OkunanFiyat } from "@/maliyet/dosyalar";
import { resmiMaliyet } from "@/maliyet/hesap";
import { lira, sayiYaz } from "@/maliyet/sayi";
import { teklifOku, teklifeYaz } from "@/maliyet/teklifBag";
import type { Icmal, Kalem, Oranlar, Proje } from "@/maliyet/tipler";
import { Onay } from "../Alanlar";
import { Dugme, Kart, Not, Rakamlar, Rozet, Tablo, Uyarilar } from "../ui";
import RakamGirdi from "./RakamGirdi";

interface Props {
  p: Proje;
  liste: Kalem[];
  i: Icmal;
  alan: number;
  git: (no: number) => void;
  setOran: (o: Oranlar) => void;
  fiyatlariAl: (l: OkunanFiyat[]) => void;
}

export default function IcmalEkrani({ p, liste, i, alan, git, setOran, fiyatlariAl }: Props) {
  const dosya = useRef<HTMLInputElement>(null);
  const [sonuc, setSonuc] = useState<{ hata?: boolean; metin: string }>();
  const [kdvli, setKdvli] = useState(false);
  const [aktarildi, setAktarildi] = useState<string>();
  const resmi = resmiMaliyet(p.bina, p.katsayi);
  const oran = (k: "genelGider" | "beklenmeyen" | "kdv") => (v: number | undefined) => setOran({ ...p.oranlar, [k]: v ?? 0, onay: true });

  const yukle = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 5_000_000) throw new Error("Dosya 5 MB'tan büyük.");
      const o = fiyatListesiOku(new Uint8Array(await f.arrayBuffer()), liste);
      fiyatlariAl(o.fiyatlar);
      setSonuc({
        hata: !o.fiyatlar.length || o.bozuk.length > 0,
        metin: [
          o.fiyatlar.length ? `${o.fiyatlar.length} kalemin fiyatı alındı. Aşama ekranlarında onayınızı bekliyor.` : "Listede programdakinden farklı fiyat bulunmadı.",
          o.taninmayan && `${o.taninmayan} satır bu projeye ya da seçili kaliteye uymadığı için alınmadı.`,
          o.bozuk.length && `Fiyatı okunamayan kalemler: ${o.bozuk.join(", ")}.`,
        ]
          .filter(Boolean)
          .join(" "),
      });
    } catch (e) {
      setSonuc({ hata: true, metin: e instanceof Error && /[ığüşöçİ ]/.test(e.message) && !/invalid/i.test(e.message) ? e.message : "Dosya okunamadı. Programdan indirdiğiniz .xlsx listesini yükleyin." });
    }
    if (dosya.current) dosya.current.value = "";
  };

  const teklifeAktar = () => {
    const t = teklifOku();
    if (!("g" in t)) return setAktarildi(`Aktarılamadı. ${t.neden}`);
    if (t.no !== p.bina.teklifNo) return setAktarildi(`Aktarılamadı. Teklif modülünde şu an başka bir bina açık (${t.no}).`);
    const m2 = teklifeYaz(t, kdvli ? i.toplam : i.araToplam, p.ad);
    setAktarildi(`Teklifin kâr hesabına ${sayiYaz(m2, 0)} TL/m² yazıldı. Genel gider bu rakamın içinde olduğu için teklifteki “Diğer giderler” sıfırlandı.`);
  };

  return (
    <>
      {i.taslak && (
        <Uyarilar
          l={[
            {
              seviye: "uyari",
              metin: `Bu icmal taslaktır. ${[i.gerekli && `${i.gerekli} kalemin fiyatı ya da miktarı eksik, bu yüzden toplam düşük çıkıyor`, i.bekleyen && `${i.bekleyen} kalem onayınızı bekliyor`, !p.oranlar.onay && "genel gider, beklenmeyen gider ve KDV oranları onaylanmadı"].filter(Boolean).join("; ").replace(/^./, (x) => x.toLocaleUpperCase("tr"))}.`,
            },
          ]}
        />
      )}
      <Rakamlar
        liste={[
          ["KDV hariç toplam", lira(i.araToplam)],
          ["Genel toplam", lira(i.toplam)],
          ["m² maliyeti, KDV hariç", sayiYaz(i.m2, 0), "TL"],
          ["Toplam inşaat alanı", sayiYaz(alan, 0), "m²"],
        ]}
      />
      <Kart baslik="Aşama toplamları">
        <Tablo>
          <thead>
            <tr>
              <th>Aşama</th>
              <th className="r max-sm:hidden">Malzeme</th>
              <th className="r max-sm:hidden">İşçilik</th>
              <th className="r">Toplam</th>
              <th className="r">Pay</th>
              <th className="max-sm:hidden">Durum</th>
            </tr>
          </thead>
          <tbody>
            {i.asamalar.map((a) => (
              <tr key={a.no}>
                <td>
                  <button type="button" onClick={() => git(a.no)} className="rounded text-left font-medium outline-none hover:text-ana hover:underline focus-visible:ring-2 focus-visible:ring-ana/40">
                    {a.no}. {a.ad}
                  </button>
                </td>
                <td className="r max-sm:hidden">{sayiYaz(a.malzeme, 0)}</td>
                <td className="r max-sm:hidden">{sayiYaz(a.iscilik, 0)}</td>
                <td className="r">{sayiYaz(a.toplam, 0)}</td>
                <td className="r">%{sayiYaz(a.oran * 100, 1)}</td>
                <td className="max-sm:hidden">
                  {a.gerekli ? <Rozet tur="uyari">{a.gerekli} eksik</Rozet> : a.bekleyen ? <Rozet tur="notr">{a.bekleyen} onay bekliyor</Rozet> : a.kalem ? <Rozet tur="iyi" ikon={Check}>Tamam</Rozet> : <Rozet tur="notr">Kalem yok</Rozet>}
                </td>
              </tr>
            ))}
            <tr className="t">
              <td>Yapım toplamı</td>
              <td className="r max-sm:hidden">{sayiYaz(i.malzeme, 0)}</td>
              <td className="r max-sm:hidden">{sayiYaz(i.iscilik, 0)}</td>
              <td className="r">{sayiYaz(i.yapim, 0)}</td>
              <td className="r">{i.yapim > 0 ? "%100" : "-"}</td>
              <td className="max-sm:hidden" />
            </tr>
          </tbody>
        </Tablo>
      </Kart>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Kart
          baslik="Genel gider, pay ve KDV"
          aciklama="Oranlar programın önerisidir. Kendi oranınızı yazın ya da onaylayın."
          sag={
            p.oranlar.onay ? (
              <Rozet tur="iyi" ikon={Check}>
                Onaylandı
              </Rozet>
            ) : (
              <Dugme kucuk ikon={Check} onClick={() => setOran({ ...p.oranlar, onay: true })}>
                Oranları onayla
              </Dugme>
            )
          }
        >
          <div className="grid grid-cols-3 gap-3">
            <RakamGirdi ad="Genel gider" birim="%" yuzde deger={p.oranlar.genelGider} set={oran("genelGider")} />
            <RakamGirdi ad="Beklenmeyen" birim="%" yuzde deger={p.oranlar.beklenmeyen} set={oran("beklenmeyen")} />
            <RakamGirdi ad="KDV" birim="%" yuzde deger={p.oranlar.kdv} set={oran("kdv")} />
          </div>
          <Tablo>
            <tbody>
              {(
                [
                  ["Yapım toplamı", i.yapim],
                  ["Genel gider", i.genelGider],
                  ["Beklenmeyen gider", i.beklenmeyen],
                  ["KDV hariç toplam", i.araToplam, true],
                  ["KDV", i.kdv],
                  ["Genel toplam", i.toplam, true],
                ] as [string, number, boolean?][]
              ).map(([ad, v, t]) => (
                <tr key={ad} className={t ? "t" : undefined}>
                  <td>{ad}</td>
                  <td className="r">{lira(v)}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
        </Kart>
        <Kart baslik="Resmî değerle karşılaştırma" aciklama="Yalnızca denetim içindir, hesaba girmez.">
          <Rakamlar
            liste={[
              ["Sizin hesabınız", sayiYaz(i.m2, 0), "TL/m²"],
              [`2026 tebliği, ${resmi.sinif}`, sayiYaz(resmi.m2, 0), "TL/m²"],
            ]}
          />
          <Not>
            Tebliğdeki değer KDV hariçtir, %15 genel gider ve %10 kâr içerir. Konut binası ve yüksekliğine göre seçildi; karma ya da özel yapıda sınıf değişir.{" "}
            <a href={resmi.adres} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-900">
              Resmî Gazete, 3 Şubat 2026
            </a>
          </Not>
          {i.gerekli === 0 && i.m2 > 0 && (i.m2 < resmi.m2 * 0.7 || i.m2 > resmi.m2 * 2) && <Uyarilar l={[{ seviye: "uyari", metin: "Hesabınız resmî değerden çok uzak. Birimlerin ve fiyatların doğru girildiğini kontrol edin." }]} />}
        </Kart>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Kart baslik="Fiyatları Excel ile toplu girin" aciklama="Listeyi indirin, taşerona ya da satın almaya doldurtun, geri yükleyin. Gelen fiyatlar onayınızı bekler.">
          <div className="flex flex-wrap gap-3">
            <Dugme kucuk ikon={Download} onClick={() => indir(fiyatListesi(liste), `${p.ad} fiyat listesi`)}>
              Listeyi indir
            </Dugme>
            <Dugme kucuk ikon={FileUp} onClick={() => dosya.current?.click()}>
              Doldurulmuş listeyi yükle
            </Dugme>
            <input ref={dosya} type="file" accept=".xlsx" className="hidden" aria-label="Doldurulmuş fiyat listesi" onChange={(e) => void yukle(e.target.files?.[0])} />
          </div>
          {sonuc && (
            <p role="status" className={sonuc.hata ? "text-[13px] leading-5 text-amber-800" : "text-[13px] leading-5 text-emerald-700"}>
              {sonuc.metin}
            </p>
          )}
        </Kart>
        <Kart baslik="Çıktı alın" aciklama="PDF'te icmal ve bütün kalemler bulunur. Excel'de tutarlar formülle hesaplanır.">
          <div className="flex flex-wrap gap-3">
            <Dugme kucuk tur="ana" ikon={Printer} onClick={() => window.print()}>
              PDF olarak kaydet
            </Dugme>
            <Dugme kucuk ikon={FileSpreadsheet} onClick={() => indir(maliyetExcel(p, liste, i, alan), `${p.ad} maliyet`)}>
              Excel indir
            </Dugme>
          </div>
        </Kart>
      </div>
      {p.bina.kaynak === "teklif" && (
        <Kart baslik="Sonucu teklifin kâr hesabında kullanın" aciklama="Teklif modülündeki inşaat maliyeti bu sonuçla değişir. Maliklere giden dosyaya girmez.">
          <Onay ad="KDV dahil toplamı aktar" ipucu="İşaretsizse KDV hariç toplam aktarılır" deger={kdvli} set={setKdvli} />
          <Dugme kucuk ikon={i.taslak ? undefined : CheckCheck} className="justify-self-start" disabled={i.taslak} onClick={teklifeAktar}>
            Teklife aktar
            <ArrowRight className="size-4" aria-hidden />
          </Dugme>
          {i.taslak && <Not>İcmal taslakken aktarılamaz; eksik fiyatlar ve onaylar tamamlanınca açılır.</Not>}
          {aktarildi && (
            <p role="status" className="text-[13px] leading-5 text-slate-700">
              {aktarildi}
            </p>
          )}
        </Kart>
      )}
    </>
  );
}
