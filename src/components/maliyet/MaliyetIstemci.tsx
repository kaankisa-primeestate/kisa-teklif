"use client";

import dynamic from "next/dynamic";
import { Iskelet } from "../ui";

function Yukleniyor() {
  return (
    <div role="status" aria-label="Yükleniyor">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-4 sm:px-8">
          <Iskelet className="h-8 w-64" />
        </div>
      </div>
      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 sm:px-8 lg:grid-cols-[250px_minmax(0,1fr)]">
        <Iskelet className="h-96 max-lg:h-11" />
        <Iskelet className="h-96" />
      </div>
    </div>
  );
}

// Projeler önce tarayıcıda tutulduğu için yalnızca istemcide çizilir
const MaliyetUygulama = dynamic(() => import("./MaliyetUygulama"), { ssr: false, loading: Yukleniyor });

export default function MaliyetIstemci() {
  return <MaliyetUygulama />;
}
