"use client";

import dynamic from "next/dynamic";

// Girdiler tarayıcıda (localStorage) tutulduğu için uygulama yalnızca istemcide çizilir.
const Uygulama = dynamic(() => import("./Uygulama"), { ssr: false, loading: () => <p style={{ padding: 20 }}>Yükleniyor…</p> });

export default function Istemci() {
  return <Uygulama />;
}
