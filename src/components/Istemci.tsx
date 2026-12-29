"use client";

import dynamic from "next/dynamic";
import { Iskelet } from "./ui";

function Yukleniyor() {
  return (
    <div role="status" aria-label="Yükleniyor">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-8">
          <Iskelet className="h-7 w-40" />
          <Iskelet className="h-9 w-28" />
        </div>
        <div className="mx-auto grid max-w-[1440px] grid-cols-4 gap-6 px-4 py-4 sm:px-8">
          {[0, 1, 2, 3].map((i) => (
            <Iskelet key={i} className="h-6" />
          ))}
        </div>
      </div>
      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 sm:px-8 lg:grid-cols-[420px_minmax(0,1fr)]">
        {[4, 6].map((n) => (
          <div key={n} className="grid content-start gap-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <Iskelet className="h-5 w-48" />
            {Array.from({ length: n }, (_, i) => (
              <Iskelet key={i} className="h-10" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Girdiler tarayıcıda (localStorage) tutulduğu için uygulama yalnızca istemcide çizilir.
const Uygulama = dynamic(() => import("./Uygulama"), { ssr: false, loading: Yukleniyor });

export default function Istemci() {
  return <Uygulama />;
}
