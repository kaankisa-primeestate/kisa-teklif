import type { NextRequest } from "next/server";
import { sorgu, veritabaniVar } from "@/server/veritabani";
import { parolaVar, yetkili } from "@/server/yetki";

// Ortak kayıtlar: maliyet projeleri ve onaylanan birim fiyatlar.
// Parola tanımlı değilken site herkese açıktır; o durumda bu uç hiçbir şey okumaz ve yazmaz.
export const dynamic = "force-dynamic";

const TURLER = ["maliyet", "fiyat"];
const EN_BUYUK = 1_000_000;

interface Satir {
  tur: string;
  id: string;
  veri: unknown;
  surum: number;
}

function engel(r: NextRequest) {
  // Okumada kurulum eksiği hata değil durumdur; yazma ise reddedilir
  const kurulum = { status: r.method === "GET" ? 200 : 503 };
  if (!parolaVar()) return Response.json({ durum: "parola-yok" }, kurulum);
  if (!yetkili(r.headers.get("authorization"))) return Response.json({ durum: "yetkisiz" }, { status: 401 });
  if (!veritabaniVar()) return Response.json({ durum: "veritabani-yok" }, kurulum);
}

const hata = (e: unknown) => {
  console.error("veri", e);
  return Response.json({ durum: "hata" }, { status: 500 });
};
const gecerli = (tur: unknown, id: unknown): boolean => TURLER.includes(tur as string) && typeof id === "string" && /^[\w@:-]{1,80}$/.test(id);

export async function GET(r: NextRequest) {
  const e = engel(r);
  if (e) return e;
  try {
    return Response.json({ durum: "bagli", kayitlar: await sorgu<Satir>("select tur, id, veri, surum from kisa_kayit") }, { headers: { "Cache-Control": "no-store" } });
  } catch (x) {
    return hata(x);
  }
}

/** `surum` okunan kaydın sürümüdür; arada başkası yazdıysa 409 ve güncel kayıt döner. Fiyatta son yazan geçerlidir. */
export async function PUT(r: NextRequest) {
  const e = engel(r);
  if (e) return e;
  if (!r.headers.get("content-type")?.startsWith("application/json")) return Response.json({ durum: "gecersiz" }, { status: 415 });
  const govde = await r.text();
  if (govde.length > EN_BUYUK) return Response.json({ durum: "buyuk" }, { status: 413 });
  let k: { tur?: unknown; id?: unknown; veri?: unknown; surum?: unknown };
  try {
    k = JSON.parse(govde);
  } catch {
    return Response.json({ durum: "gecersiz" }, { status: 400 });
  }
  if (!k || !gecerli(k.tur, k.id) || typeof k.veri !== "object" || !k.veri) return Response.json({ durum: "gecersiz" }, { status: 400 });
  const surum = Number.isInteger(k.surum) ? (k.surum as number) : 0;
  try {
    const yaz =
      k.tur === "fiyat"
        ? await sorgu<Satir>("insert into kisa_kayit (tur, id, veri) values ($1, $2, $3) on conflict (tur, id) do update set veri = excluded.veri, surum = kisa_kayit.surum + 1, guncel = now() returning tur, id, surum", [k.tur, k.id, JSON.stringify(k.veri)])
        : surum > 0
          ? await sorgu<Satir>("update kisa_kayit set veri = $3, surum = surum + 1, guncel = now() where tur = $1 and id = $2 and surum = $4 returning tur, id, surum", [k.tur, k.id, JSON.stringify(k.veri), surum])
          : await sorgu<Satir>("insert into kisa_kayit (tur, id, veri) values ($1, $2, $3) on conflict do nothing returning tur, id, surum", [k.tur, k.id, JSON.stringify(k.veri)]);
    if (yaz.length) return Response.json({ durum: "tamam", surum: yaz[0].surum });
    const [guncel] = await sorgu<Satir>("select tur, id, veri, surum from kisa_kayit where tur = $1 and id = $2", [k.tur, k.id]);
    return Response.json({ durum: "cakisma", kayit: guncel ?? null }, { status: 409 });
  } catch (x) {
    return hata(x);
  }
}

export async function DELETE(r: NextRequest) {
  const e = engel(r);
  if (e) return e;
  const tur = r.nextUrl.searchParams.get("tur");
  const id = r.nextUrl.searchParams.get("id");
  if (!gecerli(tur, id)) return Response.json({ durum: "gecersiz" }, { status: 400 });
  try {
    await sorgu("delete from kisa_kayit where tur = $1 and id = $2", [tur, id]);
    return Response.json({ durum: "tamam" });
  } catch (x) {
    return hata(x);
  }
}
