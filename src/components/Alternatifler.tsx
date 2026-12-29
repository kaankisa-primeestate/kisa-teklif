import { fmt } from "@/engine/hesap";
import type { Alternatif } from "@/engine/types";
import { Dugme, Kart, Not, Rozet, Tablo } from "./ui";

interface Props {
  liste: Alternatif[];
  /** Konut satış fiyatı, TL / net m² */
  varsayilan?: number;
  sec: (a: Alternatif) => void;
}

/** Müteahhit payını değerlendirmenin yolları. Yalnızca ekranda görünür, teklif dosyasına girmez. */
export default function Alternatifler({ liste, varsayilan, sec }: Props) {
  const fiyatVar = (varsayilan ?? 0) > 0;
  const enIyi = liste[0]?.deger ?? 0;
  return (
    <Kart baslik="Müteahhit payı için alternatifler" aciklama="Malik hakları hepsinde aynıdır. Bu tablo teklif dosyasına ve PDF’e girmez.">
      {!fiyatVar && <Not>Sıralama için m² satış fiyatını girin.</Not>}
      {fiyatVar && liste.length === 0 && <Not>Bu paylaşımda imar sınırlarına uyan bir kurgu bulunamadı.</Not>}
      {fiyatVar && liste.length > 0 && (
        <Tablo sik>
            <thead>
              <tr>
                <th>Katta malik / müt.</th>
                <th>Dubleks</th>
                <th>Müt. dairesi</th>
                <th>Zemin dükkân</th>
                <th>Boşa giden emsal</th>
                <th>Cephe değişen</th>
                <th>Satış değeri</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {liste.slice(0, 8).concat(liste.slice(8).filter((a) => a.secili)).map((a) => (
                <tr key={`${a.kattaDaire}-${a.muteahhitKattaDaire}-${a.catiDubleks}`} className={a.secili ? "secili" : undefined}>
                  <td className="whitespace-nowrap">
                    {a.kattaDaire} / {a.muteahhitKattaDaire}
                  </td>
                  <td className="whitespace-nowrap">{a.catiDubleks ? "var" : "yok"}</td>
                  <td className="whitespace-nowrap">
                    {a.daireSayisi} × ort. {fmt(a.ortNet, 0)} m²
                  </td>
                  <td className="whitespace-nowrap">{a.dukkan ? `${fmt(a.dukkan, 0)} m²` : "—"}</td>
                  <td className="whitespace-nowrap">{a.yerlesmeyen ? `${fmt(a.yerlesmeyen, 0)} m²` : "—"}</td>
                  <td className="whitespace-nowrap">{a.cepheDegisen || "—"}</td>
                  <td className="whitespace-nowrap">
                    {fmt(a.deger / 1e6, 1)} mn TL{a.deger < enIyi - 1 ? ` (−%${fmt((1 - a.deger / enIyi) * 100, 1)})` : ""}
                  </td>
                  <td className="whitespace-nowrap">{a.secili ? <Rozet tur="notr">Seçili</Rozet> : <Dugme kucuk onClick={() => sec(a)}>Uygula</Dugme>}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
      )}
    </Kart>
  );
}
