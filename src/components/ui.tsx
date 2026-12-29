import { ChevronDown, CircleAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Uyari } from "@/engine/types";

export const cx = (...a: (string | false | undefined)[]) => a.filter(Boolean).join(" ");

const ODAK = "outline-none focus-visible:ring-2 focus-visible:ring-ana/40 focus-visible:ring-offset-2";
/** Metin, sayı ve seçim kutularının ortak görünümü */
export const GIRDI =
  "w-full min-w-0 rounded-lg border border-slate-200 bg-white text-slate-900 shadow-xs outline-none max-sm:text-base transition-all hover:border-slate-300 focus:border-ana focus:ring-3 focus:ring-ana/15 disabled:bg-slate-50 disabled:text-slate-500";

const TUR = {
  ana: "border-transparent bg-ana text-white shadow-sm hover:bg-ana-koyu",
  ikincil: "border-slate-200 bg-white text-slate-700 shadow-xs hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900",
  sessiz: "border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-900",
  tehlike: "border-transparent bg-rose-700 text-white shadow-sm hover:bg-rose-800",
};

export function Dugme({ tur = "ikincil", kucuk, ikon: Ikon, className, children, ...p }: ComponentProps<"button"> & { tur?: keyof typeof TUR; kucuk?: boolean; ikon?: LucideIcon }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border font-medium whitespace-nowrap transition-all disabled:pointer-events-none disabled:opacity-45",
        ODAK,
        kucuk ? (children ? "h-9 px-3 text-[13px]" : "size-9") : "h-11 px-5 text-sm",
        TUR[tur],
        className,
      )}
    >
      {Ikon && <Ikon className="size-4 shrink-0" aria-hidden />}
      {children}
    </button>
  );
}

export function Kart({ baslik, aciklama, sag, children, className }: { baslik?: ReactNode; aciklama?: ReactNode; sag?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {(baslik || sag) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">{baslik}</h2>
            {aciklama && <p className="mt-1 text-[13px] leading-5 text-slate-500">{aciklama}</p>}
          </div>
          {sag}
        </header>
      )}
      <div className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5", className)}>{children}</div>
    </section>
  );
}

/** İki sütunlu form ızgarası */
export const Izgara = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 items-start gap-x-4 gap-y-5">{children}</div>;

export const Not = ({ children }: { children: ReactNode }) => <p className="text-[13px] leading-5 text-slate-500">{children}</p>;

export function Rakamlar({ liste }: { liste: [ad: string, deger: ReactNode, birim?: string][] }) {
  return (
    <div className="@container">
    <dl className={cx("grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200", liste.length % 2 ? "@lg:grid-cols-3" : "@2xl:grid-cols-4")}>
      {liste.map(([ad, deger, birim], i) => (
        <div key={ad} className={cx("bg-white px-4 py-3.5", i === liste.length - 1 && liste.length % 2 === 1 && "col-span-2 @lg:col-span-1")}>
          <dt className="text-[13px] text-slate-500">{ad}</dt>
          <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
            {deger}
            {birim && <span className="ml-1 text-sm font-normal tracking-normal text-slate-500">{birim}</span>}
          </dd>
        </div>
      ))}
    </dl>
    </div>
  );
}

/** Satır sınıfları: t = toplam, secili, asti = sınırı aşan. Hücre sınıfı: r = sağa yaslı sayı. */
export function Tablo({ children, sik, yukseklik }: { children: ReactNode; sik?: boolean; yukseklik?: boolean }) {
  return (
    <div className={cx("overflow-auto", yukseklik && "max-h-[60vh] rounded-lg border border-slate-200")}>
      <table
        className={cx(
          "w-full border-collapse tabular-nums",
          sik ? "text-[13px] [&_td]:px-1.5 [&_td]:py-1.5 [&_th]:px-1.5 [&_th]:py-2.5" : "text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5",
          "[&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-slate-500",
          yukseklik && "[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-50",
          "[&_td]:border-t [&_td]:border-slate-200 [&_tbody_tr]:transition-all [&_tbody_tr:hover]:bg-slate-50",
          "[&_.r]:text-right [&_td.r]:whitespace-nowrap",
          "[&_tr.t_td]:border-slate-900 [&_tr.t_td]:font-semibold",
          "[&_tbody_tr.secili]:bg-slate-100 [&_tr.secili_td]:font-semibold [&_tbody_tr.asti]:bg-amber-50",
        )}
      >
        {children}
      </table>
    </div>
  );
}

const ROZET = {
  iyi: "bg-emerald-50 text-emerald-700",
  uyari: "bg-amber-50 text-amber-800",
  hata: "bg-rose-50 text-rose-700",
  notr: "bg-slate-100 text-slate-600",
};
export function Rozet({ tur, ikon: Ikon, children, title }: { tur: keyof typeof ROZET; ikon?: LucideIcon; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", ROZET[tur])}>
      {Ikon && <Ikon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

/** Hatalar ve uyarılar ayrı birer kutuda toplanır */
export function Uyarilar({ l }: { l: Uyari[] }) {
  const kutu = (seviye: Uyari["seviye"], stil: string, Ikon: LucideIcon, baslik: string) => {
    const x = l.filter((u) => u.seviye === seviye);
    if (!x.length) return null;
    return (
      <div role={seviye === "hata" ? "alert" : "status"} className={cx("flex gap-3 rounded-xl border p-4 text-[13px] leading-5", stil)}>
        <Ikon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          {x.length > 1 && <p className="mb-1.5 font-semibold">{baslik}</p>}
          <ul className={cx("grid gap-1.5", x.length > 1 && "list-disc pl-4")}>
            {x.map((u, i) => (
              <li key={i}>{u.metin}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  };
  if (!l.length) return null;
  return (
    <div className="grid gap-3 print:hidden">
      {kutu("hata", "border-rose-200 bg-rose-50 text-rose-800", CircleAlert, "Düzeltilmesi gerekenler")}
      {kutu("uyari", "border-amber-200 bg-amber-50 text-amber-900", TriangleAlert, "Kontrol edilecekler")}
    </div>
  );
}

export function BosDurum({ ikon: Ikon, baslik, aciklama, children }: { ikon: LucideIcon; baslik: string; aciklama: string; children?: ReactNode }) {
  return (
    <section className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 sm:px-10 print:hidden">
      <div className="mx-auto max-w-lg">
        <span className="grid size-11 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
          <Ikon className="size-5" aria-hidden />
        </span>
        <h2 className="mt-5 text-lg font-semibold tracking-tight">{baslik}</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-500">{aciklama}</p>
        {children && <div className="mt-6">{children}</div>}
      </div>
    </section>
  );
}

export function Acilir({ baslik, children }: { baslik: ReactNode; children: ReactNode }) {
  return (
    <details className="group min-w-0">
      <summary className={cx("flex list-none items-center justify-between gap-3 rounded-lg py-1 text-sm font-medium text-slate-700 transition-all hover:text-slate-900", ODAK)}>
        {baslik}
        <ChevronDown className="size-4 text-slate-500 transition-all group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
    </details>
  );
}

export const Iskelet = ({ className }: { className?: string }) => <div className={cx("animate-pulse rounded-lg bg-slate-200/70", className)} />;
