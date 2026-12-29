import { BINA_TIPLERI, ORTAK_ADLARI, ORTAK_SECENEK, grupKatlari, yeniBirim, yeniGrup } from "@/engine/bina";
import type { BinaTarifi, BirimSatiri, KatGrubu } from "@/engine/types";
import { ArrowDownToLine, DoorOpen, Minus, PencilRuler, Plus, ShoppingBag, SquareParking, Store, Trash2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Metin, Sayi, Secim, var_ } from "./Alanlar";
import { katAdi } from "./Cizimler";
import { Acilir, Dugme, Kart, Not, cx } from "./ui";

function Sayac({ ad, deger, set, enAz = 1 }: { ad: string; deger: number; set: (v: number) => void; enAz?: number }) {
  const dugme = "grid w-9 shrink-0 place-items-center text-slate-500 transition-all outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-ana/40 focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-35";
  return (
    <span className={cx("inline-flex h-10 w-full max-w-32 items-stretch overflow-hidden rounded-lg border bg-white shadow-xs", var_(deger) ? "border-slate-200" : "border-rose-300")} role="group" aria-label={ad}>
      <button type="button" className={dugme} aria-label={`${ad} azalt`} disabled={!var_(deger) || deger <= enAz} onClick={() => set(deger - 1)}>
        <Minus className="size-4" aria-hidden />
      </button>
      <output className={cx("grid min-w-6 flex-1 place-items-center text-sm font-semibold tabular-nums", !var_(deger) && "text-rose-700")}>{var_(deger) ? deger : "?"}</output>
      <button type="button" className={dugme} aria-label={`${ad} artır`} onClick={() => set(var_(deger) ? deger + 1 : enAz)}>
        <Plus className="size-4" aria-hidden />
      </button>
    </span>
  );
}

const TIP_IKON: LucideIcon[] = [Store, DoorOpen, SquareParking, ShoppingBag, ArrowDownToLine, PencilRuler];
const KULLANIM = [["daire", "Daire"], ["dukkan", "Dükkân"]] as const;
const CEPHE = [["on", "Ön"], ["arka", "Arka"], ["karma", "Ön ve arka"]] as const;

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

  const tipler = (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {BINA_TIPLERI.map((t, i) => {
        const Ikon = TIP_IKON[i];
        return (
          <button
            key={t.ad}
            type="button"
            data-tip={t.ad}
            onClick={() => (dolu ? setBekleyen(i) : kur(i))}
            className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-all outline-none hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm focus-visible:border-ana focus-visible:ring-3 focus-visible:ring-ana/15"
          >
            <Ikon className="mt-0.5 size-5 shrink-0 text-slate-500" aria-hidden />
            <span>
              <span className="block text-sm font-medium">{t.ad}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-slate-500">{t.tarif}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
  const uyari = bekleyen !== undefined && (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-[13px] text-rose-800" role="alert">
      <p className="min-w-52 flex-1">Girdiğiniz bina silinip “{BINA_TIPLERI[bekleyen].ad}” tipiyle baştan kurulacak.</p>
      <Dugme kucuk onClick={() => setBekleyen(undefined)}>
        Vazgeç
      </Dugme>
      <Dugme kucuk tur="tehlike" onClick={() => kur(bekleyen)}>
        Baştan kur
      </Dugme>
    </div>
  );

  if (!bina)
    return (
      <Kart baslik="Bina tipi" aciklama="En yakın tipi seçin, katları sonraki adımda düzeltirsiniz.">
        {tipler}
      </Kart>
    );

  return (
    <Kart
      baslik="Kat kat bina"
      aciklama="m² değerleri tek bölüm içindir. Net alan duvarlar arasıdır; balkon ve ruhsatsız kapatma girmez."
    >
      <Acilir baslik="Bina tipini değiştir">
        {tipler}
        {uyari}
      </Acilir>
      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-5">
        {!catiVar && (
          <Dugme kucuk ikon={Plus} onClick={() => set({ gruplar: [yeniGrup("cati", [], ["piyes"]), ...bina.gruplar] })}>
            Çatı katı
          </Dugme>
        )}
        <Dugme
          kucuk
          ikon={Plus}
          onClick={() => {
            const i = catiVar ? 1 : 0;
            const ust = bina.gruplar[i];
            const kopya = ust.tur === "normal" ? ust.birimler.map((b) => ({ ...b, id: yeniBirim("daire").id })) : [yeniBirim("daire", 2)];
            set({ gruplar: [...bina.gruplar.slice(0, i), yeniGrup("normal", kopya), ...bina.gruplar.slice(i)] });
          }}
        >
          Farklı düzende üst kat
        </Dugme>
        <Dugme kucuk ikon={Plus} onClick={() => set({ gruplar: [...bina.gruplar, yeniGrup("bodrum", [], ["depo"])] })}>
          Bodrum
        </Dugme>
      </div>

      {bina.gruplar.map((g) => {
        const ad = baslik(g, katlar.get(g.id) ?? []);
        return (
          <section key={g.id} data-kat={g.tur} className="@container rounded-xl border border-slate-200" aria-label={ad}>
            <header className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-semibold">{ad}</h3>
              <div className="flex items-center gap-2">
                {g.tur === "normal" && (
                  <>
                    <span className={cx("text-[13px] whitespace-nowrap", var_(g.katSayisi) ? "text-slate-500" : "font-medium text-rose-700")}>{var_(g.katSayisi) ? "Kat sayısı" : "Kaç kat?"}</span>
                    <Sayac ad="Kat sayısı" deger={g.katSayisi} set={(v) => grup(g.id, { katSayisi: v })} />
                  </>
                )}
                {g.tur !== "zemin" && <Dugme kucuk tur="sessiz" ikon={Trash2} aria-label={`${ad} sil`} title="Katı sil" onClick={() => set({ gruplar: bina.gruplar.filter((x) => x.id !== g.id) })} />}
              </div>
            </header>

            <div className="grid gap-4 p-4">
              {g.birimler.map((b) => (
                <div
                  key={b.id}
                  data-birim={b.kullanim}
                  className="grid grid-cols-2 items-end gap-3 border-b border-slate-200 pb-4 @md:grid-cols-4 @3xl:grid-cols-[1.1fr_104px_1.25fr_.8fr_1fr_1fr_.9fr_36px]"
                >
                  <Secim ad="Kullanım" deger={b.kullanim} set={(v) => birim(g, b.id, { kullanim: v })} secenekler={KULLANIM} />
                  <div className="grid gap-1.5">
                    <span className="text-[13px] font-medium text-slate-700">Katta adet</span>
                    <Sayac ad="Katta adet" deger={b.adet} set={(v) => birim(g, b.id, { adet: v, cephe: b.kullanim === "daire" && b.adet === 1 && v === 2 ? "karma" : b.cephe })} />
                  </div>
                  <Secim ad="Cephe" deger={b.cephe} set={(v) => birim(g, b.id, { cephe: v })} secenekler={CEPHE} />
                  <Metin ad="Oda" deger={b.oda} set={(v) => birim(g, b.id, { oda: v || undefined })} />
                  <Sayi ad="Brüt" birim="m²" deger={b.brut} set={(v) => birim(g, b.id, { brut: v })} />
                  <Sayi ad="Net" birim="m²" deger={b.net} set={(v) => birim(g, b.id, { net: v })} />
                  <Sayi ad="Arsa payı" deger={b.arsaPayi} set={(v) => birim(g, b.id, { arsaPayi: v })} />
                  <Dugme kucuk tur="sessiz" ikon={Trash2} className="mb-0.5 justify-self-end" aria-label="Satırı sil" title="Satırı sil" onClick={() => grup(g.id, { birimler: g.birimler.filter((x) => x.id !== b.id) })} />
                </div>
              ))}
              {!g.birimler.length && <Not>Bu katta bağımsız bölüm yok.</Not>}

              <div className="flex flex-wrap items-center gap-2">
                <Dugme kucuk ikon={Plus} onClick={() => grup(g.id, { birimler: [...g.birimler, yeniBirim("daire")] })}>
                  Daire
                </Dugme>
                <Dugme kucuk ikon={Plus} onClick={() => grup(g.id, { birimler: [...g.birimler, yeniBirim("dukkan")] })}>
                  Dükkân
                </Dugme>
              </div>
              {ORTAK_SECENEK[g.tur].length > 0 && (
                <fieldset>
                  <legend className="mb-2 text-[13px] font-medium text-slate-700">Ortak kullanım</legend>
                  <div className="flex flex-wrap gap-2">
                    {ORTAK_SECENEK[g.tur].map((o) => (
                      <label
                        key={o}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-600 transition-all hover:border-slate-300 hover:bg-slate-50 has-checked:border-slate-300 has-checked:bg-slate-100 has-checked:font-medium has-checked:text-slate-900"
                      >
                        <input
                          type="checkbox"
                          className="size-4 rounded accent-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ana/40 focus-visible:ring-offset-2"
                          checked={g.ortak.includes(o)}
                          onChange={(e) => grup(g.id, { ortak: e.target.checked ? [...g.ortak, o] : g.ortak.filter((x) => x !== o) })}
                        />
                        {ORTAK_ADLARI[o]}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {g.birimler.some((b) => b.kullanim === "dukkan") && <Not>Dükkânın tapuda kendine ait deposu ya da asma katı varsa netine ekleyin.</Not>}
              {g.ortak.includes("kapici") && <Not>Kapıcı dairesi ortak yerdir, hak doğurmaz. Tapuda ayrı bağımsız bölümse daire olarak ekleyin.</Not>}
              {g.ortak.includes("piyes") && <Not>Çatı katı ruhsatlıysa alanını alttaki dairenin netine ekleyin (tek tek düzeltme tablosunda).</Not>}
            </div>
          </section>
        );
      })}
    </Kart>
  );
}
