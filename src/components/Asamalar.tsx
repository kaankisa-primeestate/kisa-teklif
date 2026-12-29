import { useMemo } from "react";
import { enYuksekMalikOrani, fizibilite, fmt, oranTablosu, tl } from "@/engine/hesap";
import type { Alan, MevcutBolum, TeklifGirdisi, TeklifSonucu, Uyari, YapiHesabi } from "@/engine/types";
import { binaOzeti } from "@/engine/bina";
import { EskiKesit, KatPlanlari, Kesit, Lejant, Vaziyet, katAdi } from "./Cizimler";
import { degisimYaz } from "./TeklifDosyasi";

const eksi = (x: number, d = 1) => `${x < -0.05 ? "−" : ""}${fmt(Math.abs(x), d)}`;
const mn = (x: number) => `${eksi(x / 1e6)} mn TL`;

function Uyarilar({ l }: { l: Uyari[] }) {
  if (!l.length) return null;
  return (
    <ul className="uyarilar">
      {l.map((u, i) => (
        <li key={i} className={u.seviye}>
          {u.metin}
        </li>
      ))}
    </ul>
  );
}

function Eksikler({ l }: { l: string[] }) {
  return (
    <ul>
      {l.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

/** Önceki aşamalar tamamlanmadan sonuç yerine neyin eksik olduğunu gösterir */
export function Bekliyor({ eksik, adlar, git, son }: { eksik: string[][]; adlar: string[]; git: (i: number) => void; son: number }) {
  return (
    <section className="kart bos ekran">
      <h2>Sonuç için birkaç bilgi daha gerekli</h2>
      {eksik.slice(0, son).map((l, i) =>
        l.length ? (
          <div key={i}>
            <h3>
              {adlar[i]} <button className="ikincil kucuk" onClick={() => git(i)}>Aşamaya git</button>
            </h3>
            <Eksikler l={l} />
          </div>
        ) : null,
      )}
    </section>
  );
}

function AlanSatiri({ ad, a, kalin }: { ad: string; a: Alan; kalin?: boolean }) {
  return (
    <tr className={kalin ? "t" : undefined}>
      <td>{ad}</td>
      <td className="r">{fmt(a.emsal)}</td>
      <td className="r">{fmt(a.brut)}</td>
      <td className="r">{fmt(a.net)}</td>
    </tr>
  );
}

/** 1. aşama sonucu */
export function AsamaYapi({ g, y, eksik }: { g: TeklifGirdisi; y: YapiHesabi | null; eksik: string[] }) {
  if (!y)
    return (
      <section className="kart bos">
        <h2>Yapı hesabı burada oluşacak</h2>
        <p>İmar durumu PDF’ini yükleyin ya da alanları elle doldurun.</p>
        <h3>Eksik bilgiler ({eksik.length})</h3>
        <Eksikler l={eksik} />
      </section>
    );
  const p = g.parsel;
  const son = y.secenekler.at(-1);
  const goster = y.secenekler.filter((x) => (y.enAzKat ? x.kat >= y.enAzKat - 1 : x.kat > y.secenekler.length - 6));
  return (
    <>
      {eksik.length > 0 && (
        <ul className="uyarilar">
          <li>Sonuçlar geçicidir. Onay bekleyenler: {eksik.join("; ")}</li>
        </ul>
      )}
      <Uyarilar l={y.uyarilar} />
      <section className="kart">
        <h2>Bu parselde yapılabilecek bina</h2>
        <div className="rakamlar">
          <div>
            <small>Toplam brüt</small>
            <b>{fmt(y.toplam.brut, 0)} m²</b>
          </div>
          <div>
            <small>Paylaşılabilir net</small>
            <b>{fmt(y.paylasilan.net, 0)} m²</b>
          </div>
          <div>
            <small>Kat (zemin dahil)</small>
            <b>{y.enAzKat ? (y.enAzKat === y.enCokKat ? y.enAzKat : `${y.enAzKat}–${y.enCokKat}`) : "sığmıyor"}</b>
          </div>
        </div>
        <table className="hesap">
          <tbody>
            <tr>
              <td>
                Net parsel{p.hisse < 1 ? ` (tapu × ${fmt(p.hisse, 4)} hisse)` : ""}
                {p.terk ? ` (terk ${fmt(p.terk)} m² düşüldü)` : ""}
              </td>
              <td className="r">{fmt(y.arsaEsas)} m²</td>
            </tr>
            <tr>
              <td>En büyük taban: {fmt(y.arsaEsas)} × TAKS {fmt(p.taks)}</td>
              <td className="r">{fmt(y.tabanAlani)} m²</td>
            </tr>
            <tr>
              <td>{p.kaks > 0 ? `Emsal hakkı: ${fmt(y.arsaEsas)} × KAKS ${fmt(p.kaks)}` : `Emsal hakkı: taban × ${p.yencok} kat`}</td>
              <td className="r">{fmt(y.toplam.emsal)} m²</td>
            </tr>
          </tbody>
        </table>
        <div className="kaydir serbest">
          <table className="hesap">
            <thead>
              <tr>
                <th></th>
                <th className="r">Emsal m²</th>
                <th className="r">Brüt m²</th>
                <th className="r">Net m²</th>
              </tr>
            </thead>
            <tbody>
              <AlanSatiri ad="Toplam bina" a={y.toplam} />
              <AlanSatiri ad="Giriş holü ve merdiven kulesi" a={y.ortak} />
              <AlanSatiri ad="Malik ve müteahhit arasında paylaşılacak" a={y.paylasilan} kalin />
            </tbody>
          </table>
        </div>
        <p className="soluk">
          Brüt = emsal × {fmt(g.katsayilar.brutEmsal)}, net = brüt × {fmt(g.katsayilar.netBrut)}. Elimizdeki gerçek projelerin oranlarıyla paylaşılacak net {fmt(y.netAralik[0], 0)}–
          {fmt(y.netAralik[1], 0)} m² arasında kalır. Bodrum bu alanların dışındadır; daire sayısı belli olunca 3. aşamada hesaplanır.
        </p>
      </section>

      {y.eskiHak && (
        <section className="kart">
          <h2>Eski ruhsat hakkıyla karşılaştırma</h2>
          <p>
            Eski binanın iskânlı alanı {fmt(y.eskiHak.brut, 0)} m² brüt, yeni plan {fmt(y.toplam.brut, 0)} m² brüt veriyor.{" "}
            {y.eskiHak.avantajli ? "Eski hak daha büyük: riskli yapı plan notuyla yapım imkânını belediyeye sorun." : "Yeni plan hakkı daha avantajlı."}
          </p>
          <p className="soluk">Program hesabı yeni plan hakkıyla yapar.</p>
        </section>
      )}

      <section className="kart">
        <h2>Kat sayısına göre kat alanı</h2>
        <p className="soluk">Emsalin tamamını kullanmak için her katta gereken alan ve o kat sayısında izin verilen en büyük kat.</p>
        <div className="kaydir serbest">
          <table className="hesap">
            <thead>
              <tr>
                <th>Kat</th>
                <th className="r">Gereken brüt</th>
                <th className="r">Gereken net</th>
                <th className="r">En büyük kat brütü</th>
                <th>Sonuç</th>
              </tr>
            </thead>
            <tbody>
              {goster.map((x) => (
                <tr key={x.kat}>
                  <td>{x.kat}</td>
                  <td className="r">{fmt(x.gereken.brut, 1)}</td>
                  <td className="r">{fmt(x.gereken.net, 1)}</td>
                  <td className="r">{fmt(x.enCokBrut, 1)}</td>
                  <td>{x.sigar ? "sığar" : x.oturum && x.oturum.genislik < 6 ? "bina çok dar" : "sığmaz"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {son?.oturum && son.oturum.alan > 0 && (
        <section className="kart cizim">
          <h2>Vaziyet, {son.kat} kat için</h2>
          <Vaziyet p={p} oturum={son.oturum} taban={y.tabanAlani} />
          <p className="soluk">Bahçeler kat sayısıyla büyür. Parsel dikdörtgen kabul edildi; kesin ölçü istikamet rölevesiyle belirlenir.</p>
        </section>
      )}
    </>
  );
}

/** 2. aşama sonucu */
export function AsamaBina({ g, eksik, net }: { g: TeklifGirdisi; eksik: string[]; net: (b: MevcutBolum) => number }) {
  const m = g.mevcut;
  if (!m.length && !g.bina)
    return (
      <section className="kart bos">
        <h2>Mevcut binanın dökümü burada oluşacak</h2>
        <p>Soldan binaya en yakın tipi seçin; giriş katını, üst katları ve varsa bodrumu ayrı ayrı düzeltin.</p>
      </section>
    );
  const daire = m.filter((b) => b.kullanim === "daire");
  const dukkan = m.filter((b) => b.kullanim === "dukkan");
  const top = (l: MevcutBolum[], f: (b: MevcutBolum) => number) => l.reduce((t, b) => t + (f(b) || 0), 0);
  const u: Uyari[] = [];
  const tahmin = m.filter((b) => !(b.net && b.net > 0));
  if (tahmin.length) u.push({ seviye: "uyari", metin: `${tahmin.length} bölümün net alanı girilmemiş, brütten tahmin ediliyor.` });
  if (!tahmin.length && (g.alanKaynagi ?? "beyan") === "beyan") u.push({ seviye: "uyari", metin: "Net alanlar beyana dayanıyor. Küçülme yüzdesi ancak onaylı proje ya da röleveyle kesinleşir." });
  const paysiz = m.filter((b) => !(b.arsaPayi && b.arsaPayi > 0));
  if (paysiz.length && paysiz.length < m.length) u.push({ seviye: "uyari", metin: `Arsa payı eksik: BB ${paysiz.map((b) => b.no).join(", ")}.` });
  // Arsa payı ile net alan oranı belirgin ayrışan daireler: iki dağıtım yöntemi farklı sonuç verir
  if (!paysiz.length) {
    const pay = top(daire, (b) => b.arsaPayi ?? 0);
    const alan = top(daire, net);
    const ayri = daire.filter((b) => Math.abs((b.arsaPayi ?? 0) / pay / (net(b) / alan) - 1) > 0.1);
    if (ayri.length) u.push({ seviye: "uyari", metin: `Arsa payı ile alanı %10’dan fazla ayrışan daireler: BB ${ayri.map((b) => b.no).join(", ")}. Bu maliklerle dağıtım yöntemi ayrıca konuşulmalı.` });
  }
  const ruhsatsiz = top(m, (b) => b.ruhsatsiz ?? 0);
  return (
    <>
      {eksik.length > 0 && (
        <ul className="uyarilar">
          {eksik.map((x) => (
            <li key={x} className="hata">
              {x}
            </li>
          ))}
        </ul>
      )}
      <Uyarilar l={u} />
      <section className="kart">
        <h2>Mevcut bina</h2>
        {g.bina && <p>{binaOzeti(g.bina)}</p>}
        <div className="rakamlar">
          <div>
            <small>Daire</small>
            <b>{daire.length}</b>
          </div>
          <div>
            <small>Dükkân</small>
            <b>{dukkan.length}</b>
          </div>
          <div>
            <small>Toplam net</small>
            <b>{fmt(top(m, net), 0)} m²</b>
          </div>
          <div>
            <small>Ortalama daire net</small>
            <b>{daire.length ? fmt(top(daire, net) / daire.length, 1) : "—"} m²</b>
          </div>
        </div>
        {ruhsatsiz > 0 && <p className="soluk">Ruhsatsız {fmt(ruhsatsiz)} m² hesaba katılmadı.</p>}
        <div className="cizimkap">
          <EskiKesit mevcut={m} bina={g.bina} net={net} />
        </div>
      </section>
    </>
  );
}

/** 3. aşama sonucu */
export function AsamaPaylasim({ g, s, children }: { g: TeklifGirdisi; s: TeklifSonucu; children: React.ReactNode }) {
  const k = g.katsayilar;
  const netOf = (e: number) => e * k.brutEmsal * k.netBrut;
  const malikNet = netOf(s.malikToplam);
  const mutNet = netOf(s.muteahhitToplam);
  const d = s.eslesmeler.filter((e) => e.eski.kullanim === "daire");
  const eski = d.reduce((t, e) => t + e.eskiNet, 0);
  const yeni = d.reduce((t, e) => t + e.yeni.alan.net, 0);
  const satis = s.toplamBedel > 0;
  const tip = s.eslesmeler.some((e) => Math.abs(e.tipFarki) > 0.05);
  const pay = s.malikToplam / (s.malikToplam + s.muteahhitToplam);
  const f = useMemo(() => fizibilite(g, s), [g, s]);
  const oranlar = useMemo(() => {
    const o = g.paylasim.malikOrani;
    return oranTablosu(g, [-0.1, -0.05, 0, 0.05, 0.1].map((x) => Math.round((o + x) * 1000) / 1000).filter((x) => x > 0.2 && x < 0.95));
  }, [g]);
  const enYuksek = useMemo(() => enYuksekMalikOrani(g), [g]);
  const enUst = s.malikKatSayisi + s.muteahhitKatSayisi;
  return (
    <>
      <Uyarilar l={s.uyarilar} />
      <section className="kart">
        <h2>Net alan paylaşımı</h2>
        <div className="pay" role="img" aria-label={`Malikler yüzde ${fmt(pay * 100, 1)}, müteahhit yüzde ${fmt(100 - pay * 100, 1)}`}>
          <div className="M" style={{ flexGrow: Math.max(pay, 0.01) }}>
            <small>Kat malikleri</small>
            <b>{fmt(malikNet, 0)} m² net</b>%{fmt(pay * 100, 1)}
          </div>
          <div className="T" style={{ flexGrow: Math.max(1 - pay, 0.01) }}>
            <small>Müteahhit</small>
            <b>{fmt(mutNet, 0)} m² net</b>%{fmt(100 - pay * 100, 1)}
          </div>
        </div>
        {satis && (
          <p className="soluk">
            Anlaşma oranı %{fmt(g.paylasim.malikOrani * 100, 1)}. Malikler {fmt(s.toplamAlinan.net, 0)} m² neti {tl(s.toplamBedel)} karşılığında satın alınca pay yukarıdaki orana çıkıyor.
          </p>
        )}
        <div className="rakamlar">
          <div>
            <small>Ortalama malik dairesi</small>
            <b>{fmt(s.malikDaire.net, 1)} m² net</b>
          </div>
          <div>
            <small>Dairelerde değişim</small>
            <b>{degisimYaz(yeni / eski - 1)}</b>
          </div>
          <div>
            <small>Yeni bina</small>
            <b>
              Zemin + {enUst}
              {s.katlar.some((x) => x.ad === "Çatı") ? " + çatı" : ""}
            </b>
          </div>
          <div>
            <small>Bağımsız bölüm</small>
            <b>{s.yeniBolumler.length}</b>
          </div>
        </div>
        <p className="soluk">
          Bodrum ön tahmini: {s.gereksinim.otopark} araçlık otopark{s.gereksinim.siginak > 0 ? `, ${fmt(s.gereksinim.siginak, 0)} m² sığınak` : ""}, yaklaşık{" "}
          {fmt(s.gereksinim.bodrumAlani, 0)} m²{s.gereksinim.bodrumKat ? `, ${s.gereksinim.bodrumKat} bodrum kat` : ""}.
        </p>
      </section>

      <section className="kart">
        <h2>Dağılım şeması</h2>
        <div className="cizimkap">
          <Kesit g={g} s={s} eskiler />
          <Lejant />
        </div>
      </section>

      <section className="kart cizim">
        <h2>Yeni binanın kat planları</h2>
        <KatPlanlari g={g} s={s} />
      </section>

      <section className="kart">
        <h2>Her bölüm neye dönüşüyor</h2>
        <div className="kaydir serbest">
          <table className="hesap">
            <thead>
              <tr>
                <th>Eski bölüm</th>
                <th className="r">Eski net</th>
                <th className="r">Hak edilen</th>
                <th>Yeni bölüm</th>
                <th className="r">Yeni net</th>
                <th className="r">Değişim</th>
                {satis && <th className="r">Satın alınan</th>}
                {satis && <th className="r">Bedel TL</th>}
                {tip && <th className="r">Tip farkı m²</th>}
                {tip && <th className="r">Tip farkı TL</th>}
              </tr>
            </thead>
            <tbody>
              {s.eslesmeler.map((e) => {
                const asti = e.eski.kullanim === "daire" && g.paylasim.kuculmeSiniri && -e.degisim > g.paylasim.kuculmeSiniri + 1e-6;
                return (
                  <tr key={e.eski.no} className={asti ? "asti" : undefined}>
                    <td>
                      BB {e.eski.no}, {katAdi(e.eski.kat).toLocaleLowerCase("tr")} {e.eski.kullanim === "dukkan" ? "dükkân" : e.eski.cephe === "on" ? "ön" : "arka"}
                    </td>
                    <td className="r">
                      {fmt(e.eskiNet, 1)}
                      {e.eskiNetTahmin ? "*" : ""}
                    </td>
                    <td className="r">{fmt(e.hak.net, 1)}</td>
                    <td>
                      BB {e.yeni.no}, {katAdi(e.yeni.kat).toLocaleLowerCase("tr")} {e.yeni.tip === "dukkan" ? "dükkân" : e.yeni.cephe === "on" ? "ön" : "arka"}
                    </td>
                    <td className="r">{fmt(e.yeni.alan.net, 1)}</td>
                    <td className="r">
                      <b>{degisimYaz(e.degisim)}</b>
                    </td>
                    {satis && <td className="r">{e.alinan.net > 0.005 ? fmt(e.alinan.net, 1) : "—"}</td>}
                    {satis && <td className="r">{e.bedel > 1 ? Math.round(e.bedel).toLocaleString("tr-TR") : "—"}</td>}
                    {tip && <td className="r">{Math.abs(e.tipFarki) > 0.05 ? `${e.tipFarki > 0 ? "+" : "−"}${fmt(Math.abs(e.tipFarki), 1)}` : "—"}</td>}
                    {tip && <td className="r">{Math.abs(e.tipBedel) > 1 ? `${e.tipBedel > 0 ? "+" : "−"}${Math.abs(Math.round(e.tipBedel)).toLocaleString("tr-TR")}` : "—"}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {s.eslesmeler.some((e) => e.eskiNetTahmin) && <p className="soluk">* Brütten tahmin.</p>}
        {tip && <p className="soluk">Tip farkında + işaretli malik öder, − işaretli malik alır; toplamı sıfırdır.</p>}
      </section>

      <section className="kart">
        <h2>Oranın sınanması</h2>
        {!f && <p className="soluk">İnşaat maliyetini ve satış fiyatını girince müteahhidin kârı burada hesaplanır.</p>}
        {f && (
          <>
            {enYuksek !== undefined ? (
              <p>
                %{fmt((g.maliyet?.hedefKar ?? 0) * 100, 0)} hedef kârla verilebilecek en yüksek malik payı <b>%{fmt(enYuksek * 100, 1)}</b>.
              </p>
            ) : (
              var_(g.maliyet?.hedefKar) && <p>Bu fiyat ve maliyetle hedef kâra %40 ve üstü hiçbir malik payında ulaşılamıyor.</p>
            )}
            <div className="kaydir serbest">
              <table className="hesap">
                <thead>
                  <tr>
                    <th>Malik payı</th>
                    <th className="r">Hakla daire net</th>
                    <th className="r">Değişim</th>
                    <th className="r">Kalan</th>
                    <th className="r">Ciroya oranı</th>
                  </tr>
                </thead>
                <tbody>
                  {oranlar.map((o) => (
                    <tr key={o.malikOrani} className={Math.abs(o.malikOrani - g.paylasim.malikOrani) < 1e-3 ? "secili" : undefined}>
                      <td>
                        %{fmt(o.malikOrani * 100, 1)}
                        {o.uygun ? "" : " (kurgu sığmıyor)"}
                      </td>
                      <td className="r">{fmt(o.hakNet, 1)} m²</td>
                      <td className="r">{degisimYaz(o.degisim)}</td>
                      <td className="r">{mn(o.kar)}</td>
                      <td className="r">{o.karOrani < -0.0005 ? "−" : ""}%{fmt(Math.abs(o.karOrani) * 100, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <table className="hesap">
              <tbody>
                {(
                  [
                    ["Müteahhit bölümlerinin satışı", f.satisGeliri],
                    ["Maliklerin m² ödemesi", f.malikOdemesi],
                    ["İnşaat", -f.insaat],
                    ["Bodrum", -f.bodrum],
                    ["Kira ve taşınma", -f.kira],
                    ["Proje, harç, finansman, genel gider", -f.diger],
                  ] as const
                )
                  .filter(([, v]) => Math.abs(v) > 1)
                  .map(([ad, v]) => (
                    <tr key={ad}>
                      <td>{ad}</td>
                      <td className="r">{mn(v)}</td>
                    </tr>
                  ))}
                <tr className="t">
                  <td>Kalan</td>
                  <td className="r">{mn(f.kar)}</td>
                </tr>
              </tbody>
            </table>
            <p className="soluk">KDV, vergi ve konum farkı dahil değildir.</p>
          </>
        )}
      </section>
      {children}
    </>
  );
}

const var_ = (x: number | undefined) => x !== undefined && Number.isFinite(x);
