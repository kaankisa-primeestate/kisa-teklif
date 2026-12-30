import { useState } from "react";
import { sayiOku, sayiYaz } from "@/maliyet/sayi";
import { GIRDI, cx } from "../ui";

/** Yazarken karışmayan sayı kutusu: değer, kutudan çıkınca ya da Enter'da işlenir. */
export default function RakamGirdi({ ad, deger, set, birim, yuzde, eksik, bosken, gizliAd }: { ad: string; deger: number | undefined; set: (v: number | undefined) => void; birim?: string; yuzde?: boolean; eksik?: boolean; bosken?: string; gizliAd?: string }) {
  const [taslak, setTaslak] = useState<string>();
  const goster = sayiYaz(deger === undefined ? undefined : yuzde ? deger * 100 : deger);
  const okunan = taslak === undefined ? undefined : sayiOku(taslak);
  const hatali = Number.isNaN(okunan);
  const isle = () => {
    if (taslak === undefined || hatali) return;
    setTaslak(undefined);
    if (taslak === goster) return;
    set(okunan === undefined ? undefined : yuzde ? okunan / 100 : okunan);
  };
  return (
    <label className="grid min-w-0 content-start gap-1">
      <span className={cx("text-xs font-medium text-slate-500", gizliAd)}>{ad}</span>
      <span className="relative block">
        <input
          type="text"
          inputMode="decimal"
          aria-label={ad}
          aria-invalid={hatali || undefined}
          placeholder={bosken}
          className={cx(GIRDI, "h-9 pl-2.5 text-right tabular-nums placeholder:text-slate-400", hatali ? "border-rose-400! bg-rose-50!" : eksik && "border-amber-300! bg-amber-50!")}
          style={{ paddingRight: birim ? `${birim.length * 0.42 + 1.1}rem` : "0.625rem" }}
          value={taslak ?? goster}
          onFocus={(e) => {
            setTaslak(goster);
            const el = e.currentTarget;
            requestAnimationFrame(() => el.select());
          }}
          onChange={(e) => setTaslak(e.target.value)}
          onBlur={isle}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setTaslak(goster);
          }}
        />
        {birim && <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[11px] text-slate-500">{birim}</span>}
      </span>
      {hatali && <span className="text-xs text-rose-700">Sayı okunamadı</span>}
    </label>
  );
}
