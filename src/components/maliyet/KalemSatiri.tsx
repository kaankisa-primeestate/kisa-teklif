import { Check, CircleAlert, ExternalLink, Pencil, RotateCcw, X } from "lucide-react";
import type { FiyatKaynagi, Kalem, PiyasaFiyat } from "@/maliyet/tipler";
import { YAPI_DENETIM_YILI } from "@/maliyet/yapiDenetim";
import { lira, sayiYaz, tarihYaz, yas } from "@/maliyet/sayi";
import { Dugme, Rozet, cx } from "../ui";
import RakamGirdi from "./RakamGirdi";

export const SUTUN = "xl:grid xl:grid-cols-[minmax(0,1fr)_116px_66px_122px_122px_112px_128px] xl:gap-x-3";

function Kaynak({ k, bugun, piyasa }: { k?: FiyatKaynagi; bugun: string; piyasa?: PiyasaFiyat }) {
  if (!k) return null;
  const eski = yas(k.tarih, bugun) > 90;
  const yeniYil = k.tur === "resmi" && Number(bugun.slice(0, 4)) > YAPI_DENETIM_YILI;
  const metin = `${k.ad}${k.tarih ? `, ${tarihYaz(k.tarih)}` : ""}`;
  return (
    <span className={cx("block text-[11px] leading-4", eski || yeniYil ? "text-amber-800" : "text-slate-500")}>
      {k.adres ? (
        <a href={k.adres} target="_blank" rel="noreferrer" className="underline decoration-slate-300 underline-offset-2 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-ana/40">
          {metin} <ExternalLink className="inline size-3 align-[-1px]" aria-hidden />
        </a>
      ) : (
        metin
      )}
      {eski && " · 3 aydan eski"}
      {yeniYil && <span className="block">Yeni yılın birim maliyeti çıkmış olabilir, kontrol edin.</span>}
      {k.tur === "piyasa" && piyasa && (
        <span className="block">
          Aralık {sayiYaz(piyasa.alt, 0)}-{sayiYaz(piyasa.ust, 0)}
          {piyasa.not && `. ${piyasa.not}`}
        </span>
      )}
    </span>
  );
}

export type Alan = "miktar" | "fire" | "malzeme" | "iscilik";

export default function KalemSatiri({ k, bugun, piyasa, set, geri, onayla, cikar }: { k: Kalem; bugun: string; piyasa?: PiyasaFiyat; set: (alan: Alan, v: number | undefined) => void; geri: (alan: Alan) => void; onayla: () => void; cikar: () => void }) {
  // Kullanıcının değiştirdiği değerin yanında programın ilk değeri durur
  const ilk = (alan: Alan) => {
    if (!k.degisen.includes(alan) || k.ek) return null;
    const v = k.ilk[alan];
    if (v === undefined || v === k[alan]) return null;
    return (
      <button type="button" onClick={() => geri(alan)} title="İlk değere dön" className="mt-1 inline-flex items-start gap-1 rounded text-left text-[11px] leading-4 text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-ana/40">
        <RotateCcw className="mt-0.5 size-3 shrink-0" aria-hidden />
        <span>İlk değer {alan === "fire" ? `%${sayiYaz(v * 100)}` : sayiYaz(v)}</span>
      </button>
    );
  };
  const kapali = k.tek === "iscilik" ? "malzeme" : k.tek === "malzeme" ? "iscilik" : undefined;
  return (
    <li data-kalem={k.id} data-durum={k.durum} className={cx("grid gap-4 border-t border-slate-200 px-5 py-4 first:border-t-0 sm:px-6", SUTUN)}>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm leading-5 font-medium">{k.ad}</h3>
          <Dugme tur="sessiz" kucuk ikon={X} className="-mt-1.5 -mr-2 xl:hidden" aria-label={`${k.ad} kalemini çıkar`} onClick={cikar} />
        </div>
        <p className="mt-0.5 text-[13px] leading-5 text-slate-500">{k.tarif}</p>
        <p className="mt-1 text-xs leading-4 text-slate-500">
          <span className="font-medium text-slate-600">{k.degisen.includes("miktar") ? "Miktarı siz yazdınız." : "Miktar:"}</span> {(!k.degisen.includes("miktar") || !k.ek) && k.aciklama}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:contents">
        <div>
          <RakamGirdi ad="Miktar" gizliAd="xl:hidden" birim={k.birim} deger={k.miktar} eksik={k.eksik.includes("miktar")} set={(v) => set("miktar", v)} />
          {ilk("miktar")}
        </div>
        <div>
          <RakamGirdi ad="Fire" gizliAd="xl:hidden" birim="%" yuzde deger={k.fire} set={(v) => set("fire", v)} />
          {ilk("fire")}
        </div>
        {(["malzeme", "iscilik"] as const).map((t) => (
          <div key={t} className="min-w-0">
            <RakamGirdi
              ad={t === "malzeme" ? "Malzeme, TL" : k.tek === "iscilik" ? "Hizmet, TL" : "İşçilik, TL"}
              gizliAd="xl:hidden"
              deger={k[t]}
              eksik={k[t] === undefined}
              bosken="Fiyat girin"
              set={(v) => set(t, v)}
            />
            {kapali === t && !k.degisen.includes(t) && !(t === "malzeme" ? k.mk : k.ik) ? (
              <span className="mt-1 block text-[11px] leading-4 text-slate-500">{t === "malzeme" ? "Bedel işçilikte" : "Malzemeye dahil"}</span>
            ) : (
              <span className="mt-1 block">
                <Kaynak k={t === "malzeme" ? k.mk : k.ik} bugun={bugun} piyasa={t === "malzeme" ? piyasa : undefined} />
              </span>
            )}
            {ilk(t)}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 xl:contents">
        <p className="text-right tabular-nums max-xl:order-last xl:pt-2">
          <span className="text-sm font-semibold">{k.eksik.length ? (k.tutar > 0 ? lira(k.tutar) : "-") : lira(k.tutar)}</span>
          {k.eksik.length > 0 && k.tutar > 0 && <span className="block text-[11px] text-amber-800">eksik fiyatla</span>}
        </p>
        <div className="flex items-start justify-end gap-1 xl:justify-between">
          {k.durum === "bekliyor" ? (
            <Dugme kucuk ikon={Check} className="px-2.5" onClick={onayla}>
              Onayla
            </Dugme>
          ) : (
            <span className="flex min-h-9 items-center">
              {k.durum === "gerekli" ? (
                <Rozet tur="uyari" ikon={CircleAlert}>
                  {k.eksik[0] === "miktar" ? "Miktar gerekli" : "Fiyat gerekli"}
                </Rozet>
              ) : k.durum === "degisti" ? (
                <Rozet tur="notr" ikon={Pencil}>
                  Siz girdiniz
                </Rozet>
              ) : (
                <Rozet tur="iyi" ikon={Check}>
                  Onaylandı
                </Rozet>
              )}
            </span>
          )}
          <Dugme tur="sessiz" kucuk ikon={X} className="w-7 max-xl:hidden" aria-label={`${k.ad} kalemini çıkar`} title="Kalemi çıkar" onClick={cikar} />
        </div>
      </div>
    </li>
  );
}
