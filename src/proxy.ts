import { NextResponse, type NextRequest } from "next/server";

/**
 * Basit parola koruması (HTTP Basic Auth). Vercel'de TEKLIF_PAROLA ortam
 * değişkeni tanımlıysa her istek kullanıcı adı ve parola ister; tanımlı değilse
 * (yerelde geliştirirken) koruma kapalıdır. Kullanıcı adı TEKLIF_KULLANICI
 * (varsayılan: "kisa").
 */
export function proxy(request: NextRequest) {
  const parola = process.env.TEKLIF_PAROLA;
  if (!parola) return NextResponse.next();
  const kullanici = process.env.TEKLIF_KULLANICI || "kisa";

  const baslik = request.headers.get("authorization") ?? "";
  if (baslik.startsWith("Basic ")) {
    try {
      const [k, ...p] = atob(baslik.slice(6)).split(":");
      if (esit(k, kullanici) && esit(p.join(":"), parola)) return NextResponse.next();
    } catch {
      // bozuk başlık: aşağıda yeniden sorulur
    }
  }
  return new NextResponse("Giriş gerekli", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Kisa Insaat On Teklif", charset="UTF-8"' },
  });
}

/** Uzunluktan bağımsız sürede karşılaştırma. */
function esit(a: string, b: string): boolean {
  let fark = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) fark |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return fark === 0;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
