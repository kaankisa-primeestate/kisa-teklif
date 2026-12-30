import { ASAMALAR } from "@/maliyet/kalemler";
import { sayiYaz, tarihYaz } from "@/maliyet/sayi";
import type { Icmal, Kalem, Proje } from "@/maliyet/tipler";

const KALITE = { ekonomik: "Ekonomik", orta: "Orta", ust: "Üst" };
const n = (x: number | undefined, d = 0) => (x === undefined ? "eksik" : sayiYaz(x, d));

/** Yalnızca yazdırırken görünen icmal ve kalem dökümü (A4) */
export default function IcmalDosyasi({ p, liste, i, alan, tarih }: { p: Proje; liste: Kalem[]; i: Icmal; alan: number; tarih: string }) {
  return (
    <div className="icmal-dosya">
      <header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Kısa İnşaat" />
        <span>{tarihYaz(tarih)}</span>
      </header>
      <h1>{p.ad}: maliyet icmali</h1>
      <p>
        Toplam inşaat alanı {sayiYaz(alan, 0)} m², {p.bina.katSayisi} kat{p.bina.bodrumKat ? ` ve ${p.bina.bodrumKat} bodrum` : ""}, {p.bina.daire} daire{p.bina.dukkan ? `, ${p.bina.dukkan} dükkân` : ""}. Kalite: {KALITE[p.bina.kalite]}. Tutarlar TL olarak verilmiştir.
      </p>
      {i.taslak && (
        <p className="taslak">
          TASLAK. {i.gerekli} kalemin fiyatı ya da miktarı eksik (toplam bu yüzden düşüktür), {i.bekleyen} kalem onay bekliyor.
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Aşama</th>
            <th className="r">Malzeme</th>
            <th className="r">İşçilik</th>
            <th className="r">Toplam</th>
            <th className="r">Pay</th>
          </tr>
        </thead>
        <tbody>
          {i.asamalar.map((a) => (
            <tr key={a.no}>
              <td>
                {a.no}. {a.ad}
              </td>
              <td className="r">{n(a.malzeme)}</td>
              <td className="r">{n(a.iscilik)}</td>
              <td className="r">{n(a.toplam)}</td>
              <td className="r">%{sayiYaz(a.oran * 100, 1)}</td>
            </tr>
          ))}
          <tr className="t">
            <td>Yapım toplamı</td>
            <td className="r">{n(i.malzeme)}</td>
            <td className="r">{n(i.iscilik)}</td>
            <td className="r">{n(i.yapim)}</td>
            <td />
          </tr>
          {(
            [
              [`Genel gider, %${sayiYaz(p.oranlar.genelGider * 100)}`, i.genelGider],
              [`Beklenmeyen gider, %${sayiYaz(p.oranlar.beklenmeyen * 100)}`, i.beklenmeyen],
              ["KDV hariç toplam", i.araToplam],
              [`KDV, %${sayiYaz(p.oranlar.kdv * 100)}`, i.kdv],
              ["Genel toplam", i.toplam],
              ["m² maliyeti, KDV hariç", i.m2],
            ] as [string, number][]
          ).map(([ad, v]) => (
            <tr key={ad} className={ad.includes("toplam") ? "t" : undefined}>
              <td colSpan={3}>{ad}</td>
              <td className="r">{n(v)}</td>
              <td />
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="yeni">İş kalemleri</h2>
      <table className="sik">
        <thead>
          <tr>
            <th>Kalem</th>
            <th className="r">Miktar</th>
            <th>Birim</th>
            <th className="r">Fire</th>
            <th className="r">Malzeme</th>
            <th className="r">İşçilik</th>
            <th className="r">Tutar</th>
          </tr>
        </thead>
        {ASAMALAR.map((a) => {
          const l = liste.filter((k) => k.asama === a.no);
          if (!l.length) return null;
          return (
            <tbody key={a.no}>
              <tr className="b">
                <td colSpan={6}>
                  {a.no}. {a.ad}
                </td>
                <td className="r">{n(i.asamalar[a.no - 1].toplam)}</td>
              </tr>
              {l.map((k) => (
                <tr key={k.id}>
                  <td>
                    {k.ad}
                    <small>{k.tarif}</small>
                  </td>
                  <td className="r">{n(k.miktar, 2)}</td>
                  <td>{k.birim}</td>
                  <td className="r">%{sayiYaz(k.fire * 100)}</td>
                  <td className="r">{n(k.malzeme, 2)}</td>
                  <td className="r">{n(k.iscilik, 2)}</td>
                  <td className="r">{n(k.tutar)}</td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
