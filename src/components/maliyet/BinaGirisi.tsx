import { ArrowRight, Import } from "lucide-react";
import { useMemo, useState } from "react";
import { KATSAYI, KATSAYI_BILGI, binaUyarilari, eksikBina, olculer, teklifdenBina } from "@/maliyet/bina";
import { sayiYaz } from "@/maliyet/sayi";
import { teklifOku } from "@/maliyet/teklifBag";
import type { Bina, Kalite, Proje } from "@/maliyet/tipler";
import { Metin, Onay, Sayi, Secim } from "../Alanlar";
import { Acilir, Dugme, Izgara, Kart, Not, Rakamlar, Uyarilar } from "../ui";
import RakamGirdi from "./RakamGirdi";

export default function BinaGirisi({ p, set, ileri }: { p: Proje; set: (f: (p: Proje) => Proje) => void; ileri: () => void }) {
  const b = p.bina;
  const [teklif] = useState(teklifOku);
  const eksik = eksikBina(b);
  const B = <K extends keyof Bina>(k: K) => (v: Bina[K]) => set((x) => ({ ...x, bina: { ...x.bina, [k]: v } }));
  const o = useMemo(() => (b.katAlani && b.katSayisi ? olculer(b, p.katsayi) : undefined), [b, p.katsayi]);
  const uyari = binaUyarilari(b);
  const tam = (v: number | undefined) => (v === undefined ? undefined : Math.max(0, Math.round(v)));
  const dolu = !!(b.katSayisi || b.katAlani);
  const [sor, setSor] = useState(false);
  const aktar = () => {
    if (!("g" in teklif)) return;
    const y = teklifdenBina(teklif.g, teklif.s);
    set((x) => ({
      ...x,
      ad: x.ad === "Yeni proje" || !x.ad ? teklif.no : x.ad,
      // Teklifte bulunmayan bilgiler (banyo, kalite, seçenekler) korunur
      bina: { ...y, banyo: x.bina.banyo, asansor: x.bina.asansor, merdiven: x.bina.merdiven, merdivenEn: x.bina.merdivenEn, kalite: x.bina.kalite, cati: x.bina.cati, isitma: x.bina.isitma, iksa: x.bina.iksa, zeminIyilestirme: x.bina.zeminIyilestirme, panjur: x.bina.panjur, en: x.bina.en, boy: x.bina.boy, sureAy: y.sureAy ?? x.bina.sureAy },
    }));
    setSor(false);
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 gap-6">
        <Kart baslik="Bina bilgisi nereden gelsin" aciklama="Teklif modülünde hesapladığınız binayı aktarın ya da başka bir binanın bilgilerini aşağıya girin.">
          <div className="grid gap-3">
            <Dugme ikon={Import} className="justify-self-start max-sm:w-full" disabled={!("g" in teklif)} onClick={() => (dolu ? setSor(true) : aktar())}>
              {"g" in teklif ? `Tekliften aktar: ${teklif.no}` : "Tekliften aktar"}
            </Dugme>
            {!("g" in teklif) && <Not>{teklif.neden}</Not>}
            {b.kaynak === "teklif" && <Not>Bu bina tekliften geldi ({b.teklifNo}). Teklifte olmayan banyo sayısı gibi bilgileri siz tamamlayın.</Not>}
            {sor && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900" role="alert">
                <span className="min-w-0 flex-1">Girdiğiniz kat, alan ve daire bilgileri tekliftekilerle değişecek.</span>
                <Dugme kucuk onClick={aktar}>
                  Değiştir
                </Dugme>
                <Dugme kucuk tur="sessiz" onClick={() => setSor(false)}>
                  Vazgeç
                </Dugme>
              </div>
            )}
          </div>
        </Kart>
        <Kart baslik="Proje">
          <Izgara>
            <Metin ad="Proje adı" deger={p.ad} set={(ad) => set((x) => ({ ...x, ad }))} zorunlu />
            <Secim ad="Kalite" deger={b.kalite} set={B("kalite")} secenekler={[["ekonomik", "Ekonomik"], ["orta", "Orta"], ["ust", "Üst"]] as const satisfies readonly (readonly [Kalite, string])[]} />
            <Sayi ad="İnşaat süresi" birim="ay" adim="1" deger={b.sureAy} set={(v) => B("sureAy")(tam(v))} zorunlu />
          </Izgara>
          <Not>Kalite, iş kalemlerinin malzeme tarifini belirler. Fiyatlar her kalite için ayrı hatırlanır.</Not>
        </Kart>
        <Kart baslik="Katlar ve alanlar" aciklama="Alanların hepsi brüttür.">
          <Izgara>
            <Sayi ad="Kat sayısı" birim="kat" ipucu="Zemin dahil, bodrum ve çatı katı hariç" adim="1" deger={b.katSayisi} set={(v) => B("katSayisi")(tam(v))} zorunlu />
            <Sayi ad="Normal kat alanı" birim="m²" deger={b.katAlani} set={B("katAlani")} zorunlu />
            <Sayi ad="Zemin kat alanı" birim="m²" ipucu="Boşsa normal katla aynı" deger={b.zeminAlani} set={B("zeminAlani")} />
            <Sayi ad="Çatı katı alanı" birim="m²" ipucu="Dubleks üstü ve merdiven kulesi" deger={b.catiKatAlani} set={B("catiKatAlani")} />
            <Sayi ad="Bodrum kat sayısı" birim="kat" ipucu="Yoksa 0" adim="1" deger={b.bodrumKat} set={(v) => B("bodrumKat")(tam(v))} zorunlu />
            {!!b.bodrumKat && <Sayi ad="Bir bodrum katının alanı" birim="m²" deger={b.bodrumAlani} set={B("bodrumAlani")} zorunlu />}
            <Sayi ad="Kat yüksekliği" birim="m" ipucu="Döşemeden döşemeye" deger={b.katYuksekligi} set={(v) => B("katYuksekligi")(v ?? 0)} zorunlu />
            <Sayi ad="Bina cephesi" birim="m" ipucu="Boşsa alandan tahmin edilir" deger={b.en} set={B("en")} />
            <Sayi ad="Bina derinliği" birim="m" ipucu="Boşsa alandan tahmin edilir" deger={b.boy} set={B("boy")} />
          </Izgara>
        </Kart>
        <Kart baslik="Daire, dükkân ve merdiven">
          <Izgara>
            <Sayi ad="Daire sayısı" adim="1" ipucu="Konut yoksa 0" deger={b.daire} set={(v) => B("daire")(tam(v))} zorunlu />
            <Sayi ad="Toplam banyo ve WC" adim="1" ipucu="Bütün dairelerdeki toplam" deger={b.banyo} set={(v) => B("banyo")(tam(v))} zorunlu={!!b.daire} />
            <Sayi ad="Dairelerin net alanı" birim="m²" ipucu="Toplam. Boşsa brütten hesaplanır" deger={b.netKonut} set={B("netKonut")} />
            <Sayi ad="Dükkân sayısı" adim="1" deger={b.dukkan} set={(v) => B("dukkan")(tam(v))} />
            {!!b.dukkan && <Sayi ad="Dükkânların alanı" birim="m²" ipucu="Toplam brüt" deger={b.dukkanAlani} set={B("dukkanAlani")} zorunlu />}
            <Sayi ad="Asansör sayısı" adim="1" ipucu="Yoksa 0" deger={b.asansor} set={(v) => B("asansor")(tam(v) ?? 0)} />
            <Sayi ad="Merdiven sayısı" adim="1" ipucu="Yangın merdiveni dahil" deger={b.merdiven} set={(v) => B("merdiven")(tam(v))} zorunlu />
            <Sayi ad="Merdiven kol genişliği" birim="m" ipucu="Boşsa 1,20" deger={b.merdivenEn} set={B("merdivenEn")} />
          </Izgara>
        </Kart>
        <Kart baslik="Arsa ve seçenekler">
          <Izgara>
            <Sayi ad="Parsel alanı" birim="m²" deger={b.parselAlani} set={B("parselAlani")} zorunlu />
            <Sayi ad="Yıkılacak bina" birim="m²" ipucu="Toplam inşaat alanı. Yoksa 0" deger={b.yikimAlani} set={B("yikimAlani")} zorunlu />
            <Secim ad="Çatı" deger={b.cati} set={B("cati")} secenekler={[["kiremit", "Kiremit kaplı eğimli çatı"], ["teras", "Teras çatı"]]} />
            <Secim ad="Isıtma" deger={b.isitma} set={B("isitma")} secenekler={[["kombi", "Daire başı kombi"], ["merkezi", "Merkezi sistem"]]} />
          </Izgara>
          <div className="grid gap-1 sm:grid-cols-3">
            <Onay ad="İksa yapılacak" deger={b.iksa} set={B("iksa")} />
            <Onay ad="Zemin iyileştirme var" deger={b.zeminIyilestirme} set={B("zeminIyilestirme")} />
            <Onay ad="Motorlu panjur var" deger={b.panjur} set={B("panjur")} />
          </div>
        </Kart>
        <Kart>
          <Acilir baslik="Metraj katsayıları">
            <Not>Proje çizilmeden miktar bulmak için kullanılan kabullerdir. Statik ve mimari proje gelince gerçek değerleri yazın.</Not>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {KATSAYI_BILGI.map((x) => (
                <div key={x.k}>
                  <RakamGirdi ad={x.ad} birim={x.yuzde ? "%" : x.birim} yuzde={x.yuzde} deger={p.katsayi[x.k]} set={(v) => set((y) => ({ ...y, katsayi: { ...y.katsayi, [x.k]: v ?? KATSAYI[x.k] } }))} />
                  <p className="mt-1 text-xs leading-4 text-slate-500">
                    {x.not}
                    {p.katsayi[x.k] !== KATSAYI[x.k] && `. Programın değeri ${x.yuzde ? `%${sayiYaz(KATSAYI[x.k] * 100)}` : sayiYaz(KATSAYI[x.k])}`}
                  </p>
                </div>
              ))}
            </div>
          </Acilir>
        </Kart>
      </div>
      <div className="grid min-w-0 gap-6 xl:sticky xl:top-6">
        <Kart baslik="Binanın özeti">
          {o ? (
            <Rakamlar
              liste={[
                ["Toplam inşaat", sayiYaz(o.toplam, 0), "m²"],
                ["Yer üstü", sayiYaz(o.ustAlan, 0), "m²"],
                ["Bodrum", sayiYaz(o.bodrum, 0), "m²"],
                ["Cephe", sayiYaz(o.cephe, 0), "m²"],
                ["Beton", sayiYaz(o.beton, 0), "m³"],
                ["Demir", sayiYaz((o.toplam * p.katsayi.demir) / 1000, 0), "ton"],
              ]}
            />
          ) : (
            <Not>Kat sayısı ve kat alanı girilince burada alanlar ve ana metraj görünür.</Not>
          )}
          {eksik.length > 0 && (
            <div className="text-[13px] leading-5">
              <p className="font-medium">Tamamlanacak bilgiler</p>
              <ul className="mt-1 list-disc pl-4 text-slate-500">
                {eksik.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          <Dugme tur="ana" disabled={eksik.length > 0} onClick={ileri}>
            Aşamalara geç
            <ArrowRight className="size-4" aria-hidden />
          </Dugme>
        </Kart>
        {uyari.length > 0 && <Uyarilar l={uyari.map((metin) => ({ seviye: "uyari", metin }))} />}
      </div>
    </div>
  );
}
