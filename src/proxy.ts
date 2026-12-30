import { NextResponse, type NextRequest } from "next/server";
import { parolaVar, yetkili } from "@/server/yetki";

/**
 * Basit parola koruması (HTTP Basic Auth). Vercel'de TEKLIF_PAROLA ortam
 * değişkeni tanımlıysa her istek kullanıcı adı ve parola ister; tanımlı değilse
 * koruma kapalıdır (o durumda ortak veri tabanı da çalışmaz). Kullanıcı adı
 * TEKLIF_KULLANICI (varsayılan: "kisa").
 */
export function proxy(request: NextRequest) {
  if (!parolaVar() || yetkili(request.headers.get("authorization"))) return NextResponse.next();
  return new NextResponse("Giriş gerekli", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Kisa Insaat On Teklif", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
