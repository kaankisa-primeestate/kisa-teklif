import { Check, Info, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { YONETMELIK_TARIHI } from "@/engine/kurallar";
import type { Kural } from "@/engine/types";
import { Acilir, Kart, Not, Rozet, cx } from "./ui";

const DURUM: Record<Kural["durum"], [ad: string, ikon: LucideIcon, renk: string]> = {
  ihlal: ["Uymuyor", X, "bg-rose-50 text-rose-700"],
  uyari: ["Teyit gerekli", TriangleAlert, "bg-amber-50 text-amber-800"],
  uygun: ["Uygun", Check, "bg-emerald-50 text-emerald-700"],
  bilgi: ["Projede sağlanacak", Info, "bg-slate-100 text-slate-600"],
};

function Liste({ l }: { l: Kural[] }) {
  return (
    <ul className="divide-y divide-slate-200">
      {l.map((k) => {
        const [ad, Ikon, renk] = DURUM[k.durum];
        return (
          <li key={k.madde + k.ad} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <span className={cx("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full", renk)}>
              <Ikon className="size-3" strokeWidth={2.5} aria-hidden />
              <span className="sr-only">{ad}</span>
            </span>
            <div className="min-w-0 flex-1 text-[13px] leading-5">
              <p className="flex flex-wrap justify-between gap-x-3">
                <span className="text-sm font-medium text-slate-900">{k.ad}</span>
                <span className="text-slate-500">{k.madde}</span>
              </p>
              <p className="text-slate-500 tabular-nums">
                Sınır: {k.sinir}. {k.durum !== "bilgi" || k.deger !== "projede sağlanacak" ? <>Bu binada: <span className="text-slate-900">{k.deger}</span>.</> : null}
              </p>
              {k.aciklama && <p className={k.durum === "ihlal" ? "text-rose-700" : k.durum === "uyari" ? "text-amber-800" : "text-slate-500"}>{k.aciklama}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Tasarlanan binanın imar durumu ve yönetmelik denetimi */
export default function Denetim({ l }: { l: Kural[] }) {
  const say = (d: Kural["durum"]) => l.filter((k) => k.durum === d).length;
  const sira = (d: Kural["durum"]) => ["ihlal", "uyari", "uygun"].indexOf(d);
  const asil = l.filter((k) => k.durum !== "bilgi").sort((a, b) => sira(a.durum) - sira(b.durum));
  const bilgi = l.filter((k) => k.durum === "bilgi");
  return (
    <Kart
      baslik="İmar ve yönetmelik denetimi"
      aciklama={`İmar durumu ve Planlı Alanlar İmar Yönetmeliği (PAİY), ${YONETMELIK_TARIHI} değişikliği dahil. Uymayan bir madde varken teklif dosyası alınamaz.`}
      sag={say("ihlal") ? <Rozet tur="hata" ikon={X}>{say("ihlal")} madde uymuyor</Rozet> : say("uyari") ? <Rozet tur="uyari" ikon={TriangleAlert}>{say("uyari")} teyit gerekli</Rozet> : <Rozet tur="iyi" ikon={Check}>Uygun</Rozet>}
    >
      <Liste l={asil} />
      {bilgi.length > 0 && (
        <Acilir baslik={`Mimari projede sağlanacak ${bilgi.length} zorunluluk`}>
          <Liste l={bilgi} />
        </Acilir>
      )}
      <Not>Oda ölçüleri, merdiven, kot, yangın ve deprem hesapları mimari ve statik projede denetlenir; bu ön çalışma onların yerine geçmez.</Not>
    </Kart>
  );
}
