import { fmt } from "@/engine/hesap";
import type { Alternatif } from "@/engine/types";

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
    <section className="kart">
      <h2>Müteahhit payı için alternatifler</h2>
      <p className="soluk">Malik hakları hepsinde aynıdır. Bu tablo teklif dosyasına ve PDF’e girmez.</p>
      {!fiyatVar && <p className="soluk">Sıralama için m² satış fiyatını girin.</p>}
      {fiyatVar && liste.length === 0 && <p className="soluk">Bu paylaşımda imar sınırlarına uyan bir kurgu bulunamadı.</p>}
      {fiyatVar && liste.length > 0 && (
        <div className="kaydir">
          <table className="liste">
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
                  <td>
                    {a.kattaDaire} / {a.muteahhitKattaDaire}
                  </td>
                  <td>{a.catiDubleks ? "var" : "yok"}</td>
                  <td>
                    {a.daireSayisi} × ort. {fmt(a.ortNet, 0)} m²
                  </td>
                  <td>{a.dukkan ? `${fmt(a.dukkan, 0)} m²` : "—"}</td>
                  <td>{a.yerlesmeyen ? `${fmt(a.yerlesmeyen, 0)} m²` : "—"}</td>
                  <td>{a.cepheDegisen || "—"}</td>
                  <td>
                    {fmt(a.deger / 1e6, 1)} mn TL{a.deger < enIyi - 1 ? ` (−%${fmt((1 - a.deger / enIyi) * 100, 1)})` : ""}
                  </td>
                  <td>{a.secili ? "seçili" : <button className="ikincil" onClick={() => sec(a)}>Uygula</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
