"use client";

import { useEffect, useMemo, useState } from "react";
import { fmt, hesapla, mevcutUret } from "@/engine/hesap";
import { ornek3210 } from "@/engine/ornek";
import type { Dagitim, MevcutBolum, Serefiye, TeklifGirdisi } from "@/engine/types";

const SEREFIYE: Serefiye = { acik: false, zemin: 0.9, katArtisi: 0.01, on: 1.05, arka: 0.95 };
import ImarYukle from "./ImarYukle";
import TeklifDosyasi from "./TeklifDosyasi";

const ANAHTAR = "kisa-teklif:girdi:v1";

type Yol = (g: TeklifGirdisi) => TeklifGirdisi;

function Sayi({ ad, deger, set, adim = "any", zorunlu, birim }: { ad: string; deger: number | undefined; set: (v: number | undefined) => void; adim?: string; zorunlu?: boolean; birim?: string }) {
  return (
    <label className="alan">
      <span>
        {ad}
        {zorunlu && <em> *</em>}
        {birim && <small> ({birim})</small>}
      </span>
      <input type="number" step={adim} value={deger ?? ""} onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))} />
    </label>
  );
}

function Metin({ ad, deger, set, zorunlu }: { ad: string; deger: string | undefined; set: (v: string) => void; zorunlu?: boolean }) {
  return (
    <label className="alan">
      <span>
        {ad}
        {zorunlu && <em> *</em>}
      </span>
      <input type="text" value={deger ?? ""} onChange={(e) => set(e.target.value)} />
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
      const k = localStorage.getItem(ANAHTAR);
      if (k) return JSON.parse(k) as TeklifGirdisi;
    } catch {}
    return ornek3210;
  });
  const [uret, setUret] = useState({ zeminDukkan: 3, dukkanBrut: 40, zeminDaire: 1, ustKat: 9, kattaDaire: 2, daireBrut: 100 });

  useEffect(() => {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(g));
    } catch {}
  }, [g]);

  const s = useMemo(() => hesapla(g), [g]);
  const up = (f: Yol) => setG((x) => f(x));
  const P = <K extends keyof TeklifGirdisi["parsel"]>(k: K) => (v: TeklifGirdisi["parsel"][K]) => up((x) => ({ ...x, parsel: { ...x.parsel, [k]: v } }));
  const K = <K extends keyof TeklifGirdisi["kurgu"]>(k: K) => (v: TeklifGirdisi["kurgu"][K]) => up((x) => ({ ...x, kurgu: { ...x.kurgu, [k]: v } }));
  const Y = <K extends keyof TeklifGirdisi["paylasim"]>(k: K) => (v: TeklifGirdisi["paylasim"][K]) => up((x) => ({ ...x, paylasim: { ...x.paylasim, [k]: v } }));
  const T = <K extends keyof TeklifGirdisi["ticari"]>(k: K) => (v: TeklifGirdisi["ticari"][K]) => up((x) => ({ ...x, ticari: { ...x.ticari, [k]: v } }));
  const F = <K extends keyof TeklifGirdisi["firma"]>(k: K) => (v: TeklifGirdisi["firma"][K]) => up((x) => ({ ...x, firma: { ...x.firma, [k]: v } }));
  const C = <K extends keyof TeklifGirdisi["katsayilar"]>(k: K) => (v: TeklifGirdisi["katsayilar"][K]) => up((x) => ({ ...x, katsayilar: { ...x.katsayilar, [k]: v } }));
  const n = (v: number | undefined, d = 0) => v ?? d;
  const bolum = (i: number, d: Partial<MevcutBolum>) => up((x) => ({ ...x, mevcut: x.mevcut.map((b, j) => (j === i ? { ...b, ...d } : b)) }));
  const ser = g.paylasim.serefiye;
  const hatalar = s.uyarilar.filter((u) => u.seviye === "hata");

  return (
    <div className="duzen">
      <aside className="form ekran">
        <header>
          <h1>Ön teklif</h1>
          <p className="soluk">Bilgiler yalnızca bu tarayıcıda saklanır.</p>
          <div className="dugmeler">
            <button onClick={() => window.print()} disabled={hatalar.length > 0}>
              PDF olarak kaydet
            </button>
            <button className="ikincil" onClick={() => setG(ornek3210)}>
              Örneği yükle
            </button>
          </div>
        </header>

        <fieldset>
          <legend>1 · Parsel ve imar</legend>
          <ImarYukle parsel={g.parsel} uygula={(d) => up((x) => ({ ...x, parsel: { ...x.parsel, ...d } }))} />
          <div className="iki">
            <Metin ad="İl" deger={g.parsel.il} set={P("il")} zorunlu />
            <Metin ad="İlçe" deger={g.parsel.ilce} set={P("ilce")} zorunlu />
            <Metin ad="Mahalle" deger={g.parsel.mahalle} set={P("mahalle")} zorunlu />
            <Metin ad="Sokak" deger={g.parsel.sokak} set={P("sokak")} />
            <Metin ad="Ada" deger={g.parsel.ada} set={P("ada")} zorunlu />
            <Metin ad="Parsel" deger={g.parsel.parsel} set={P("parsel")} zorunlu />
            <Metin ad="Pafta" deger={g.parsel.pafta} set={P("pafta")} />
            <Metin ad="Nizam" deger={g.parsel.nizam} set={P("nizam")} />
            <Sayi ad="Tapu alanı" birim="m²" deger={g.parsel.tapuAlani} set={(v) => P("tapuAlani")(n(v))} zorunlu />
            <Sayi ad="Hisse oranı" birim="0–1" deger={g.parsel.hisse} set={(v) => P("hisse")(n(v, 1))} />
            <Sayi ad="Yola terk" birim="m²" deger={g.parsel.terk} set={(v) => P("terk")(n(v))} />
            <Sayi ad="TAKS" deger={g.parsel.taks} set={(v) => P("taks")(n(v))} zorunlu />
            <Sayi ad="KAKS" deger={g.parsel.kaks} set={(v) => P("kaks")(n(v))} zorunlu />
            <Sayi ad="Yençok" birim="kat" adim="1" deger={g.parsel.yencok} set={(v) => P("yencok")(n(v))} zorunlu />
          </div>
          <p className="sonuc">
            Taban alanı {fmt(s.tabanAlani)} m² · emsal hakkı {fmt(s.emsalHakki)} m²
          </p>
        </fieldset>

        <fieldset>
          <legend>2 · Mevcut bina</legend>
          <p className="soluk">Eşit daireli binayı hızlıca oluşturun, sonra tabloda düzeltin.</p>
          <div className="iki">
            <Sayi ad="Zemin dükkân" adim="1" deger={uret.zeminDukkan} set={(v) => setUret({ ...uret, zeminDukkan: n(v) })} />
            <Sayi ad="Dükkân brüt" birim="m²" deger={uret.dukkanBrut} set={(v) => setUret({ ...uret, dukkanBrut: n(v) })} />
            <Sayi ad="Zemin daire" adim="1" deger={uret.zeminDaire} set={(v) => setUret({ ...uret, zeminDaire: n(v) })} />
            <Sayi ad="Üst kat sayısı" adim="1" deger={uret.ustKat} set={(v) => setUret({ ...uret, ustKat: n(v) })} />
            <Sayi ad="Katta daire" adim="1" deger={uret.kattaDaire} set={(v) => setUret({ ...uret, kattaDaire: n(v, 1) })} />
            <Sayi ad="Daire brüt" birim="m²" deger={uret.daireBrut} set={(v) => setUret({ ...uret, daireBrut: n(v) })} />
          </div>
          <button className="ikincil" onClick={() => up((x) => ({ ...x, mevcut: mevcutUret(uret) }))}>
            Listeyi oluştur ({uret.zeminDukkan + uret.zeminDaire + uret.ustKat * uret.kattaDaire} bölüm)
          </button>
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
            <Sayi ad="Katta daire" adim="1" deger={g.kurgu.kattaDaire} set={(v) => K("kattaDaire")(Math.max(1, n(v, 1)))} zorunlu />
            <Sayi ad="Malik dükkânı emsal" birim="m²" deger={g.kurgu.malikDukkanEmsal} set={(v) => K("malikDukkanEmsal")(n(v))} />
            <Sayi ad="Çatı katı emsal" birim="m²/daire" deger={g.kurgu.catiAlani} set={(v) => K("catiAlani")(n(v))} />
            <Sayi ad="Brüt / emsal" deger={g.katsayilar.brutEmsal} set={(v) => C("brutEmsal")(n(v, 1.3))} />
            <Sayi ad="Net / brüt" deger={g.katsayilar.netBrut} set={(v) => C("netBrut")(n(v, 0.8))} />
          </div>
          <Onay ad="En üst müteahhit katı çatı dubleksi olsun" deger={g.kurgu.catiDubleks} set={K("catiDubleks")} />
          <Onay ad="Artan emsal zeminde müteahhit dükkânı olsun" deger={g.kurgu.zeminArtaniDukkan} set={K("zeminArtaniDukkan")} />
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
          <p className="sonuc">
            Malik dairesi {s.esitDaireler ? "" : "ort. "}{fmt(s.malikDaire.net)} m² net · satış sonrası malik payı %{fmt(s.sonMalikOrani * 100)}
          </p>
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
        {s.uyarilar.length > 0 && (
          <ul className="uyarilar ekran">
            {s.uyarilar.map((u, i) => (
              <li key={i} className={u.seviye}>
                {u.metin}
              </li>
            ))}
          </ul>
        )}
        <TeklifDosyasi g={g} s={s} />
      </main>
    </div>
  );
}
