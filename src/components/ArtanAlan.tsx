import { ArrowUpToLine, Ban, Check, DoorOpen, Layers2, Shrink, Store, Users, type LucideIcon } from "lucide-react";
import { artanSecenekleri, fmt, tl } from "@/engine/hesap";
import type { ArtanSecenek, ArtanYolu, TeklifGirdisi, TeklifSonucu } from "@/engine/types";
import { useMemo } from "react";
import { Kart, Not, Rozet, cx } from "./ui";

const AD: Record<ArtanYolu, [ad: string, ikon: LucideIcon]> = {
  sat: ["Maliklere m² sat, daireleri büyüt", Users],
  dukkan: ["Zeminde dükkân yap", Store],
  zeminDaire: ["Zeminde daire yap", DoorOpen],
  dubleks: ["Dubleksin üst katında kullan", Layers2],
  kat: ["Daireleri küçült, bir kat fazla yap", ArrowUpToLine],
  kucult: ["Daireleri küçülterek eksiği kapat", Shrink],
  birak: ["Kullanma", Ban],
};

/** Artan ya da eksik emsalin nasıl kullanılacağını kullanıcıya seçtirir. */
export default function ArtanAlan({ g, s, sec }: { g: TeklifGirdisi; s: TeklifSonucu; sec: (l: ArtanYolu[]) => void }) {
  const liste = useMemo(() => artanSecenekleri(g, s), [g, s]);
  const net = (e: number) => e * g.katsayilar.brutEmsal * g.katsayilar.netBrut;
  const secili = liste.filter((x) => x.secili).map((x) => x.id);
  const bekleyen = s.artan.kararBekleyen;
  const eksik = s.artan.ilk < 0;
  const fiyat = (g.paylasim.m2FiyatNet ?? 0) > 0;
  const tikla = (id: ArtanYolu) => {
    const mevcut = (g.kurgu.artan ?? []).filter((x) => secili.includes(x));
    if (mevcut.includes(id)) return sec(mevcut.filter((x) => x !== id));
    // Kalan alan varsa seçim eklenir, yoksa yenisi öncekinin yerine geçer
    sec(bekleyen > 0 && id !== "birak" && id !== "kat" && !mevcut.includes("kat") ? [...mevcut, id] : [id]);
  };
  const aciklama = (x: ArtanSecenek) => {
    const bedel = !fiyat ? "bedel için m² satış fiyatını girin" : x.malikBedel >= 0 ? `karşılığı ${tl(x.malikBedel)}` : `maliklere ${tl(-x.malikBedel)} ödenir`;
    switch (x.id) {
      case "sat":
        return `Bütün katlar aynı ölçüde büyür. Malikler ${fmt(x.malikNet, 1)} m² net alır, ${bedel}. Ortalama malik dairesi ${fmt(x.malikDaireNet, 1)} m² net olur; müteahhide ${fmt(x.muteahhitNet, 1)} m² net eklenir.`;
      case "dukkan":
        return `Zeminde ${fmt(x.zeminNet, 1)} m² net müteahhit dükkânı.${g.kurgu.zeminTicaret ? "" : " Yol boyu ticaret kararı belediyeden teyit edilmeli."}`;
      case "zeminDaire":
        return `Zeminde ${fmt(x.zeminNet, 1)} m² net müteahhit dairesi.`;
      case "dubleks":
        return `Çatı katları toplam ${fmt(x.catiNet, 1)} m² nete çıkar.`;
      case "kat":
      case "kucult":
        return `${x.id === "kat" ? `Bina zemin + ${x.toplamKat - 1} kat olur. ` : ""}Ortalama malik dairesi ${fmt(x.malikDaireNet, 1)} m² nete iner; ${bedel}.`;
      case "birak":
        return "Bu alandan vazgeçilir, bina küçük kalır.";
    }
  };
  return (
    <Kart
      baslik={eksik ? `${fmt(-s.artan.ilk, 1)} m² emsal eksik` : `Müteahhide ${fmt(s.artan.ilk, 1)} m² emsal artıyor`}
      aciklama={
        eksik
          ? "Son kat yarım kalamaz. Daireleri küçültmeyi seçin ya da malik oranını, katta daire sayısını değiştirin."
          : `Malik ve müteahhit katları tamamlandıktan sonra kalan alan, yaklaşık ${fmt(net(s.artan.ilk), 1)} m² net. Nasıl kullanılacağını seçin; bir yol yetmezse ikincisini de ekleyebilirsiniz.`
      }
      sag={eksik ? undefined : bekleyen > 0 ? <Rozet tur="uyari">{fmt(bekleyen, 1)} m² karar bekliyor</Rozet> : <Rozet tur="iyi" ikon={Check}>Karar verildi</Rozet>}
    >
      <div className="@container">
        <div className="grid gap-3 @xl:grid-cols-2">
          {liste.map((x) => {
            const [ad, Ikon] = AD[x.id];
            const kapali = !x.uygun && !x.secili;
            return (
              <button
                key={x.id}
                type="button"
                data-yol={x.id}
                aria-pressed={x.secili}
                disabled={kapali}
                onClick={() => tikla(x.id)}
                className={cx(
                  "grid content-start gap-2 rounded-lg border p-4 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ana/40 focus-visible:ring-offset-2",
                  x.secili ? "border-ana bg-ana/5" : kapali ? "border-dashed border-slate-200 bg-slate-50" : "border-slate-200 bg-white shadow-xs hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                <span className={cx("flex items-start gap-2.5 text-sm font-medium", kapali ? "text-slate-500" : "text-slate-900")}>
                  <Ikon className={cx("mt-0.5 size-4 shrink-0", x.secili ? "text-ana" : "text-slate-500")} aria-hidden />
                  <span className="min-w-0 flex-1">{ad}</span>
                  {x.secili && <Check className="mt-0.5 size-4 shrink-0 text-ana" aria-hidden />}
                </span>
                <span className="text-[13px] leading-5 text-slate-500">{x.uygun ? aciklama(x) : x.neden}</span>
                {x.uygun && x.id !== "birak" && (
                  <span className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] tabular-nums">
                    {fiyat && (
                      <span className="text-slate-700">
                        Gelir farkı {x.deger < 0 ? "−" : "+"}
                        {fmt(Math.abs(x.deger) / 1e6, 1)} mn TL
                      </span>
                    )}
                    {x.kalan > 2 && <span className="text-amber-800">{fmt(x.kalan, 1)} m² emsal yine kalır</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {fiyat && !eksik && <Not>Gelir farkı, alan hiç kullanılmasaydı müteahhidin elde edeceği satış geliri ve malik ödemesine göredir; inşaat maliyeti düşülmemiştir.</Not>}
    </Kart>
  );
}
