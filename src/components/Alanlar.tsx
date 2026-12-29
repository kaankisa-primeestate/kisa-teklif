import type { KontrolIsareti } from "@/engine/types";

export const var_ = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);

export type Kontrol = KontrolIsareti & { onayla: () => void };

/** Belgeden okunamayan ya da emin olunamayan alanın altındaki uyarı satırı */
function KontrolSatiri({ k }: { k?: Kontrol }) {
  if (!k) return null;
  return k.durum === "belirsiz" ? (
    <span className="ks belirsiz">
      ? Kontrol edin{k.adaylar && k.adaylar.length > 1 ? `: okumalar ${k.adaylar.join(" / ")}` : ": tek okumada bulundu"}
      <button type="button" onClick={(e) => { e.preventDefault(); k.onayla(); }}>
        Doğru
      </button>
    </span>
  ) : (
    <span className="ks okunamadi">✕ Belgeden okunamadı, elle girin</span>
  );
}

export function Sayi({ ad, deger, set, adim = "any", zorunlu, birim, kontrol }: { ad: string; deger: number | undefined; set: (v: number | undefined) => void; adim?: string; zorunlu?: boolean; birim?: string; kontrol?: Kontrol }) {
  return (
    <label className={`alan${kontrol ? ` k-${kontrol.durum}` : ""}`}>
      <span>
        {ad}
        {zorunlu && <em> *</em>}
        {birim && <small> ({birim})</small>}
      </span>
      <input type="number" step={adim} value={var_(deger) ? deger : ""} onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))} />
      <KontrolSatiri k={kontrol} />
    </label>
  );
}

export function Metin({ ad, deger, set, zorunlu, kontrol }: { ad: string; deger: string | undefined; set: (v: string) => void; zorunlu?: boolean; kontrol?: Kontrol }) {
  return (
    <label className={`alan${kontrol ? ` k-${kontrol.durum}` : ""}`}>
      <span>
        {ad}
        {zorunlu && <em> *</em>}
      </span>
      <input type="text" value={deger ?? ""} onChange={(e) => set(e.target.value)} />
      <KontrolSatiri k={kontrol} />
    </label>
  );
}

export function Onay({ ad, deger, set }: { ad: string; deger: boolean; set: (v: boolean) => void }) {
  return (
    <label className="onay">
      <input type="checkbox" checked={deger} onChange={(e) => set(e.target.checked)} />
      {ad}
    </label>
  );
}
