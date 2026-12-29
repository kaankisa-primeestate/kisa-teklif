"use client";

import { useEffect, useMemo, useState } from "react";
import { alternatifler, eskiNetOf, fmt, hesapla, mevcutUret, onerilenKattaDaire, yapiHesabi } from "@/engine/hesap";
import { bosGirdi, eksik1, eksik2, eksik3, eksikDosya } from "@/engine/bos";
import type { ImarOkuma } from "@/engine/imarOku";
import type { AlanKaynagi, Dagitim, MevcutBolum, Parsel, Serefiye, TeklifGirdisi } from "@/engine/types";
import { Metin, Onay, Sayi, var_, type Kontrol } from "./Alanlar";
import { AsamaBina, AsamaPaylasim, AsamaYapi, Bekliyor } from "./Asamalar";
import ImarYukle from "./ImarYukle";
import Alternatifler from "./Alternatifler";
import TeklifDosyasi from "./TeklifDosyasi";

const SEREFIYE: Serefiye = { acik: false, zemin: 0.9, katArtisi: 0.01, on: 1.05, arka: 0.95 };
const ANAHTAR = "kisa-teklif:girdi:v2";

const ASAMALAR = [
  ["İmar ve yapı", "İmar belgesinden net ve brüt alan"],
  ["Mevcut bina", "Bağımsız bölümlerin dökümü"],
  ["Paylaşım ve yeni bina", "Oran, dağılım şeması ve çizim"],
  ["Teklif dosyası", "Şartlar ve PDF"],
] as const;
const ADIM = "kisa-teklif:adim";

type Yol = (g: TeklifGirdisi) => TeklifGirdisi;

export default function Uygulama() {
  const [g, setG] = useState<TeklifGirdisi>(() => {
    try {
      localStorage.removeItem("kisa-teklif:girdi:v1"); // ilk sürümün örnek verisi
      const k = localStorage.getItem(ANAHTAR);
      // JSON'da NaN null olur; boş sayı alanlarını geri NaN yap
      if (k) return JSON.parse(k, (_, v) => (v === null ? NaN : v)) as TeklifGirdisi;
    } catch {}
    return bosGirdi();
  });
  const [uret, setUret] = useState({ zeminDukkan: NaN, dukkanBrut: NaN, zeminDaire: NaN, ustKat: NaN, kattaDaire: NaN, daireBrut: NaN });
  const [sifirla, setSifirla] = useState(false);
  const [adim, setAdimHam] = useState(() => {
    try {
      const a = Number(sessionStorage.getItem(ADIM));
      return a >= 0 && a <= 3 ? a : 0;
    } catch {
      return 0;
    }
  });
  const setAdim = (a: number) => {
    setAdimHam(a);
    window.scrollTo(0, 0);
    try {
      sessionStorage.setItem(ADIM, String(a));
    } catch {}
  };

  useEffect(() => {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(g));
    } catch {}
  }, [g]);

  const eksik = useMemo(() => [eksik1(g), eksik2(g), eksik3(g), eksikDosya(g)], [g]);
  const hesapHazir = !eksik[0].length && !eksik[1].length && !eksik[2].length;
  // Katta daire sayısı boşsa programın önerisi kullanılır
  const oneri = useMemo(() => (hesapHazir ? onerilenKattaDaire(g) : undefined), [g, hesapHazir]);
  const h = useMemo<TeklifGirdisi>(() => (oneri && !(g.kurgu.kattaDaire > 0) ? { ...g, kurgu: { ...g.kurgu, kattaDaire: oneri } } : g), [g, oneri]);
  const s = useMemo(() => (hesapHazir ? hesapla(h) : null), [h, hesapHazir]);
  // İşaretli alanlar onay beklerken de sayılar tamamsa yapı hesabı gösterilir
  const yapi = useMemo(() => (eksik1({ ...g, kontrol: {} }).length ? null : yapiHesabi(g)), [g]);
  const secenekler = useMemo(() => (s ? alternatifler(h) : []), [h, s]);
  const up = (f: Yol) => setG((x) => f(x));
  const isaretsiz = (kontrol: TeklifGirdisi["kontrol"], k: keyof Parsel) => {
    const yeni = { ...(kontrol ?? {}) };
    delete yeni[k];
    return yeni;
  };
  // Kullanıcı bir imar alanını değiştirince o alanın kontrol işareti kalkar
  const P = <K extends keyof TeklifGirdisi["parsel"]>(k: K) => (v: TeklifGirdisi["parsel"][K]) =>
    up((x) => ({ ...x, parsel: { ...x.parsel, [k]: v }, kontrol: isaretsiz(x.kontrol, k) }));
  const kt = (k: keyof Parsel): Kontrol | undefined => {
    const v = g.kontrol?.[k];
    return v ? { ...v, onayla: () => up((x) => ({ ...x, kontrol: isaretsiz(x.kontrol, k) })) } : undefined;
  };
  /** İmar belgesinden okunanları forma yazar; emin olunamayan ve okunamayan alanları işaretler. */
  const imarAktar = (o: ImarOkuma) =>
    up((x) => {
      const kontrol = { ...(x.kontrol ?? {}) };
      for (const b of o.bulunan) {
        const k = b.alan as keyof Parsel;
        if (!(k in o.parsel)) continue;
        if (b.guven === "belirsiz") kontrol[k] = { durum: "belirsiz", adaylar: b.adaylar };
        else delete kontrol[k];
      }
      for (const k of o.okunamayan) {
        const v = x.parsel[k];
        const bos = v === undefined || v === "" || (typeof v === "number" && !Number.isFinite(v));
        if (bos) kontrol[k] = { durum: "okunamadi" };
      }
      return { ...x, parsel: { ...x.parsel, ...o.parsel }, kontrol };
    });
  const K = <K extends keyof TeklifGirdisi["kurgu"]>(k: K) => (v: TeklifGirdisi["kurgu"][K]) => up((x) => ({ ...x, kurgu: { ...x.kurgu, [k]: v } }));
  const Y = <K extends keyof TeklifGirdisi["paylasim"]>(k: K) => (v: TeklifGirdisi["paylasim"][K]) => up((x) => ({ ...x, paylasim: { ...x.paylasim, [k]: v } }));
  const T = <K extends keyof TeklifGirdisi["ticari"]>(k: K) => (v: TeklifGirdisi["ticari"][K]) => up((x) => ({ ...x, ticari: { ...x.ticari, [k]: v } }));
  const L = (k: keyof NonNullable<TeklifGirdisi["maliyet"]>) => (v: number | undefined) => up((x) => ({ ...x, maliyet: { ...x.maliyet, [k]: v } }));
  const F = <K extends keyof TeklifGirdisi["firma"]>(k: K) => (v: TeklifGirdisi["firma"][K]) => up((x) => ({ ...x, firma: { ...x.firma, [k]: v } }));
  const C = <K extends keyof TeklifGirdisi["katsayilar"]>(k: K) => (v: TeklifGirdisi["katsayilar"][K]) => up((x) => ({ ...x, katsayilar: { ...x.katsayilar, [k]: v } }));
  const n = (v: number | undefined, d = NaN) => v ?? d;
  const sayi = (x: number) => (var_(x) ? x : 0);
  const yuzde = (x: number | undefined) => (var_(x) ? Math.round(x * 1000) / 10 : undefined);
  const uretToplam = sayi(uret.zeminDukkan) + sayi(uret.zeminDaire) + sayi(uret.ustKat) * sayi(uret.kattaDaire);
  const uretHazir = uretToplam > 0 && (!sayi(uret.zeminDukkan) || sayi(uret.dukkanBrut) > 0) && sayi(uret.daireBrut) > 0 && (!sayi(uret.ustKat) || sayi(uret.kattaDaire) > 0);
  const bolum = (i: number, d: Partial<MevcutBolum>) => up((x) => ({ ...x, mevcut: x.mevcut.map((b, j) => (j === i ? { ...b, ...d } : b)) }));
  const ser = g.paylasim.serefiye;
  const hatalar = s ? s.uyarilar.filter((u) => u.seviye === "hata") : [];

  const ileri = (a: number, ad: string) => (
    <button onClick={() => setAdim(a)} disabled={eksik.slice(0, a).some((x) => x.length)}>
      {ad}
    </button>
  );
  const sonNo = g.mevcut.reduce((m, b) => Math.max(m, b.no || 0), 0);
  const mutPay = var_(g.paylasim.malikOrani) ? 1 - g.paylasim.malikOrani : undefined;
  const hedefTur = g.paylasim.hedefNet !== undefined ? "net" : g.paylasim.hedefEskiOran !== undefined ? "eski" : "yok";

  return (
    <>
      <header className="ust ekran">
        <div className="ustsatir">
          <h1>Kat karşılığı teklif</h1>
          <div className="dugmeler">
            {sifirla ? (
              <>
                <button className="tehlike" onClick={() => { setG(bosGirdi()); setSifirla(false); setAdim(0); }}>
                  Evet, her şeyi sil
                </button>
                <button className="ikincil" onClick={() => setSifirla(false)}>
                  Vazgeç
                </button>
              </>
            ) : (
              <button className="ikincil" onClick={() => setSifirla(true)}>
                Yeni teklif
              </button>
            )}
          </div>
        </div>
        <nav className="asamalar" aria-label="Aşamalar">
          {ASAMALAR.map(([ad, alt], i) => (
            <button key={ad} className={adim === i ? "secili" : ""} aria-current={adim === i ? "step" : undefined} onClick={() => setAdim(i)}>
              <b>{i < 3 ? `${i + 1}. ${ad}` : ad}</b>
              <small>{eksik[i].length ? `${eksik[i].length} eksik` : alt}</small>
            </button>
          ))}
        </nav>
      </header>

      <div className={adim === 1 ? "duzen genis" : "duzen"}>
        <aside className="form ekran">
          {adim === 0 && (
            <>
              <fieldset>
                <legend>Parsel ve imar</legend>
          <ImarYukle parsel={g.parsel} uygula={imarAktar} />
          <div className="iki">
            <Metin ad="İl" deger={g.parsel.il} kontrol={kt("il")} set={P("il")} zorunlu />
            <Metin ad="İlçe" deger={g.parsel.ilce} kontrol={kt("ilce")} set={P("ilce")} zorunlu />
            <Metin ad="Mahalle" deger={g.parsel.mahalle} kontrol={kt("mahalle")} set={P("mahalle")} zorunlu />
            <Metin ad="Sokak" deger={g.parsel.sokak} kontrol={kt("sokak")} set={P("sokak")} />
            <Metin ad="Ada" deger={g.parsel.ada} kontrol={kt("ada")} set={P("ada")} zorunlu />
            <Metin ad="Parsel" deger={g.parsel.parsel} kontrol={kt("parsel")} set={P("parsel")} zorunlu />
            <Metin ad="Pafta" deger={g.parsel.pafta} kontrol={kt("pafta")} set={P("pafta")} />
            <Metin ad="Nizam" deger={g.parsel.nizam} kontrol={kt("nizam")} set={P("nizam")} />
            <Sayi ad="Tapu alanı" birim="m²" deger={g.parsel.tapuAlani} kontrol={kt("tapuAlani")} set={(v) => P("tapuAlani")(n(v))} zorunlu />
            <Sayi ad="Hisse oranı" birim="0–1" deger={g.parsel.hisse} kontrol={kt("hisse")} set={(v) => P("hisse")(n(v, 1))} />
            <Sayi ad="Yola terk" birim="m²" deger={g.parsel.terk} kontrol={kt("terk")} set={(v) => P("terk")(n(v, 0))} />
            <Sayi ad="TAKS" deger={g.parsel.taks} kontrol={kt("taks")} set={(v) => P("taks")(n(v))} zorunlu />
            <Sayi ad="KAKS" birim="planda yoksa 0" deger={g.parsel.kaks} kontrol={kt("kaks")} set={(v) => P("kaks")(n(v))} zorunlu />
            <Sayi ad="Yençok" birim="kat" adim="1" deger={g.parsel.yencok} kontrol={kt("yencok")} set={(v) => P("yencok")(n(v))} zorunlu />
            <Sayi ad="Ön bahçe" birim="m" deger={g.parsel.cekmeOn} kontrol={kt("cekmeOn")} set={P("cekmeOn")} />
            <Sayi ad="Yan bahçe" birim="m" deger={g.parsel.cekmeYan} kontrol={kt("cekmeYan")} set={P("cekmeYan")} />
            <Sayi ad="Arka bahçe" birim="m" deger={g.parsel.cekmeArka} kontrol={kt("cekmeArka")} set={P("cekmeArka")} />
            <Sayi ad="Parsel cephesi" birim="m" deger={g.parsel.en} set={P("en")} />
            <Sayi ad="Parsel derinliği" birim="m" deger={g.parsel.boy} set={P("boy")} />
            <Sayi ad="Eski ruhsat iskân alanı" birim="m²" deger={g.parsel.mevcutIskan} set={P("mevcutIskan")} />
          </div>
              </fieldset>
              <fieldset>
                <legend>Alan katsayıları</legend>
                <p className="soluk">Ön çalışma kabulleri. Avan projede ölçülen değerler varsa onları yazın.</p>
                <div className="iki">
                  <Sayi ad="Brüt / emsal" deger={g.katsayilar.brutEmsal} set={(v) => C("brutEmsal")(n(v, 1.3))} />
                  <Sayi ad="Net / brüt" deger={g.katsayilar.netBrut} set={(v) => C("netBrut")(n(v, 0.8))} />
                  <Sayi ad="Giriş holü emsal" birim="m²" deger={g.kurgu.girisEmsal} set={K("girisEmsal")} />
                  <Sayi ad="Merdiven kulesi emsal" birim="m²" deger={g.kurgu.kuleEmsal} set={K("kuleEmsal")} />
                </div>
              </fieldset>
              {ileri(1, "2. aşamaya geç")}
            </>
          )}

          {adim === 1 && (
            <>
              <fieldset>
                <legend>Hızlı giriş</legend>
          <p className="soluk">Eşit daireli binayı hızlıca oluşturun, sonra tabloda düzeltin.</p>
          <div className="iki">
            <Sayi ad="Zemin dükkân" adim="1" deger={uret.zeminDukkan} set={(v) => setUret({ ...uret, zeminDukkan: n(v) })} />
            <Sayi ad="Dükkân brüt" birim="m²" deger={uret.dukkanBrut} set={(v) => setUret({ ...uret, dukkanBrut: n(v) })} />
            <Sayi ad="Zemin daire" adim="1" deger={uret.zeminDaire} set={(v) => setUret({ ...uret, zeminDaire: n(v) })} />
            <Sayi ad="Üst kat sayısı" adim="1" deger={uret.ustKat} set={(v) => setUret({ ...uret, ustKat: n(v) })} />
            <Sayi ad="Katta daire" adim="1" deger={uret.kattaDaire} set={(v) => setUret({ ...uret, kattaDaire: n(v) })} />
            <Sayi ad="Daire brüt" birim="m²" deger={uret.daireBrut} set={(v) => setUret({ ...uret, daireBrut: n(v) })} />
          </div>
          <button
            className="ikincil"
            disabled={!uretHazir}
            onClick={() =>
              up((x) => ({
                ...x,
                mevcut: mevcutUret({ zeminDukkan: sayi(uret.zeminDukkan), dukkanBrut: sayi(uret.dukkanBrut), zeminDaire: sayi(uret.zeminDaire), ustKat: sayi(uret.ustKat), kattaDaire: sayi(uret.kattaDaire) || 1, daireBrut: sayi(uret.daireBrut) }),
              }))
            }
          >
            {uretHazir ? `Listeyi oluştur (${uretToplam} bölüm)` : "Listeyi oluştur"}
          </button>
              </fieldset>
              <fieldset>
                <legend>Bağımsız bölümler</legend>
                <label className="alan">
                  <span>Net alanların kaynağı</span>
                  <select value={g.alanKaynagi ?? "beyan"} onChange={(e) => up((x) => ({ ...x, alanKaynagi: e.target.value as AlanKaynagi }))}>
                    <option value="proje">Belediye arşivindeki onaylı proje</option>
                    <option value="roleve">Yerinde ölçü (röleve)</option>
                    <option value="beyan">Malik beyanı ya da tahmin</option>
                  </select>
                </label>
                <p className="soluk">Net alan: duvarlar arası, balkon ve ruhsatsız kapatma hariç. Boş bırakılırsa brüt × {fmt(g.katsayilar.netBrut)} ile tahmin edilir. Kat: zemin 0, bodrum −1.</p>
                <div className="kaydir uzun">
                  <table className="liste">
                    <thead>
                      <tr>
                        <th>BB</th>
                        <th>Kullanım</th>
                        <th>Kat</th>
                        <th>Cephe</th>
                        <th>Oda</th>
                        <th>Brüt m²</th>
                        <th>Net m²</th>
                        <th>Arsa payı</th>
                        <th>Ruhsatsız m²</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.mevcut.map((b, i) => (
                        <tr key={i}>
                          <td>
                            <input aria-label="Bölüm no" type="number" step="1" value={var_(b.no) ? b.no : ""} onChange={(e) => bolum(i, { no: e.target.value === "" ? NaN : Number(e.target.value) })} />
                          </td>
                          <td>
                            <select aria-label="Kullanım" value={b.kullanim} onChange={(e) => bolum(i, { kullanim: e.target.value as MevcutBolum["kullanim"] })}>
                              <option value="daire">Daire</option>
                              <option value="dukkan">Dükkân</option>
                            </select>
                          </td>
                          <td>
                            <input aria-label="Kat" type="number" step="1" value={var_(b.kat) ? b.kat : ""} onChange={(e) => bolum(i, { kat: e.target.value === "" ? NaN : Number(e.target.value) })} />
                          </td>
                          <td>
                            <select aria-label="Cephe" value={b.cephe} onChange={(e) => bolum(i, { cephe: e.target.value as MevcutBolum["cephe"] })}>
                              <option value="on">Ön</option>
                              <option value="arka">Arka</option>
                            </select>
                          </td>
                          <td>
                            <input aria-label="Oda" type="text" value={b.oda ?? ""} onChange={(e) => bolum(i, { oda: e.target.value })} />
                          </td>
                          {(["brut", "net", "arsaPayi", "ruhsatsiz"] as const).map((k) => (
                            <td key={k}>
                              <input
                                aria-label={{ brut: "Brüt m²", net: "Net m²", arsaPayi: "Arsa payı", ruhsatsiz: "Ruhsatsız m²" }[k]}
                                type="number"
                                step="any"
                                value={var_(b[k]) && b[k] !== 0 ? b[k] : ""}
                                onChange={(e) => bolum(i, { [k]: e.target.value === "" ? (k === "brut" ? 0 : undefined) : Number(e.target.value) })}
                              />
                            </td>
                          ))}
                          <td>
                            <button className="ikincil kucuk" aria-label={`BB ${b.no} sil`} onClick={() => up((x) => ({ ...x, mevcut: x.mevcut.filter((_, j) => j !== i) }))}>
                              Sil
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button className="ikincil" onClick={() => up((x) => ({ ...x, mevcut: [...x.mevcut, { ...(x.mevcut.at(-1) ?? { kullanim: "daire", kat: 1, cephe: "on", brut: 0 }), no: sonNo + 1 }] }))}>
                  Bölüm ekle
                </button>
              </fieldset>
              {ileri(2, "3. aşamaya geç")}
            </>
          )}

          {adim === 2 && (
            <>
              <fieldset>
                <legend>Paylaşım oranı</legend>
                <div className="iki">
                  <Sayi ad="Kat malikleri" birim="%" deger={yuzde(g.paylasim.malikOrani)} set={(v) => Y("malikOrani")(n(v) / 100)} zorunlu />
                  <Sayi ad="Müteahhit" birim="%" deger={yuzde(mutPay)} set={(v) => Y("malikOrani")(1 - n(v) / 100)} />
                </div>
                <label className="alan">
                  <span>Malikler arasında dağıtım</span>
                  <select value={g.paylasim.dagitim ?? "esit"} onChange={(e) => Y("dagitim")(e.target.value as Dagitim)}>
                    <option value="eskiM2">Eski net alan oranında (herkes aynı yüzdede)</option>
                    <option value="arsaPayi">Arsa payı oranında</option>
                    <option value="esit">Eşit</option>
                  </select>
                </label>
                <Onay ad="Benzer daireleri en çok 3 tipte topla" deger={!!g.paylasim.tipleme} set={Y("tipleme")} />
                <Sayi ad="Küçülme sınırı" birim="%, aşan daireler uyarılır" deger={yuzde(g.paylasim.kuculmeSiniri)} set={(v) => Y("kuculmeSiniri")(v === undefined ? undefined : v / 100)} />
              </fieldset>
              <fieldset>
                <legend>Malike m² satışı</legend>
                <label className="alan">
                  <span>Malikin seçeneği</span>
                  <select
                    value={hedefTur}
                    onChange={(e) => {
                      const v = e.target.value;
                      up((x) => ({ ...x, paylasim: { ...x.paylasim, hedefNet: v === "net" ? NaN : undefined, hedefEskiOran: v === "eski" ? 1 : undefined } }));
                    }}
                  >
                    <option value="yok">Hakkı kadar alır, satış yok</option>
                    <option value="eski">Eski alanına tamamlar</option>
                    <option value="net">Belirli bir net alana çıkar</option>
                  </select>
                </label>
                <div className="iki">
                  {hedefTur === "eski" && <Sayi ad="Eski netin" birim="%" deger={yuzde(g.paylasim.hedefEskiOran)} set={(v) => Y("hedefEskiOran")(n(v) / 100)} />}
                  {hedefTur === "net" && <Sayi ad="Hedef daire net" birim="m²" deger={g.paylasim.hedefNet} set={(v) => Y("hedefNet")(n(v))} />}
                  <Sayi ad="m² satış fiyatı" birim="TL/net m²" adim="1000" deger={g.paylasim.m2FiyatNet} set={Y("m2FiyatNet")} zorunlu={hedefTur !== "yok"} />
                </div>
              </fieldset>
              <fieldset>
                <legend>Yeni bina</legend>
                <div className="iki">
                  <Sayi ad="Malik katında daire" birim={oneri ? `boşsa ${oneri}` : "boşsa önerilir"} adim="1" deger={g.kurgu.kattaDaire} set={(v) => K("kattaDaire")(v === undefined ? NaN : Math.max(1, Math.round(v)))} />
                  <Sayi ad="Müteahhit katında daire" birim="boşsa aynı" adim="1" deger={g.kurgu.muteahhitKattaDaire} set={(v) => K("muteahhitKattaDaire")(v === undefined ? undefined : Math.max(1, Math.round(v)))} />
                  <Sayi ad="Malik dükkânı emsal" birim="m², boşsa eski alanı" deger={g.kurgu.malikDukkanEmsal} set={(v) => K("malikDukkanEmsal")(n(v))} />
                  <Sayi ad="Çatı katı emsal" birim="m²/daire" deger={g.kurgu.catiAlani} set={(v) => K("catiAlani")(n(v))} />
                </div>
                <Onay ad="En üst müteahhit katı çatı dubleksi olsun" deger={g.kurgu.catiDubleks} set={K("catiDubleks")} />
                <Onay ad="Artan emsal önce zeminde kullanılsın" deger={g.kurgu.zeminArtaniDukkan} set={K("zeminArtaniDukkan")} />
                <Onay ad="Zeminde ticaret mümkün (değilse artan alan daire olur)" deger={g.kurgu.zeminTicaret !== false} set={K("zeminTicaret")} />
          <Onay ad="Şerefiye farkını hesapla (kat ve cephe)" deger={!!ser?.acik} set={(v) => Y("serefiye")({ ...SEREFIYE, ...ser, acik: v })} />
          {ser?.acik && (
            <div className="iki">
              <Sayi ad="Zemin daire katsayısı" deger={ser.zemin} set={(v) => Y("serefiye")({ ...ser, zemin: n(v, 1) })} />
              <Sayi ad="Kat başına artış" birim="%" deger={Math.round(ser.katArtisi * 1000) / 10} set={(v) => Y("serefiye")({ ...ser, katArtisi: n(v) / 100 })} />
              <Sayi ad="Ön cephe katsayısı" deger={ser.on} set={(v) => Y("serefiye")({ ...ser, on: n(v, 1) })} />
              <Sayi ad="Arka cephe katsayısı" deger={ser.arka} set={(v) => Y("serefiye")({ ...ser, arka: n(v, 1) })} />
              <Sayi ad="Birim değer" birim="TL/net m², boşsa satış fiyatı" adim="1000" deger={ser.birimDeger} set={(v) => Y("serefiye")({ ...ser, birimDeger: v })} />
            </div>
          )}
              </fieldset>
              <fieldset>
                <legend>Oranın sınanması</legend>
                <p className="soluk">Müteahhit tarafının hesabıdır, teklif dosyasına girmez.</p>
                <div className="iki">
                  <Sayi ad="İnşaat maliyeti" birim="TL/brüt m²" adim="1000" deger={g.maliyet?.brutM2} set={L("brutM2")} />
                  <Sayi ad="Diğer giderler" birim="% maliyet" deger={yuzde(g.maliyet?.digerOran)} set={(v) => L("digerOran")(v === undefined ? undefined : v / 100)} />
                  <Sayi ad="Konut satış" birim="TL/net m², boşsa m² satış fiyatı" adim="1000" deger={g.satis?.konutNet} set={(v) => up((x) => ({ ...x, satis: { ...x.satis, konutNet: v } }))} />
                  <Sayi ad="Dükkân satış" birim="TL/net m², boşsa konutla aynı" adim="1000" deger={g.satis?.dukkanNet} set={(v) => up((x) => ({ ...x, satis: { ...x.satis, dukkanNet: v } }))} />
                  <Sayi ad="İnşaat süresi" birim="ay" adim="1" deger={g.ticari.sureAy} set={(v) => T("sureAy")(n(v))} />
                  <Sayi ad="Aylık kira" birim="TL/bölüm" adim="1000" deger={g.ticari.kiraAylik} set={(v) => T("kiraAylik")(n(v))} />
                  <Sayi ad="Taşınma" birim="TL/bölüm" adim="1000" deger={g.ticari.tasinma} set={(v) => T("tasinma")(n(v))} />
                  <Sayi ad="Hedef kâr" birim="% ciro" deger={yuzde(g.maliyet?.hedefKar)} set={(v) => L("hedefKar")(v === undefined ? undefined : v / 100)} />
                </div>
              </fieldset>
              {ileri(3, "Teklif dosyasına geç")}
            </>
          )}

          {adim === 3 && (
            <>
              <button onClick={() => window.print()} disabled={!s || eksik[3].length > 0 || hatalar.length > 0}>
                PDF olarak kaydet
              </button>
              <fieldset>
                <legend>Şartlar</legend>
                <div className="iki">
                  <Sayi ad="İnşaat süresi" birim="ay" adim="1" deger={g.ticari.sureAy} set={(v) => T("sureAy")(n(v))} zorunlu />
                  <Sayi ad="Aylık kira" birim="TL" adim="1000" deger={g.ticari.kiraAylik} set={(v) => T("kiraAylik")(n(v))} zorunlu />
                  <Sayi ad="Taşınma" birim="TL" adim="1000" deger={g.ticari.tasinma} set={(v) => T("tasinma")(n(v))} zorunlu />
                  <Sayi ad="Teminat mektubu" birim="TL" adim="1000000" deger={g.ticari.teminatMektubu} set={(v) => T("teminatMektubu")(n(v))} zorunlu />
                  <Sayi ad="İpotek" birim="TL" adim="1000000" deger={g.ticari.ipotek} set={(v) => T("ipotek")(n(v))} />
                </div>
                <Metin ad="Gecikme cezası" deger={g.ticari.gecikme} set={T("gecikme")} />
                <Onay ad="Yarısı Bizden kampanyasına başvurulacak" deger={g.ticari.yarisiBizden} set={T("yarisiBizden")} />
              </fieldset>
              <fieldset>
                <legend>Firma</legend>
                <div className="iki">
                  <Metin ad="Unvan" deger={g.firma.unvan} set={F("unvan")} zorunlu />
                  <Metin ad="Yetkili" deger={g.firma.yetkili} set={F("yetkili")} />
                  <Metin ad="Telefon" deger={g.firma.telefon} set={F("telefon")} />
                  <Metin ad="Teklif tarihi" deger={g.tarih} set={(v) => up((x) => ({ ...x, tarih: v }))} />
                </div>
              </fieldset>
            </>
          )}
          <p className="soluk">Bilgiler yalnızca bu tarayıcıda saklanır.</p>
        </aside>

        <main className="onizleme">
          {adim === 0 && <AsamaYapi g={g} y={yapi} eksik={eksik[0]} />}
          {adim === 1 && <AsamaBina g={g} eksik={eksik[1]} net={(b) => eskiNetOf(b, g.katsayilar)} />}
          {adim >= 2 && !s && <Bekliyor eksik={eksik} git={setAdim} adlar={ASAMALAR.map((a) => a[0])} son={3} />}
          {adim === 2 && s && (
            <AsamaPaylasim g={h} s={s}>
              <Alternatifler
                liste={secenekler}
                varsayilan={g.satis?.konutNet || g.paylasim.m2FiyatNet}
                sec={(a) => up((x) => ({ ...x, kurgu: { ...x.kurgu, kattaDaire: a.kattaDaire, muteahhitKattaDaire: a.muteahhitKattaDaire, catiDubleks: a.catiDubleks } }))}
              />
            </AsamaPaylasim>
          )}
          {adim === 3 && s && eksik[3].length > 0 && <Bekliyor eksik={eksik} git={setAdim} adlar={ASAMALAR.map((a) => a[0])} son={4} />}
          {adim === 3 && s && hatalar.length > 0 && (
            <ul className="uyarilar ekran">
              {hatalar.map((u, i) => (
                <li key={i} className="hata">
                  {u.metin}
                </li>
              ))}
            </ul>
          )}
          {adim === 3 && s && eksik[3].length === 0 && <TeklifDosyasi g={h} s={s} />}
        </main>
      </div>
    </>
  );
}
