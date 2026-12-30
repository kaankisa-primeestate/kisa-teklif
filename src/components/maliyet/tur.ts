import type { PiyasaFiyat } from "@/maliyet/tipler";

export type { AsamaToplami, Kalem } from "@/maliyet/tipler";
/** Kalem kimliğine göre piyasa kaydı */
export type PiyasaFiyatlarProp = Record<string, PiyasaFiyat | undefined>;
