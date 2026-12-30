import { Check, ChevronDown, CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { KontrolIsareti } from "@/engine/types";
import { GIRDI, cx } from "./ui";

export const var_ = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);

export type Kontrol = KontrolIsareti & { onayla: () => void };

/** Belgeden okunamayan ya da emin olunamayan alanın altındaki uyarı satırı */
function KontrolSatiri({ k }: { k?: Kontrol }) {
  if (!k) return null;
  return k.durum === "belirsiz" ? (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs leading-4 text-amber-800">
      Kontrol edin{k.adaylar && k.adaylar.length > 1 ? `: okumalar ${k.adaylar.join(" / ")}` : ": tek okumada bulundu"}
      <button
        type="button"
        className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 font-medium transition-all outline-none hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-ana/40"
        onClick={(e) => {
          e.preventDefault();
          k.onayla();
        }}
      >
        <Check className="size-3.5" aria-hidden />
        Doğru
      </button>
    </span>
  ) : (
    <span className="flex items-center gap-1.5 text-xs leading-4 text-rose-700">
      <CircleAlert className="size-3.5 shrink-0" aria-hidden />
      Belgeden okunamadı, elle girin
    </span>
  );
}

function Alan({ ad, zorunlu, ipucu, kontrol, children }: { ad: string; zorunlu?: boolean; ipucu?: string; kontrol?: Kontrol; children: ReactNode }) {
  return (
    <label className="grid min-w-0 content-start gap-1.5" data-alan={ad}>
      <span className="text-[13px] font-medium text-slate-700">
        {ad}
        {zorunlu && (
          <span className="text-rose-700" aria-hidden>
            {" "}
            *
          </span>
        )}
      </span>
      {children}
      {ipucu && <span className="text-xs leading-4 text-slate-500">{ipucu}</span>}
      <KontrolSatiri k={kontrol} />
    </label>
  );
}

const durumStil = (k?: Kontrol) => k && (k.durum === "belirsiz" ? "border-amber-300! bg-amber-50!" : "border-rose-300! bg-rose-50!");

interface SayiProps {
  ad: string;
  deger: number | undefined;
  set: (v: number | undefined) => void;
  adim?: string;
  zorunlu?: boolean;
  /** Kutunun sağında duran kısa birim */
  birim?: string;
  ipucu?: string;
  /** Boş bırakılınca kullanılacak değer */
  bosken?: string;
  kontrol?: Kontrol;
}

export function Sayi({ ad, deger, set, adim = "any", zorunlu, birim, ipucu, bosken, kontrol }: SayiProps) {
  return (
    <Alan ad={ad} zorunlu={zorunlu} ipucu={ipucu} kontrol={kontrol}>
      <span className="relative block">
        <input
          type="number"
          inputMode="decimal"
          step={adim}
          required={zorunlu}
          placeholder={bosken}
          className={cx(GIRDI, "h-10 pl-3 tabular-nums placeholder:text-slate-400", durumStil(kontrol))}
          style={{ paddingRight: birim ? `${birim.length * 0.5 + 1.4}rem` : "0.75rem" }}
          value={var_(deger) ? deger : ""}
          onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))}
        />
        {birim && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-500">{birim}</span>}
      </span>
    </Alan>
  );
}

export function Metin({ ad, deger, set, zorunlu, kontrol, tur = "text" }: { ad: string; deger: string | undefined; set: (v: string) => void; zorunlu?: boolean; kontrol?: Kontrol; tur?: "text" | "date" | "tel" }) {
  return (
    <Alan ad={ad} zorunlu={zorunlu} kontrol={kontrol}>
      <input type={tur} required={zorunlu} className={cx(GIRDI, "h-10 px-3", durumStil(kontrol))} value={deger ?? ""} onChange={(e) => set(e.target.value)} />
    </Alan>
  );
}

export function Secim<T extends string>({ ad, deger, set, secenekler }: { ad: string; deger: T; set: (v: T) => void; secenekler: readonly (readonly [T, string])[] }) {
  return (
    <Alan ad={ad}>
      <span className="relative block">
        <select className={cx(GIRDI, "h-10 appearance-none truncate pr-8 pl-3")} value={deger} onChange={(e) => set(e.target.value as T)}>
          {secenekler.map(([v, m]) => (
            <option key={v} value={v}>
              {m}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-3 right-2.5 size-4 text-slate-500" aria-hidden />
      </span>
    </Alan>
  );
}

export function Onay({ ad, ipucu, deger, set }: { ad: string; ipucu?: string; deger: boolean; set: (v: boolean) => void }) {
  return (
    <label className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-1.5 transition-all hover:bg-slate-50">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 rounded accent-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ana/40 focus-visible:ring-offset-2"
        checked={deger}
        onChange={(e) => set(e.target.checked)}
      />
      <span className="grid gap-0.5 text-sm leading-5 text-slate-700">
        {ad}
        {ipucu && <span className="text-xs leading-4 text-slate-500">{ipucu}</span>}
      </span>
    </label>
  );
}
