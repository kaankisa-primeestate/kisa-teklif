import Link from "next/link";
import { cx } from "./ui";

const L = [
  { id: "teklif", ad: "Teklif", yol: "/" },
  { id: "maliyet", ad: "Maliyet", yol: "/maliyet" },
] as const;

/** Logo ve modüller arası geçiş */
export default function Moduller({ etkin }: { etkin: (typeof L)[number]["id"] }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Kısa İnşaat" className="h-6 w-auto shrink-0 max-sm:h-5" />
      <nav aria-label="Modüller" className="flex shrink-0 rounded-lg bg-slate-100 p-1">
        {L.map((m) => (
          <Link
            key={m.id}
            href={m.yol}
            aria-current={etkin === m.id ? "page" : undefined}
            className={cx("rounded-md px-3 py-1.5 text-[13px] font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ana/40", etkin === m.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900")}
          >
            {m.ad}
          </Link>
        ))}
      </nav>
    </>
  );
}
