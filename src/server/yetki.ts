/** Uzunluktan bağımsız sürede karşılaştırma. */
function esit(a: string, b: string): boolean {
  let fark = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) fark |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return fark === 0;
}

export const parolaVar = () => !!process.env.TEKLIF_PAROLA;

/** HTTP Basic Auth başlığı doğru mu. Parola tanımlı değilse her zaman hayır. */
export function yetkili(baslik: string | null): boolean {
  const parola = process.env.TEKLIF_PAROLA;
  if (!parola || !baslik?.startsWith("Basic ")) return false;
  try {
    const [k, ...p] = new TextDecoder().decode(Uint8Array.from(atob(baslik.slice(6)), (c) => c.charCodeAt(0))).split(":");
    return [esit(k, process.env.TEKLIF_KULLANICI || "kisa"), esit(p.join(":"), parola)].every(Boolean);
  } catch {
    return false; // bozuk başlık
  }
}
