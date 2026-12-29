import { BINA_TIPLERI, ORTAK_ADLARI, ORTAK_SECENEK, grupKatlari, yeniBirim, yeniGrup } from "@/engine/bina";
import type { BinaTarifi, BirimSatiri, KatGrubu } from "@/engine/types";
import { useState } from "react";
import { Sayi, var_ } from "./Alanlar";
import { katAdi } from "./Cizimler";

function Sayac({ ad, deger, set, enAz = 1 }: { ad: string; deger: number; set: (v: number) => void; enAz?: number }) {
  return (
    <span className="sayac" role="group" aria-label={ad}>
      <button type="button" className="ikincil" aria-label={`${ad} azalt`} disabled={!var_(deger) || deger <= enAz} onClick={() => set(deger - 1)}>
        −
      </button>
      <output>{var_(deger) ? deger : "?"}</output>
      <button type="button" className="ikincil" aria-label={`${ad} artır`} onClick={() => set(var_(deger) ? deger + 1 : enAz)}>
        +
      </button>
    </span>
  );
}

function baslik(g: KatGrubu, katlar: number[]): string {
  if (g.tur === "cati") return "Çatı katı";
  if (g.tur === "zemin") return "Zemin (giriş) kat";
  if (!katlar.length) return "Normal katlar";
  const ilk = katlar[0];
  const son = katlar[katlar.length - 1];
  if (ilk === son) return katAdi(ilk);
  return g.tur === "bodrum" ? `${-son}–${-ilk}. bodrum` : `${ilk}–${son}. katlar`;
}

export default function BinaTarif({ bina, dolu, set }: { bina: BinaTarifi | undefined; dolu: boolean; set: (t: BinaTarifi, sifirdan?: boolean) => void }) {
  const [bekleyen, setBekleyen] = useState<number>();
  const katlar = bina ? grupKatlari(bina) : new Map<string, number[]>();
  const grup = (id: string, d: Partial<KatGrubu>) => bina && set({ gruplar: bina.gruplar.map((g) => (g.id === id ? { ...g, ...d } : g)) });
  const birim = (g: KatGrubu, id: string, d: Partial<BirimSatiri>) => grup(g.id, { birimler: g.birimler.map((b) => (b.id === id ? { ...b, ...d } : b)) });
  const kur = (i: number) => {
    setBekleyen(undefined);
    set(BINA_TIPLERI[i].kur(), true);
  };
  const catiVar = bina?.gruplar.some((g) => g.tur === "cati");

  return (
    <>
      <fieldset>
        <legend>Bina tipi</legend>
        <p className="soluk">En yakın tipi seçin, sonra katları aşağıda düzeltin.</p>
        <div className="tipler">
          {BINA_TIPLERI.map((t, i) => (
            <button key={t.ad} type="button" onClick={() => (dolu ? setBekleyen(i) : kur(i))}>
              <b>{t.ad}</b>
              <small>{t.tarif}</small>
            </button>
          ))}
        </div>
        {bekleyen !== undefined && (
          <div className="sor" role="alert">
            Girdiğiniz bina silinip “{BINA_TIPLERI[bekleyen].ad}” tipiyle baştan kurulacak.
            <button type="button" className="tehlike kucuk" onClick={() => kur(bekleyen)}>
              Baştan kur
            </button>
            <button type="button" className="ikincil kucuk" onClick={() => setBekleyen(undefined)}>
              Vazgeç
            </button>
          </div>
        )}
      </fieldset>

      {bina && (
        <fieldset>
          <legend>Kat kat bina</legend>
          <div className="dugmeler">
            {!catiVar && (
              <button type="button" className="ikincil kucuk" onClick={() => set({ gruplar: [yeniGrup("cati", [], ["piyes"]), ...bina.gruplar] })}>
                + Çatı katı
              </button>
            )}
            <button
              type="button"
              className="ikincil kucuk"
              onClick={() => {
                const i = catiVar ? 1 : 0;
                const ust = bina.gruplar[i];
                const kopya = ust.tur === "normal" ? ust.birimler.map((b) => ({ ...b, id: yeniBirim("daire").id })) : [yeniBirim("daire", 2)];
                set({ gruplar: [...bina.gruplar.slice(0, i), yeniGrup("normal", kopya), ...bina.gruplar.slice(i)] });
              }}
            >
              + Farklı düzende üst kat
            </button>
            <button type="button" className="ikincil kucuk" onClick={() => set({ gruplar: [...bina.gruplar, yeniGrup("bodrum", [], ["depo"])] })}>
              + Bodrum
            </button>
          </div>

          {bina.gruplar.map((g) => {
            const ad = baslik(g, katlar.get(g.id) ?? []);
            return (
              <section key={g.id} className="katkart" aria-label={ad}>
                <header>
                  <h3>{ad}</h3>
                  {g.tur === "normal" && (
                    <span className={`katsay${var_(g.katSayisi) ? "" : " bosalan"}`}>
                      Aynı düzende kaç kat? <Sayac ad="Kat sayısı" deger={g.katSayisi} set={(v) => grup(g.id, { katSayisi: v })} />
                    </span>
                  )}
                  {g.tur !== "zemin" && (
                    <button type="button" className="ikincil kucuk" aria-label={`${ad} sil`} onClick={() => set({ gruplar: bina.gruplar.filter((x) => x.id !== g.id) })}>
                      Katı sil
                    </button>
                  )}
                </header>

                {g.birimler.map((b) => (
                  <div className="birim" key={b.id}>
                    <label className="alan">
                      <span>Kullanım</span>
                      <select value={b.kullanim} onChange={(e) => birim(g, b.id, { kullanim: e.target.value as BirimSatiri["kullanim"] })}>
                        <option value="daire">Daire</option>
                        <option value="dukkan">Dükkân</option>
                      </select>
                    </label>
                    <div className="alan">
                      <span>Katta adet</span>
                      <Sayac ad="Katta adet" deger={b.adet} set={(v) => birim(g, b.id, { adet: v, cephe: b.kullanim === "daire" && b.adet === 1 && v === 2 ? "karma" : b.cephe })} />
                    </div>
                    <label className="alan">
                      <span>Cephe</span>
                      <select value={b.cephe} onChange={(e) => birim(g, b.id, { cephe: e.target.value as BirimSatiri["cephe"] })}>
                        <option value="on">Ön</option>
                        <option value="arka">Arka</option>
                        <option value="karma">Ön ve arka</option>
                      </select>
                    </label>
                    <label className="alan">
                      <span>Oda</span>
                      <input type="text" value={b.oda ?? ""} onChange={(e) => birim(g, b.id, { oda: e.target.value || undefined })} />
                    </label>
                    <Sayi ad="Brüt m²" deger={b.brut} set={(v) => birim(g, b.id, { brut: v })} />
                    <Sayi ad="Net m²" deger={b.net} set={(v) => birim(g, b.id, { net: v })} />
                    <Sayi ad="Arsa payı" deger={b.arsaPayi} set={(v) => birim(g, b.id, { arsaPayi: v })} />
                    <button type="button" className="ikincil kucuk" aria-label="Satırı sil" onClick={() => grup(g.id, { birimler: g.birimler.filter((x) => x.id !== b.id) })}>
                      Sil
                    </button>
                  </div>
                ))}
                {!g.birimler.length && <p className="soluk">Bu katta bağımsız bölüm yok.</p>}

                <div className="dugmeler">
                  <button type="button" className="ikincil kucuk" onClick={() => grup(g.id, { birimler: [...g.birimler, yeniBirim("daire")] })}>
                    + Daire
                  </button>
                  <button type="button" className="ikincil kucuk" onClick={() => grup(g.id, { birimler: [...g.birimler, yeniBirim("dukkan")] })}>
                    + Dükkân
                  </button>
                  {ORTAK_SECENEK[g.tur].map((o) => (
                    <label key={o} className="cip">
                      <input type="checkbox" checked={g.ortak.includes(o)} onChange={(e) => grup(g.id, { ortak: e.target.checked ? [...g.ortak, o] : g.ortak.filter((x) => x !== o) })} />
                      {ORTAK_ADLARI[o]}
                    </label>
                  ))}
                </div>
                {g.ortak.includes("kapici") && <p className="soluk">Kapıcı dairesi ortak yerdir, hak doğurmaz. Tapuda ayrı bağımsız bölümse daire olarak ekleyin.</p>}
                {g.ortak.includes("piyes") && <p className="soluk">Çatı katı ruhsatlıysa alanını alttaki dairenin netine ekleyin (tek tek düzeltme tablosunda).</p>}
              </section>
            );
          })}
          <p className="soluk">m² değerleri tek bölüm içindir. Net: duvarlar arası, balkon ve ruhsatsız kapatma hariç. Dükkânın tapuda kendine ait deposu ya da asma katı varsa netine ekleyin.</p>
        </fieldset>
      )}
    </>
  );
}
