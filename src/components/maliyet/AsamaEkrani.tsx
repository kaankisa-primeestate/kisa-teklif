import { CheckCheck, Plus, Undo2 } from "lucide-react";
import { useState } from "react";
import type { AsamaToplami, Kalem, PiyasaFiyatlarProp } from "./tur";
import { lira } from "@/maliyet/sayi";
import { Metin, Secim } from "../Alanlar";
import { Dugme, Kart, Not, Rakamlar, cx } from "../ui";
import KalemSatiri, { SUTUN, type Alan } from "./KalemSatiri";

const BIRIMLER = ["m²", "m³", "m", "adet", "ton", "kg", "takım", "daire", "ay"].map((x) => [x, x] as const);

interface Props {
  a: AsamaToplami;
  liste: Kalem[];
  cikan: { id: string; ad: string }[];
  bugun: string;
  piyasa: PiyasaFiyatlarProp;
  set: (k: Kalem, alan: Alan, v: number | undefined) => void;
  onayla: (l: Kalem[]) => void;
  cikar: (k: Kalem) => void;
  geriKoy: (id: string) => void;
  ekle: (ad: string, birim: string) => void;
}

export default function AsamaEkrani({ a, liste, cikan, bugun, piyasa, set, onayla, cikar, geriKoy, ekle }: Props) {
  const [yeni, setYeni] = useState<{ ad: string; birim: string }>();
  const bekleyen = liste.filter((k) => k.durum === "bekliyor");
  return (
    <>
      <Rakamlar
        liste={[
          ["Malzeme", lira(a.malzeme)],
          ["İşçilik ve hizmet", lira(a.iscilik)],
          ["Aşama toplamı", lira(a.toplam)],
        ]}
      />
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <p className="text-[13px] text-slate-500">
            {liste.length} kalem
            {a.gerekli > 0 && <span className="text-amber-800">, {a.gerekli} tanesinde fiyat ya da miktar gerekli</span>}
            {a.bekleyen > 0 && `, ${a.bekleyen} tanesi onay bekliyor`}. Fiyatlar KDV hariçtir.
          </p>
          <Dugme kucuk tur={bekleyen.length ? "ana" : "ikincil"} ikon={CheckCheck} disabled={!bekleyen.length} onClick={() => onayla(bekleyen)}>
            {bekleyen.length ? `${bekleyen.length} kalemi onayla` : "Onay bekleyen yok"}
          </Dugme>
        </header>
        <div className={cx("hidden border-t border-slate-200 bg-slate-50 px-6 py-2.5 text-xs font-medium text-slate-500", SUTUN)} aria-hidden>
          <span>İş kalemi</span>
          <span>Miktar</span>
          <span>Fire</span>
          <span>Malzeme, TL</span>
          <span>İşçilik, TL</span>
          <span className="text-right">Tutar</span>
          <span>Durum</span>
        </div>
        <ul className="border-t border-slate-200">
          {liste.map((k) => (
            <KalemSatiri key={k.id} k={k} bugun={bugun} piyasa={piyasa[k.id]} set={(alan, v) => set(k, alan, v)} geri={(alan) => set(k, alan, undefined)} onayla={() => onayla([k])} cikar={() => cikar(k)} />
          ))}
          {!liste.length && <li className="px-6 py-8 text-sm text-slate-500">Bu bina için bu aşamada kalem yok. Gerekiyorsa aşağıdan ekleyin.</li>}
        </ul>
      </section>
      <Kart baslik="Kalem ekle ya da geri al" aciklama="Listede olmayan bir işi ekleyin. Miktarını ve fiyatlarını siz yazarsınız.">
        {yeni ? (
          <form
            className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_140px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (!yeni.ad.trim()) return;
              ekle(yeni.ad.trim(), yeni.birim);
              setYeni(undefined);
            }}
          >
            <Metin ad="İşin adı" zorunlu deger={yeni.ad} set={(ad) => setYeni({ ...yeni, ad })} />
            <Secim ad="Birim" deger={yeni.birim} set={(birim) => setYeni({ ...yeni, birim })} secenekler={BIRIMLER} />
            <span className="flex gap-2">
              <Dugme type="submit" tur="ana" kucuk className="h-10">
                Ekle
              </Dugme>
              <Dugme tur="sessiz" kucuk className="h-10" onClick={() => setYeni(undefined)}>
                Vazgeç
              </Dugme>
            </span>
          </form>
        ) : (
          <Dugme kucuk ikon={Plus} className="justify-self-start" onClick={() => setYeni({ ad: "", birim: "m²" })}>
            Yeni kalem
          </Dugme>
        )}
        {cikan.length > 0 && (
          <div className="grid gap-2">
            <Not>Çıkardığınız kalemler. Hesaba girmez.</Not>
            <div className="flex flex-wrap gap-2">
              {cikan.map((c) => (
                <Dugme key={c.id} kucuk ikon={Undo2} className="max-w-full" onClick={() => geriKoy(c.id)}>
                  <span className="truncate">{c.ad}</span>
                </Dugme>
              ))}
            </div>
          </div>
        )}
      </Kart>
    </>
  );
}
