import { fmt } from "@/engine/hesap";
import type { Alternatif, Satis } from "@/engine/types";

interface Props {
  liste: Alternatif[];
  konutNet?: number;
  dukkanNet?: number;
  /** Konut fiyatı boşsa kullanılan m² satış fiyatı */
  varsayilan?: number;
  fiyat: (d: Satis) => void;
  sec: (a: Alternatif) => void;
}

const deger = (x?: number) => (x !== undefined && Number.isFinite(x) ? x : "");

/** Müteahhit payını değerlendirmenin yolları. Yalnızca ekranda görünür, teklif dosyasına girmez. */
export default function Alternatifler({ liste, konutNet, dukkanNet, varsayilan, fiyat, sec }: Props) {
  const fiyatVar = (konutNet ?? 0) > 0 || (varsayilan ?? 0) > 0;
  const enIyi = liste[0]?.deger ?? 0;
  const oku = (v: string) => (v === "" ? undefined : Number(v));
  return (
    <section className="secenek ekran">
      <h2>Müteahhit payı için alternatifler</h2>
      <p className="soluk">Malik hakları hepsinde aynıdır. Bu tablo teklif dosyasına ve PDF’e girmez.</p>
      <div className="iki">
        <label className="alan">
          <span>
            Konut satış <small>(TL/net m²)</small>
          </span>
          <input type="number" step="1000" value={deger(konutNet)} placeholder={varsayilan ? String(varsayilan) : ""} onChange={(e) => fiyat({ konutNet: oku(e.target.value) })} />
        </label>
        <label className="alan">
          <span>
            Dükkân satış <small>(TL/net m²)</small>
          </span>
          <input type="number" step="1000" value={deger(dukkanNet)} placeholder="konutla aynı" onChange={(e) => fiyat({ dukkanNet: oku(e.target.value) })} />
        </label>
      </div>
      {!fiyatVar && <p className="soluk">Sıralama için konut satış fiyatını girin.</p>}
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
