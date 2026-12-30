import https from "node:https";
import tls from "node:tls";
import { ARA_SERTIFIKALAR } from "./araSertifikalar";

const EN_BUYUK = 40_000_000;

/** Yalnızca csb.gov.tr altındaki herkese açık dosyaları okur. */
export function csbIndir(adres: string, sureMs = 45_000): Promise<{ durum: number; veri: Buffer }> {
  const u = new URL(adres);
  if (u.protocol !== "https:" || !(u.hostname === "csb.gov.tr" || u.hostname.endsWith(".csb.gov.tr"))) return Promise.reject(new Error("Yalnızca csb.gov.tr okunabilir"));
  return new Promise((tamam, hata) => {
    const istek = https.get(u, { ca: [...tls.rootCertificates, ...ARA_SERTIFIKALAR], headers: { "user-agent": "Mozilla/5.0", accept: "*/*" } }, (y) => {
      const l: Buffer[] = [];
      let boy = 0;
      y.on("data", (p: Buffer) => {
        boy += p.length;
        if (boy > EN_BUYUK) istek.destroy(new Error("Dosya beklenenden büyük"));
        else l.push(p);
      });
      y.on("end", () => tamam({ durum: y.statusCode ?? 0, veri: Buffer.concat(l) }));
      y.on("error", hata);
    });
    istek.setTimeout(sureMs, () => istek.destroy(new Error("Zaman aşımı")));
    istek.on("error", hata);
  });
}
