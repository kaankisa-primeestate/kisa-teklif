"use client";

import { useEffect, useMemo, useState } from "react";
import { alternatifler, fmt, hesapla, mevcutUret } from "@/engine/hesap";
import { bosGirdi, eksikler } from "@/engine/bos";
import { imarHesabi } from "@/engine/hesap";
import type { ImarOkuma } from "@/engine/imarOku";
import type { Dagitim, KontrolIsareti, MevcutBolum, Parsel, Serefiye, TeklifGirdisi } from "@/engine/types";
import ImarYukle from "./ImarYukle";
import Alternatifler from "./Alternatifler";
import TeklifDosyasi from "./TeklifDosyasi";

const SEREFIYE: Serefiye = { acik: false, zemin: 0.9, katArtisi: 0.01, on: 1.05, arka: 0.95 };
const ANAHTAR = "kisa-teklif:girdi:v2";
const var_ = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);

type Yol = (g: TeklifGirdisi) => TeklifGirdisi;

type Kontrol = KontrolIsareti & { onayla: () => void };

/** Belgeden okunamayan ya da emin olunamayan alanın altındaki uyarı satırı */
function KontrolSatiri({ k }: { k?: Kontrol }) {
  if (!k) return null;
  return k.durum === "belirsiz" ? (
    <span className="ks belirsiz">
      ? Kontrol edin{k.adaylar && k.adaylar.length > 1 ? `: okumalar ${k.adaylar.join(" / ")}` : ": tek okumada bulundu"}
      <button type="button" onClick={(e) => { e.preventDefault(); k.onayla(); }}>
        Doğru
      </button>
    </span>
  ) : (
    <span className="ks okunamadi">✕ Belgeden okunamadı, elle girin</span>
  );
}

function Sayi({ ad, deger, set, adim = "any", zorunlu, birim, kontrol }: { ad: string; deger: number | undefined; set: (v: number | undefined) => void; adim?: string; zorunlu?: boolean; birim?: string; kontrol?: Kontrol }) {
  return (
    <label className={`alan${kontrol ? ` k-${kontrol.durum}` : ""}`}>
      <span>
        {ad}
        {zorunlu && <em> *</em>}
        {birim && <small> ({birim})</small>}
      </span>
      <input type="number" step={adim} value={var_(deger) ? deger : ""} onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))} />
      <KontrolSatiri k={kontrol} />
    </label>
  );
}

function Metin({ ad, deger, set, zorunlu, kontrol }: { ad: string; deger: string | undefined; set: (v: string) => void; zorunlu?: boolean; kontrol?: Kontrol }) {
  return (
    <label className={`alan${kontrol ? ` k-${kontrol.durum}` : ""}`}>
      <span>
        {ad}
        {zorunlu && <em> *</em>}
      </span>
      <input type="text" value={deger ?? ""} onChange={(e) => set(e.target.value)} />
      <KontrolSatiri k={kontrol} />
    </label>
  );
}

function Onay({ ad, deger, set }: { ad: string; deger: boolean; set: (v: boolean) => void }) {
  return (
    <label className="onay">
      <input type="checkbox" checked={deger} onChange={(e) => set(e.target.checked)} />
      {ad}
    </label>
  );
}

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

  useEffect(() => {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(g));
    } catch {}
  }, [g]);

  const eksik = useMemo(() => eksikler(g), [g]);
  const s = useMemo(() => (eksik.length ? null : hesapla(g)), [g, eksik]);
  const secenekler = useMemo(() => (s ? alternatifler(g) : []), [g, s]);
  const imar = imarHesabi(g.parsel);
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
  const F = <K extends keyof TeklifGirdisi["firma"]>(k: K) => (v: TeklifGirdisi["firma"][K]) => up((x) => ({ ...x, firma: { ...x.firma, [k]: v } }));
  const C = <K extends keyof TeklifGirdisi["katsayilar"]>(k: K) => (v: TeklifGirdisi["katsayilar"][K]) => up((x) => ({ ...x, katsayilar: { ...x.katsayilar, [k]: v } }));
  const n = (v: number | undefined, d = NaN) => v ?? d;
  const sayi = (x: number) => (var_(x) ? x : 0);
  const uretToplam = sayi(uret.zeminDukkan) + sayi(uret.zeminDaire) + sayi(uret.ustKat) * sayi(uret.kattaDaire);
  const uretHazir = uretToplam > 0 && (!sayi(uret.zeminDukkan) || sayi(uret.dukkanBrut) > 0) && sayi(uret.daireBrut) > 0 && (!sayi(uret.ustKat) || sayi(uret.kattaDaire) > 0);
  const bolum = (i: number, d: Partial<MevcutBolum>) => up((x) => ({ ...x, mevcut: x.mevcut.map((b, j) => (j === i ? { ...b, ...d } : b)) }));
  const ser = g.paylasim.serefiye;
  const hatalar = s ? s.uyarilar.filter((u) => u.seviye === "hata") : [];

  return (
    <div className="duzen">
      <aside className="form ekran">
        <header>
          <h1>Ön teklif</h1>
          <p className="soluk">Bilgiler yalnızca bu tarayıcıda saklanır.</p>
          <div className="dugmeler">
            <button onClick={() => window.print()} disabled={!s || hatalar.length > 0}>
              PDF olarak kaydet
            </button>
            {sifirla ? (
              <>
                <button className="tehlike" onClick={() => { setG(bosGirdi()); setSifirla(false); }}>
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
        </header>

        <fieldset>
          <legend>1 · Parsel ve imar</legend>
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
          {var_(imar.tabanAlani) && var_(imar.emsalHakki) && (
            <p className="sonuc">
              Taban alanı {fmt(imar.tabanAlani)} m² · emsal hakkı {fmt(imar.emsalHakki)} m²
              {s?.oturum && (
                <>
                  <br />
                  Çekmelerden sonra {fmt(s.oturum.genislik)} × {fmt(s.oturum.derinlik)} m = {fmt(s.oturum.alan)} m² oturum (yan {fmt(s.oturum.yan)}, arka {fmt(s.oturum.arka)} m; dikdörtgen parsel kabulü)
                </>
              )}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>2 · Mevcut bina</legend>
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
          {g.mevcut.length === 0 && <p className="soluk">Henüz bölüm yok. Yukarıdaki alanları doldurup listeyi oluşturun.</p>}
          <div className="kaydir">
            <table className="liste">
              <thead>
                <tr>
                  <th>BB</th>
                  <th>Kullanım</th>
                  <th>Kat</th>
                  <th>Cephe</th>
                  <th>Brüt m²</th>
                  <th>Net m²</th>
                  <th>Arsa payı</th>
                </tr>
              </thead>
              <tbody>
                {g.mevcut.map((b, i) => (
                  <tr key={b.no}>
                    <td>{b.no}</td>
                    <td>
                      <select value={b.kullanim} onChange={(e) => bolum(i, { kullanim: e.target.value as MevcutBolum["kullanim"] })}>
                        <option value="daire">Daire</option>
                        <option value="dukkan">Dükkân</option>
                      </select>
                    </td>
                    <td>
                      <input type="number" step="1" value={b.kat} onChange={(e) => bolum(i, { kat: Number(e.target.value) })} />
                    </td>
                    <td>
                      <select value={b.cephe} onChange={(e) => bolum(i, { cephe: e.target.value as MevcutBolum["cephe"] })}>
                        <option value="on">Ön</option>
                        <option value="arka">Arka</option>
                      </select>
                    </td>
                    <td>
                      <input type="number" step="any" value={b.brut} onChange={(e) => bolum(i, { brut: Number(e.target.value) })} />
                    </td>
                    <td>
                      <input type="number" step="any" value={b.net ?? ""} onChange={(e) => bolum(i, { net: e.target.value === "" ? undefined : Number(e.target.value) })} />
                    </td>
                    <td>
                      <input type="number" step="any" value={b.arsaPayi ?? ""} onChange={(e) => bolum(i, { arsaPayi: e.target.value === "" ? undefined : Number(e.target.value) })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </fieldset>

        <fieldset>
          <legend>3 · Yeni bina</legend>
          <div className="iki">
            <Sayi ad="Malik katında daire" adim="1" deger={g.kurgu.kattaDaire} set={(v) => K("kattaDaire")(v === undefined ? NaN : Math.max(1, Math.round(v)))} zorunlu />
            <Sayi ad="Müteahhit katında daire" birim="boşsa aynı" adim="1" deger={g.kurgu.muteahhitKattaDaire} set={(v) => K("muteahhitKattaDaire")(v === undefined ? undefined : Math.max(1, Math.round(v)))} />
            <Sayi ad="Giriş holü emsal" birim="m²" deger={g.kurgu.girisEmsal} set={K("girisEmsal")} />
            <Sayi ad="Merdiven kulesi emsal" birim="m²" deger={g.kurgu.kuleEmsal} set={K("kuleEmsal")} />
            <Sayi ad="Malik dükkânı emsal" birim="m²" deger={g.kurgu.malikDukkanEmsal} set={(v) => K("malikDukkanEmsal")(n(v))} />
            <Sayi ad="Çatı katı emsal" birim="m²/daire" deger={g.kurgu.catiAlani} set={(v) => K("catiAlani")(n(v))} />
            <Sayi ad="Brüt / emsal" deger={g.katsayilar.brutEmsal} set={(v) => C("brutEmsal")(n(v, 1.3))} />
            <Sayi ad="Net / brüt" deger={g.katsayilar.netBrut} set={(v) => C("netBrut")(n(v, 0.8))} />
          </div>
          <Onay ad="En üst müteahhit katı çatı dubleksi olsun" deger={g.kurgu.catiDubleks} set={K("catiDubleks")} />
          <Onay ad="Artan emsal önce zeminde kullanılsın" deger={g.kurgu.zeminArtaniDukkan} set={K("zeminArtaniDukkan")} />
          <Onay ad="Zeminde ticaret mümkün (değilse artan alan daire olur)" deger={g.kurgu.zeminTicaret !== false} set={K("zeminTicaret")} />
          {s && (
            <p className="sonuc">
              Ön tahmin: {s.gereksinim.otopark} araçlık otopark
              {s.gereksinim.siginak > 0 && `, ${fmt(s.gereksinim.siginak, 0)} m² sığınak`}, yaklaşık {fmt(s.gereksinim.bodrumAlani, 0)} m² bodrum
              {s.gereksinim.bodrumKat && ` (${s.gereksinim.bodrumKat} bodrum kat)`}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>4 · Paylaşım</legend>
          <div className="iki">
            <Sayi ad="Malik oranı" birim="%" deger={Math.round(g.paylasim.malikOrani * 1000) / 10} set={(v) => Y("malikOrani")(n(v) / 100)} zorunlu />
            <Sayi ad="Hedef daire net" birim="m²" deger={g.paylasim.hedefNet} set={Y("hedefNet")} />
            <Sayi ad="m² satış fiyatı" birim="TL/net m²" adim="1000" deger={g.paylasim.m2FiyatNet} set={Y("m2FiyatNet")} />
          </div>
          <label className="alan">
            <span>Daire malikleri arasında dağıtım</span>
            <select value={g.paylasim.dagitim ?? "esit"} onChange={(e) => Y("dagitim")(e.target.value as Dagitim)}>
              <option value="esit">Eşit</option>
              <option value="eskiM2">Eski brüt m² oranında</option>
              <option value="arsaPayi">Arsa payı oranında</option>
            </select>
          </label>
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
          {s && (
            <p className="sonuc">
              Malik dairesi {s.esitDaireler ? "" : "ort. "}
              {fmt(s.malikDaire.net)} m² net · satış sonrası malik payı %{fmt(s.sonMalikOrani * 100)}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>5 · Ticari şartlar</legend>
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
          <legend>6 · Firma</legend>
          <div className="iki">
            <Metin ad="Unvan" deger={g.firma.unvan} set={F("unvan")} zorunlu />
            <Metin ad="Yetkili" deger={g.firma.yetkili} set={F("yetkili")} />
            <Metin ad="Telefon" deger={g.firma.telefon} set={F("telefon")} />
            <Metin ad="Teklif tarihi" deger={g.tarih} set={(v) => up((x) => ({ ...x, tarih: v }))} />
          </div>
        </fieldset>
      </aside>

      <main className="onizleme">
        {!s && (
          <section className="bos ekran">
            <h2>Teklif dosyası henüz hazır değil</h2>
            <p>Soldaki formu doldurdukça eksikler azalır; hepsi tamamlanınca 8 sayfalık teklif dosyası burada oluşur.</p>
            <h3>Eksik bilgiler ({eksik.length})</h3>
            <ul>
              {eksik.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        )}
        {s && s.uyarilar.length > 0 && (
          <ul className="uyarilar ekran">
            {s.uyarilar.map((u, i) => (
              <li key={i} className={u.seviye}>
                {u.metin}
              </li>
            ))}
          </ul>
        )}
        {s && (
          <Alternatifler
            liste={secenekler}
            konutNet={g.satis?.konutNet}
            dukkanNet={g.satis?.dukkanNet}
            varsayilan={g.paylasim.m2FiyatNet}
            fiyat={(d) => up((x) => ({ ...x, satis: { ...x.satis, ...d } }))}
            sec={(a) => up((x) => ({ ...x, kurgu: { ...x.kurgu, kattaDaire: a.kattaDaire, muteahhitKattaDaire: a.muteahhitKattaDaire, catiDubleks: a.catiDubleks } }))}
          />
        )}
        {s && <TeklifDosyasi g={g} s={s} />}
      </main>
    </div>
  );
}
