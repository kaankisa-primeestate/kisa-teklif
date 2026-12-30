import { ArrowRight, Building2, ClipboardList, FileSearch } from "lucide-react";
import { useMemo } from "react";
import { enYuksekMalikOrani, fizibilite, fmt, oranTablosu, tl } from "@/engine/hesap";
import ArtanAlan from "./ArtanAlan";
import Denetim from "./Denetim";
import type { Alan, MevcutBolum, TeklifGirdisi, TeklifSonucu, Uyari, YapiHesabi, ArtanYolu } from "@/engine/types";
import { binaOzeti } from "@/engine/bina";
import { EskiKesit, KatPlanlari, Kesit, Lejant, Vaziyet, katAdi } from "./Cizimler";
import { degisimYaz } from "./TeklifDosyasi";
import { BosDurum, Dugme, Kart, Not, Rakamlar, Rozet, Tablo, Uyarilar } from "./ui";

const eksi = (x: number, d = 1) => `${x < -0.05 ? "−" : ""}${fmt(Math.abs(x), d)}`;
const mn = (x: number) => `${eksi(x / 1e6)} mn TL`;

function Eksikler({ l }: { l: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {l.map((x) => (
        <li key={x} className="rounded-md bg-slate-100 px-2.5 py-1 text-[13px] text-slate-700">
          {x}
        </li>
      ))}
    </ul>
  );
}

/** Önceki aşamalar tamamlanmadan sonuç yerine neyin eksik olduğunu gösterir */
export function Bekliyor({ eksik, adlar, git, son }: { eksik: string[][]; adlar: string[]; git: (i: number) => void; son: number }) {
  return (
    <BosDurum ikon={ClipboardList} baslik="Sonuç için birkaç bilgi daha gerekli" aciklama="Aşağıdaki alanlar dolunca sonuç burada kendiliğinden oluşur.">
      <div className="grid gap-6">
        {eksik.slice(0, son).map((l, i) =>
          l.length ? (
            <div key={i} className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">{adlar[i]}</h3>
                <Dugme kucuk onClick={() => git(i)}>
                  Aşamaya git
                  <ArrowRight className="size-4" aria-hidden />
                </Dugme>
              </div>
              <Eksikler l={l} />
            </div>
          ) : null,
        )}
      </div>
    </BosDurum>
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
      <BosDurum ikon={FileSearch} baslik="Yapı hesabı burada oluşacak" aciklama="İmar durumu belgesini yükleyin ya da alanları elle doldurun. Aşağıdakiler tamamlanınca net ve brüt alan hesaplanır.">
        <Eksikler l={eksik} />
      </BosDurum>
    );
  const p = g.parsel;
  const son = y.secenekler.at(-1);
  const goster = y.secenekler.filter((x) => (y.enAzKat ? x.kat >= y.enAzKat - 1 : x.kat > y.secenekler.length - 6));
  return (
    <>
      <Uyarilar l={[...(eksik.length ? [{ seviye: "uyari" as const, metin: `Sonuçlar geçicidir. Onay bekleyenler: ${eksik.join("; ")}` }] : []), ...y.uyarilar]} />
      <Kart baslik="Bu parselde yapılabilecek bina">
        <Rakamlar
          liste={[
            ["Toplam brüt", fmt(y.toplam.brut, 0), "m²"],
            ["Paylaşılabilir net", fmt(y.paylasilan.net, 0), "m²"],
            ["Kat (zemin dahil)", y.enAzKat ? (y.enAzKat === y.enCokKat ? y.enAzKat : `${y.enAzKat}–${y.enCokKat}`) : "sığmıyor"],
          ]}
        />
        <Tablo>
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
        </Tablo>
        <Tablo>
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
          </Tablo>
        <Not>
          Brüt = emsal × {fmt(g.katsayilar.brutEmsal)}, net = brüt × {fmt(g.katsayilar.netBrut)}. Elimizdeki gerçek projelerin oranlarıyla paylaşılacak net {fmt(y.netAralik[0], 0)}–
          {fmt(y.netAralik[1], 0)} m² arasında kalır. Bodrum bu alanların dışındadır; daire sayısı belli olunca 3. aşamada hesaplanır.
        </Not>
      </Kart>

      {y.eskiHak && (
        <Kart baslik="Eski ruhsat hakkıyla karşılaştırma">
          <p>
            Eski binanın iskânlı alanı {fmt(y.eskiHak.brut, 0)} m² brüt, yeni plan {fmt(y.toplam.brut, 0)} m² brüt veriyor.{" "}
            {y.eskiHak.avantajli ? "Eski hak daha büyük: riskli yapı plan notuyla yapım imkânını belediyeye sorun." : "Yeni plan hakkı daha avantajlı."}
          </p>
          <Not>Program hesabı yeni plan hakkıyla yapar.</Not>
        </Kart>
      )}

      <Kart baslik="Kat sayısına göre kat alanı" aciklama="Emsalin tamamını kullanmak için her katta gereken alan ve o kat sayısında izin verilen en büyük kat.">
        <Tablo>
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
                  <td>{x.sigar ? <Rozet tur="iyi">Sığar</Rozet> : <Rozet tur="uyari">{x.oturum && x.oturum.genislik < 6 ? "Bina çok dar" : "Sığmaz"}</Rozet>}</td>
                </tr>
              ))}
            </tbody>
          </Tablo>
      </Kart>

      {son?.oturum && son.oturum.alan > 0 && (
        <Kart className="cizim" baslik={`Vaziyet, ${son.kat} kat için`}>
          <Vaziyet p={p} oturum={son.oturum} taban={y.tabanAlani} />
          <Not>Bahçeler kat sayısıyla büyür. Parsel dikdörtgen kabul edildi; kesin ölçü istikamet rölevesiyle belirlenir.</Not>
        </Kart>
      )}
    </>
  );
}

/** 2. aşama sonucu */
export function AsamaBina({ g, eksik, net }: { g: TeklifGirdisi; eksik: string[]; net: (b: MevcutBolum) => number }) {
  const m = g.mevcut;
  if (!m.length && !g.bina)
    return (
      <BosDurum ikon={Building2} baslik="Mevcut binanın kesiti burada oluşacak" aciklama="Binaya en yakın tipi seçin; giriş katını, üst katları ve varsa bodrumu ayrı ayrı düzeltin." />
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
      <Uyarilar l={[...eksik.map((metin) => ({ seviye: "hata" as const, metin: `Eksik: ${metin}` })), ...u]} />
      <Kart baslik="Mevcut bina" aciklama={g.bina && binaOzeti(g.bina)}>
        <Rakamlar
          liste={[
            ["Daire", daire.length],
            ["Dükkân", dukkan.length],
            ["Toplam net", fmt(top(m, net), 0), "m²"],
            ["Ortalama daire net", daire.length ? fmt(top(daire, net) / daire.length, 1) : "—", "m²"],
          ]}
        />
        {ruhsatsiz > 0 && <Not>Ruhsatsız {fmt(ruhsatsiz)} m² hesaba katılmadı.</Not>}
        <div className="cizimkap">
          <EskiKesit mevcut={m} bina={g.bina} net={net} />
        </div>
      </Kart>
    </>
  );
}

/** Eksi değer malikin müteahhide bıraktığı alanı ve aldığı parayı gösterir */
const isaretsizEksi = (x: number, d: number) => `${x < 0 ? "−" : ""}${fmt(Math.abs(x), d)}`;

/** 3. aşama sonucu */
export function AsamaPaylasim({ g, s, sec, children }: { g: TeklifGirdisi; s: TeklifSonucu; sec: (l: ArtanYolu[]) => void; children: React.ReactNode }) {
  const k = g.katsayilar;
  const netOf = (e: number) => e * k.brutEmsal * k.netBrut;
  const malikNet = netOf(s.malikToplam);
  const mutNet = netOf(s.muteahhitToplam);
  const d = s.eslesmeler.filter((e) => e.eski.kullanim === "daire");
  const eski = d.reduce((t, e) => t + e.eskiNet, 0);
  const yeni = d.reduce((t, e) => t + e.yeni.alan.net, 0);
  const satis = Math.abs(s.toplamAlinan.net) > 0.05;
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
      {(Math.abs(s.artan.ilk) > 2 || s.artan.kararBekleyen > 0) && <ArtanAlan g={g} s={s} sec={sec} />}
      <Kart baslik="Net alan paylaşımı">
        <div className="grid gap-3">
          <div className="flex h-2.5 gap-1" role="img" aria-label={`Malikler yüzde ${fmt(pay * 100, 1)}, müteahhit yüzde ${fmt(100 - pay * 100, 1)}`}>
            <span className="rounded-full bg-emerald-400" style={{ flexGrow: Math.max(pay, 0.01) }} />
            <span className="rounded-full bg-rose-300" style={{ flexGrow: Math.max(1 - pay, 0.01) }} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            {(
              [
                ["Kat malikleri", malikNet, pay, "bg-emerald-400"],
                ["Müteahhit", mutNet, 1 - pay, "bg-rose-300"],
              ] as const
            ).map(([ad, net, oran, renk]) => (
              <div key={ad}>
                <p className="flex items-center gap-2 text-[13px] text-slate-500">
                  <span className={`size-2 rounded-full ${renk}`} aria-hidden />
                  {ad}
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">%{fmt(oran * 100, 1)}</p>
                <p className="mt-0.5 text-sm text-slate-500 tabular-nums">{fmt(net, 0)} m² net</p>
              </div>
            ))}
          </div>
        </div>
        {satis && (
          <Not>
            Anlaşma oranı %{fmt(g.paylasim.malikOrani * 100, 1)}. {s.toplamAlinan.net > 0 ? <>Malikler {fmt(s.toplamAlinan.net, 1)} m² neti {tl(s.toplamBedel)} karşılığında satın alınca pay yukarıdaki orana çıkıyor.</> : <>Malikler {fmt(-s.toplamAlinan.net, 1)} m² neti {tl(-s.toplamBedel)} karşılığında müteahhide bırakınca pay yukarıdaki orana iniyor.</>}
          </Not>
        )}
        <Rakamlar
          liste={[
            ["Ortalama malik dairesi", fmt(s.malikDaire.net, 1), "m² net"],
            ["Dairelerde değişim", degisimYaz(yeni / eski - 1)],
            ["Yeni bina", <>Zemin + {enUst} {s.katlar.some((x) => x.ad === "Çatı") ? " + çatı" : ""}</>],
            ["Bağımsız bölüm", s.yeniBolumler.length],
          ]}
        />
        <Not>
          Bodrum ön tahmini: {s.gereksinim.otopark} araçlık otopark{s.gereksinim.siginak > 0 ? `, ${fmt(s.gereksinim.siginak, 0)} m² sığınak` : ""}, yaklaşık{" "}
          {fmt(s.gereksinim.bodrumAlani, 0)} m²{s.gereksinim.bodrumKat ? `, ${s.gereksinim.bodrumKat} bodrum kat` : ""}.
        </Not>
      </Kart>

      <Denetim l={s.kurallar} />

      <Kart baslik="Dağılım şeması">
        <div className="cizimkap">
          <Kesit s={s} eskiler />
          <Lejant />
        </div>
      </Kart>

      <Kart className="cizim" baslik="Yeni binanın kat planları">
        <KatPlanlari g={g} s={s} />
      </Kart>

      <Kart baslik="Her bölüm neye dönüşüyor">
        <Tablo>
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
                    {satis && <td className="r">{Math.abs(e.alinan.net) > 0.05 ? isaretsizEksi(e.alinan.net, 1) : "—"}</td>}
                    {satis && <td className="r">{Math.abs(e.bedel) > 1 ? isaretsizEksi(e.bedel, 0) : "—"}</td>}
                    {tip && <td className="r">{Math.abs(e.tipFarki) > 0.05 ? `${e.tipFarki > 0 ? "+" : "−"}${fmt(Math.abs(e.tipFarki), 1)}` : "—"}</td>}
                    {tip && <td className="r">{Math.abs(e.tipBedel) > 1 ? `${e.tipBedel > 0 ? "+" : "−"}${Math.abs(Math.round(e.tipBedel)).toLocaleString("tr-TR")}` : "—"}</td>}
                  </tr>
                );
              })}
            </tbody>
          </Tablo>
        {s.eslesmeler.some((e) => e.eskiNetTahmin) && <Not>* Brütten tahmin.</Not>}
        {tip && <Not>Tip farkı, dairelerin her katta üst üste gelmesi için ortak ölçüye yuvarlanmasından doğar; + işaretli malik öder, − işaretli malik alır; toplamı sıfırdır.</Not>}
      </Kart>

      <Kart baslik="Oranın sınanması">
        {!f && <Not>İnşaat maliyetini ve satış fiyatını girince müteahhidin kârı burada hesaplanır.</Not>}
        {f && (
          <>
            {enYuksek !== undefined ? (
              <p>
                %{fmt((g.maliyet?.hedefKar ?? 0) * 100, 0)} hedef kârla verilebilecek en yüksek malik payı <b>%{fmt(enYuksek * 100, 1)}</b>.
              </p>
            ) : (
              var_(g.maliyet?.hedefKar) && <p>Bu fiyat ve maliyetle hedef kâra %40 ve üstü hiçbir malik payında ulaşılamıyor.</p>
            )}
            <Tablo>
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
              </Tablo>
            <Tablo>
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
            </Tablo>
            <Not>KDV, vergi ve konum farkı dahil değildir.</Not>
          </>
        )}
      </Kart>
      {children}
    </>
  );
}

const var_ = (x: number | undefined) => x !== undefined && Number.isFinite(x);
