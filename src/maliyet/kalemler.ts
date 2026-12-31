import { yapiDenetim } from "./yapiDenetim";
import type { Bina, KalemTanim, Miktar } from "./tipler";

export const ASAMALAR = [
  { no: 1, ad: "Yıkım, hafriyat ve zemin", kisa: "Hafriyat" },
  { no: 2, ad: "Kaba inşaat", kisa: "Kaba inşaat" },
  { no: 3, ad: "Duvar, sıva ve şap", kisa: "Duvar ve sıva" },
  { no: 4, ad: "Çatı ve yalıtım", kisa: "Çatı ve yalıtım" },
  { no: 5, ad: "Dış cephe", kisa: "Dış cephe" },
  { no: 6, ad: "Doğrama ve korkuluk", kisa: "Doğrama" },
  { no: 7, ad: "Mekanik tesisat", kisa: "Mekanik" },
  { no: 8, ad: "Elektrik ve zayıf akım", kisa: "Elektrik" },
  { no: 9, ad: "Asansör", kisa: "Asansör" },
  { no: 10, ad: "Mermer ve granit", kisa: "Mermer" },
  { no: 11, ad: "Seramik, parke, boya ve tavan", kisa: "İnce işler" },
  { no: 12, ad: "Mutfak, banyo ve iç kapı", kisa: "Mobilya" },
  { no: 13, ad: "Çevre düzeni ve otopark", kisa: "Çevre" },
  { no: 14, ad: "Proje, denetim, harç ve şantiye", kisa: "Proje ve şantiye" },
] as const;

export const f = (x: number, d = 1) => x.toLocaleString("tr-TR", { maximumFractionDigits: d });
const m = (deger: number | undefined, aciklama: string): Miktar => ({ deger: deger === undefined || !Number.isFinite(deger) ? undefined : Math.round(deger * 100) / 100, aciklama });
const s = (x: number | undefined) => x ?? 0;
const toplu = (aciklama = "Bina için tek kalem, toplam bedel yazılır"): KalemTanim["miktar"] => () => m(1, aciklama);
const daire = (b: Bina) => m(s(b.daire), `${s(b.daire)} daire`);
const banyo = (b: Bina) => m(s(b.banyo), `Binadaki toplam ${s(b.banyo)} banyo ve WC`);
const alan: KalemTanim["miktar"] = (_, __, o) => m(o.toplam, `Yer üstü ${f(o.ustAlan)} + bodrum ${f(o.bodrum)} m²`);
const ay = (b: Bina) => m(s(b.sureAy), `İnşaat süresi ${s(b.sureAy)} ay`);
const merdiven = (b: Bina) => s(b.merdiven) || 1;
const merdivenEn = (b: Bina) => s(b.merdivenEn) || 1.2;
const konut = (b: Bina) => s(b.daire) > 0;
const bodrumlu = (b: Bina) => s(b.bodrumKat) > 0;

/**
 * Kalem kütüphanesi. Miktarı program binadan bulur ve nasıl bulduğunu yazar;
 * katsayılar Katsayi'dan gelir. Birim fiyat burada YOKTUR: onaylanmış fiyat,
 * piyasa sayfası ya da kullanıcıdan gelir. `id` değiştirilmez, ortak fiyatlar ona bağlıdır.
 */
export const KALEMLER: KalemTanim[] = [
  // 1
  { id: "yikim", asama: 1, ad: "Eski binanın yıkımı ve molozun atılması", birim: "m²", tek: "iscilik", varsa: (b) => s(b.yikimAlani) > 0, tarif: "Söküm, yıkım, moloz nakli ve döküm bedeli dahil. Hurda geliri düşülmüş net bedel.", miktar: (b) => m(b.yikimAlani, "Yıkılacak binanın inşaat alanı") },
  { id: "kazi", asama: 1, ad: "Temel kazısı", birim: "m³", tek: "iscilik", tarif: "Makineyle kazı ve kamyona yükleme.", miktar: (_, __, o) => m(o.kazi, `Temel ${f(o.temelAlani)} m² + çevrede 1 m çalışma payı, derinlik ${f(o.kaziDerinlik, 2)} m`) },
  { id: "hafriyat-nakil", asama: 1, ad: "Hafriyat nakliyesi ve döküm", birim: "m³", tek: "iscilik", tarif: "Kabarmış toprağın kamyonla taşınması, döküm sahası bedeli dahil.", miktar: (_, k, o) => m(o.kazi * k.kabarma, `${f(o.kazi)} m³ kazı × ${f(k.kabarma, 2)} kabarma`) },
  { id: "iksa", asama: 1, ad: "İksa", birim: "m²", varsa: (b) => b.iksa, tarif: "Kazı yüzeyi m² bedeli. Sistemi (kazıklı, püskürtme beton, ankraj) zemin etüdü belirler.", miktar: (_, __, o) => m(o.temelCevre * o.kaziDerinlik, `Temel çevresi ${f(o.temelCevre)} m × derinlik ${f(o.kaziDerinlik, 2)} m`) },
  { id: "zemin-iyilestirme", asama: 1, ad: "Zemin iyileştirme", birim: "m", varsa: (b) => b.zeminIyilestirme, tarif: "Fore kazık ya da jet grout metresi, donatı ve beton dahil.", miktar: () => m(undefined, "Adet ve boy zemin etüdünden gelir, elle yazın") },
  { id: "dolgu", asama: 1, ad: "Temel çevresi dolgusu ve sıkıştırma", birim: "m³", tarif: "Seçme malzemeyle geri dolgu.", miktar: (_, __, o) => m(Math.max(0, o.kazi - o.temelAlani * o.kaziDerinlik), "Çalışma payının geri doldurulan hacmi") },
  // 2
  { id: "grobeton", asama: 2, ad: "Grobeton C16", birim: "m³", fire: 0.05, piyasa: "grobeton", tarif: "10 cm temizlik betonu.", miktar: (_, __, o) => m((o.temelAlani + o.temelCevre * 0.5) * 0.1, `Temel ${f(o.temelAlani)} m² + 50 cm taşma, 10 cm kalınlık`) },
  { id: "beton-temel", asama: 2, ad: "Radye temel betonu C35", birim: "m³", fire: 0.05, piyasa: "c35", tarif: "Hazır beton, şantiye teslim. İşçilik: döküm, yerleştirme ve kür.", miktar: (_, __, o) => m(o.radye, `Temel ${f(o.temelAlani)} m² × ${f(o.temelKalinlik, 2)} m radye`) },
  { id: "beton-ust", asama: 2, ad: "Kolon, perde ve döşeme betonu C35", birim: "m³", fire: 0.05, piyasa: "c35", tarif: "Hazır beton, şantiye teslim. İşçilik: döküm, yerleştirme ve kür.", miktar: (_, k, o) => m(Math.max(o.toplam * k.beton * 0.5, o.beton - o.radye), `Toplam ${f(o.toplam)} m² × ${f(k.beton, 2)} m³/m² eksi radye ${f(o.radye)} m³ (en az yarısı üst yapıda)`) },
  { id: "pompa", asama: 2, ad: "Beton pompası", birim: "m³", tek: "malzeme", piyasa: "pompa", tarif: "m³ başına pompa bedeli. Beton fiyatınıza dahilse 0 yazın.", miktar: (_, k, o) => m(o.radye + Math.max(o.toplam * k.beton * 0.5, o.beton - o.radye), "Temel ve üst yapı betonunun toplamı") },
  { id: "demir", asama: 2, ad: "Betonarme demiri", birim: "ton", fire: 0.04, piyasa: "demir", tarif: "B420C nervürlü. İşçilik: kesme, bükme ve bağlama.", miktar: (_, k, o) => m((o.toplam * k.demir) / 1000, `Toplam ${f(o.toplam)} m² × ${f(k.demir)} kg/m²`) },
  { id: "kalip", asama: 2, ad: "Betonarme kalıbı", birim: "m²", tarif: "Plywood kalıp; malzeme kullanım payı, iskelesi ve söküm dahil. Malzeme: kalıbın m² başına amortismanı ya da kirası.", miktar: (_, k, o) => m(o.toplam * k.kalip, `Toplam ${f(o.toplam)} m² × ${f(k.kalip, 2)} m²/m²`) },
  { id: "asmolen", asama: 2, ad: "Asmolen dolgu", birim: "m²", fire: 0.05, tarif: "Nervürlü döşeme dolgusu (EPS, bims ya da tuğla). Döşeme asmolen değilse kalemi çıkarın.", miktar: (_, __, o) => m(o.toplam, "Bütün kat döşemelerinin alanı") },
  { id: "is-iskelesi", asama: 2, ad: "Dış cephe iş iskelesi", birim: "m²", tek: "iscilik", tarif: "Güvenlikli cephe iskelesi; kira, kurulum ve söküm.", miktar: (_, __, o) => m(o.cephe, `Bina çevresi ${f(o.cevre)} m × yükseklik ${f(o.yukseklik)} m (çatı katı payı dahil)`) },
  // 3
  { id: "dis-duvar", asama: 3, ad: "Dış duvar, 15 cm gazbeton", birim: "m²", fire: 0.05, piyasa: "gazbeton15", tarif: "Blok ve örgü yapıştırıcısı.", miktar: (_, __, o) => m(o.doluCephe, `Cephe ${f(o.cephe)} m² eksi pencere ${f(o.pencere)} m²`) },
  { id: "ic-duvar", asama: 3, ad: "İç duvar, 10 cm gazbeton", birim: "m²", fire: 0.05, piyasa: "gazbeton10", tarif: "Blok ve örgü yapıştırıcısı.", miktar: (_, k, o) => m(o.icDuvar, `Yer üstü ${f(o.ustAlan)} m² × ${f(k.duvar, 2)} eksi dış duvar`) },
  { id: "lento", asama: 3, ad: "Lento ve hatıl", birim: "m", fire: 0.05, tarif: "Kapı ve pencere üstü lentolar.", miktar: (b, k, o) => m(s(b.daire) * k.icKapi * 1.2 + o.pencere / 1.5, "Kapı başına 1,20 m + pencere genişlikleri") },
  { id: "ic-siva", asama: 3, ad: "Duvar iç sıvası", birim: "m²", fire: 0.05, tarif: "Makine alçısı ve saten alçı; ıslak hacimde kara sıva.", miktar: (_, __, o) => m(o.icDuvar * 2 + o.doluCephe, "İç duvarın iki yüzü + dış duvarın iç yüzü") },
  { id: "tavan-siva", asama: 3, ad: "Tavan alçısı", birim: "m²", fire: 0.05, tarif: "Tavan alçı sıvası ve saten alçı.", miktar: (_, __, o) => m(o.ustAlan * 0.9, `Yer üstü ${f(o.ustAlan)} m² × 0,90`) },
  { id: "sap", asama: 3, ad: "Şap", birim: "m²", fire: 0.05, tarif: "5 cm tesviye şapı.", miktar: (_, k, o) => m(o.ustAlan * k.netBrut, `Yer üstü ${f(o.ustAlan)} m² × net/brüt ${f(k.netBrut, 2)}`) },
  { id: "ses-siltesi", asama: 3, ad: "Kat arası ses yalıtım şiltesi", birim: "m²", fire: 0.05, varsa: konut, tarif: "Şap altı darbe sesi şiltesi.", miktar: (_, __, o) => m(o.netKonut, "Dairelerin net alanı") },
  // 4
  { id: "temel-yalitim", asama: 4, ad: "Temel ve perde su yalıtımı, iki kat membran", birim: "m²", fire: 0.1, piyasa: "membran", tarif: "3 mm + 4 mm polyester membran, astar. İşçilik iki kat için.", miktar: (b, __, o) => m(o.temelAlani + o.temelCevre * (s(b.bodrumKat) * b.katYuksekligi + o.temelKalinlik), "Temel tabanı + bodrum perdelerinin dış yüzü") },
  { id: "yalitim-koruma", asama: 4, ad: "Yalıtım koruma levhası ve drenaj", birim: "m²", fire: 0.05, varsa: bodrumlu, tarif: "Perde koruması, drenaj levhası ve çevre drenaj borusu.", miktar: (b, __, o) => m(o.temelCevre * s(b.bodrumKat) * b.katYuksekligi, "Bodrum perdelerinin dış yüzü") },
  { id: "cati-tasiyici", asama: 4, ad: "Çatı taşıyıcısı ve OSB", birim: "m²", fire: 0.05, varsa: (b) => b.cati === "kiremit", tarif: "Çelik ya da ahşap çatı iskeleti, OSB kaplama.", miktar: (_, __, o) => m(o.taban * 1.25, `Taban ${f(o.taban)} m² × 1,25 eğim ve saçak payı`) },
  { id: "kiremit", asama: 4, ad: "Kiremit örtü", birim: "m²", fire: 0.05, varsa: (b) => b.cati === "kiremit", piyasa: "kiremit", tarif: "Kiremit, mahya ve tespit elemanları.", miktar: (_, __, o) => m(o.taban * 1.25, `Taban ${f(o.taban)} m² × 1,25 eğim ve saçak payı`) },
  { id: "cati-yalitim", asama: 4, ad: "Çatı su yalıtımı", birim: "m²", fire: 0.1, tarif: "Eğimli çatıda örtü altı membran, terasta iki kat membran ve koruma.", miktar: (b, __, o) => m(o.taban * (b.cati === "kiremit" ? 1.25 : 1.1), b.cati === "kiremit" ? "Çatı yüzeyi" : "Teras + parapet dönüşleri %10") },
  { id: "cati-isi", asama: 4, ad: "Çatı ısı yalıtımı", birim: "m²", fire: 0.05, tarif: "Taşyünü, camyünü ya da XPS levha.", miktar: (_, __, o) => m(o.taban, "Çatı altındaki kat alanı") },
  { id: "dere-inis", asama: 4, ad: "Çatı deresi ve yağmur inişleri", birim: "m", fire: 0.05, tarif: "Dere, iniş borusu ve süzgeç.", miktar: (_, __, o) => m(o.cevre + (Math.ceil(o.cevre / 20) || 1) * o.yukseklik, "Saçak çevresi + her 20 metrede bir iniş") },
  { id: "banyo-yalitim", asama: 4, ad: "Banyo ve balkon su yalıtımı", birim: "m²", fire: 0.05, varsa: konut, tarif: "Çimento esaslı sürme yalıtım, iki kat, köşe bandı dahil.", miktar: (b, k, o) => m(s(b.banyo) * k.banyoAlani * 1.4 + s(b.daire) * k.balkonMt * 1.2, `${s(b.banyo)} banyo zemini + duvar dönüşü, balkon şeridi (${f(o.tumKat, 0)} kat)`) },
  // 5
  { id: "mantolama", asama: 5, ad: "Isı yalıtımı (mantolama)", birim: "m²", fire: 0.05, tarif: { ekonomik: "6 cm EPS levha, sıva ve file dahil.", orta: "6 cm taşyünü levha, sıva ve file dahil.", ust: "8 cm taşyünü levha, sıva ve file dahil." }, miktar: (_, __, o) => m(o.doluCephe, "Dolu cephe alanı") },
  { id: "cephe-seramik", asama: 5, ad: "Cephe seramiği ya da kaplaması", birim: "m²", fire: 0.08, tarif: { ekonomik: "Yapıştırma cephe seramiği.", orta: "Büyük ebat porselen cephe seramiği, mekanik tespitli.", ust: "Doğal taş ya da havalandırmalı büyük plaka cephe." }, miktar: (_, k, o) => m(o.doluCephe * k.cepheKaplama, `Dolu cephe ${f(o.doluCephe)} m² × %${f(k.cepheKaplama * 100)}`) },
  { id: "cephe-boya", asama: 5, ad: "Dış cephe boyası", birim: "m²", fire: 0.05, tarif: "Dekoratif kaplama, astar ve iki kat silikonlu boya.", miktar: (_, k, o) => m(o.doluCephe * (1 - k.cepheKaplama), "Kaplanmayan dolu cephe") },
  { id: "sove", asama: 5, ad: "Söve ve kat silmesi", birim: "m", fire: 0.05, tarif: "Pencere çevresi söve.", miktar: (_, __, o) => m((o.pencere / 2.25) * 6, "2,25 m² pencere başına 6 m çevre") },
  // 6
  { id: "pencere", asama: 6, ad: "Pencere ve balkon kapısı doğraması", birim: "m²", tarif: { ekonomik: "Beyaz PVC profil, aksesuar dahil, cam hariç.", orta: "Renkli PVC profil, aksesuar dahil, cam hariç.", ust: "Isı yalıtımlı alüminyum sürme sistem, cam hariç." }, miktar: (_, k, o) => m(o.pencere, `Cephe ${f(o.cephe)} m² × %${f(k.acilik * 100)}`) },
  { id: "cam", asama: 6, ad: "Isıcam", birim: "m²", tarif: { ekonomik: "4+16+4 çift cam.", orta: "Isı ve güneş kontrol kaplamalı çift cam.", ust: "Kaplamalı üçlü ya da lamine çift cam." }, miktar: (_, __, o) => m(o.pencere * 0.8, "Doğramanın %80'i cam") },
  { id: "panjur", asama: 6, ad: "Motorlu panjur", birim: "m²", varsa: (b) => b.panjur, tarif: "Alüminyum panjur, kutu ve motor dahil.", miktar: (_, __, o) => m(o.pencere, "Pencere alanı") },
  { id: "balkon-korkuluk", asama: 6, ad: "Balkon korkuluğu", birim: "m", varsa: konut, tarif: { ekonomik: "Alüminyum dikmeli korkuluk.", orta: "Alüminyum ve cam korkuluk.", ust: "Gizli profilli lamine cam korkuluk." }, miktar: (b, k) => m(s(b.daire) * k.balkonMt, `${s(b.daire)} daire × ${f(k.balkonMt)} m`) },
  { id: "merdiven-korkuluk", asama: 6, ad: "Merdiven korkuluğu", birim: "m", tarif: "Alüminyum merdiven korkuluğu.", miktar: (b, __, o) => m(merdiven(b) * o.merdivenKol * (o.basamak * 0.3 * 1.2 + 1), `${merdiven(b)} merdiven × ${f(o.merdivenKol, 0)} kat arası, basamak boyundan`) },
  { id: "celik-kapi", asama: 6, ad: "Çelik kapı", birim: "adet", varsa: konut, tarif: { ekonomik: "Standart çelik kapı, takılmış.", orta: "Ses ve ısı yalıtımlı, kaplamalı çelik kapı.", ust: "Yüksek güvenlik sınıfı, özel kaplama çelik kapı." }, miktar: daire },
  { id: "bina-kapisi", asama: 6, ad: "Bina giriş kapısı", birim: "adet", tarif: "Camlı alüminyum ya da çelik giriş kapısı, otomatik kilitli.", miktar: () => m(1, "Bir ana giriş") },
  { id: "yangin-kapisi", asama: 6, ad: "Yangın kapısı", birim: "adet", tarif: "Kapı kapatıcı ve kasa dahil.", miktar: (b, __, o) => m(merdiven(b) * o.tumKat, `${merdiven(b)} merdiven × ${f(o.tumKat, 0)} kat, birer kapı. Hol ve teknik oda kapılarını projeden ekleyin`) },
  { id: "vitrin", asama: 6, ad: "Dükkân vitrini", birim: "m²", varsa: (b) => s(b.dukkan) > 0, tarif: "Alüminyum vitrin doğraması ve cam.", miktar: (b, __, o) => m(o.en * b.katYuksekligi * 0.8, `Ön cephe ${f(o.en)} m × kat yüksekliğinin %80'i`) },
  { id: "garaj-kapisi", asama: 6, ad: "Otopark kapısı", birim: "adet", varsa: bodrumlu, tarif: "Motorlu seksiyonel ya da sarmal kapı.", miktar: () => m(1, "Bir otopark girişi") },
  // 7
  { id: "sihhi-tesisat", asama: 7, ad: "Temiz ve pis su tesisatı", birim: "hacim", varsa: konut, tarif: "Banyo ya da mutfak başına boru, ek parça ve sessiz pis su borusu; kolonlar dahil.", miktar: (b) => m(s(b.banyo) + s(b.daire), `${s(b.banyo)} banyo ve WC + ${s(b.daire)} mutfak`) },
  { id: "vitrifiye", asama: 7, ad: "Vitrifiye ve gömme rezervuar", birim: "takım", varsa: konut, tarif: { ekonomik: "Yerli seri: klozet, lavabo, rezervuar.", orta: "Asma klozet, gömme rezervuar, tezgah üstü lavabo.", ust: "Üst seri asma klozet, gömme rezervuar ve lavabo." }, miktar: banyo },
  { id: "armatur", asama: 7, ad: "Banyo armatürleri", birim: "takım", varsa: konut, tarif: { ekonomik: "Lavabo ve duş bataryası.", orta: "Orta seri batarya ve duş sistemi.", ust: "Ankastre batarya ve tepe duşu." }, miktar: banyo },
  { id: "isitma-kombi", asama: 7, ad: "Kombi", birim: "adet", varsa: (b) => konut(b) && b.isitma === "kombi", tarif: "Yoğuşmalı kombi, baca ve montaj seti.", miktar: daire },
  { id: "isitma-merkezi", asama: 7, ad: "Merkezi kazan dairesi ve ısı payölçer", birim: "daire", varsa: (b) => konut(b) && b.isitma === "merkezi", tarif: "Yoğuşmalı kazan, pompa, boyler ve ısı istasyonunun daire başına bedeli.", miktar: daire },
  { id: "isitma-tesisat", asama: 7, ad: "Isıtma tesisatı", birim: "m²", varsa: konut, tarif: { ekonomik: "Panel radyatör ve mobil sistem borular.", orta: "Panel radyatör, havlupan ve mobil sistem borular.", ust: "Yerden ısıtma, kolektör ve oda termostatları." }, miktar: (_, __, o) => m(o.netKonut, "Dairelerin net alanı") },
  { id: "dogalgaz", asama: 7, ad: "Doğalgaz tesisatı", birim: "daire", varsa: konut, tarif: "Kolon, daire içi hat, proje ve gaz açımı.", miktar: daire },
  { id: "havalandirma", asama: 7, ad: "Banyo ve mutfak havalandırması", birim: "adet", varsa: konut, tarif: "Aspiratör, kanal ve şaft bağlantısı.", miktar: (b) => m(s(b.banyo) + s(b.daire), "Banyo ve WC + mutfak sayısı") },
  { id: "klima-altyapi", asama: 7, ad: "Klima altyapısı", birim: "daire", varsa: konut, tarif: "Bakır boru, drenaj ve elektrik hattı. Cihaz hariç.", miktar: daire },
  { id: "hidrofor", asama: 7, ad: "Su deposu ve hidrofor", birim: "takım", tarif: "Kullanım ve yangın deposu, pompalar.", miktar: toplu() },
  { id: "yangin-dolabi", asama: 7, ad: "Yangın dolabı ve kolonu", birim: "adet", tarif: "Dolap, boru ve vana. Zorunluluğu yüksekliğe göre projeden bakın.", miktar: (_, __, o) => m(o.tumKat, "Her katta bir dolap") },
  { id: "sprinkler", asama: 7, ad: "Otopark sprinkler ve havalandırması", birim: "m²", varsa: bodrumlu, tarif: "Sprinkler, jet fan ya da kanal. Zorunluluğu projeden bakın.", miktar: (_, __, o) => m(o.bodrum, "Bodrum alanı") },
  // 8
  { id: "daire-elektrik", asama: 8, ad: "Daire elektrik tesisatı", birim: "m²", varsa: konut, tarif: { ekonomik: "Kablo, buat, standart anahtar ve priz.", orta: "Halojensiz kablo, orta seri anahtar ve priz.", ust: "Üst seri anahtar ve priz, akıllı ev altyapısı." }, miktar: (_, __, o) => m(o.netKonut, "Dairelerin net alanı") },
  { id: "daire-pano", asama: 8, ad: "Daire panosu ve sayaç yeri", birim: "adet", varsa: konut, tarif: "Sigorta, kaçak akım rölesi ve pano.", miktar: daire },
  { id: "ana-pano", asama: 8, ad: "Ana pano ve kolon hatları", birim: "takım", tarif: "Ana dağıtım panosu, kolon kabloları, tava.", miktar: toplu() },
  { id: "aydinlatma", asama: 8, ad: "Ortak alan aydınlatması", birim: "m²", tarif: "Sensörlü LED armatür ve acil aydınlatma.", miktar: (_, __, o) => m(o.ortakZemin + o.bodrum, "Merdiven ve hol + bodrum") },
  { id: "topraklama", asama: 8, ad: "Topraklama ve yıldırımdan korunma", birim: "takım", tarif: "Temel topraklama, eş potansiyel, paratoner.", miktar: toplu() },
  { id: "diafon", asama: 8, ad: "Görüntülü diafon", birim: "adet", varsa: konut, tarif: "Daire monitörü, kapı ünitesi payı ve kablo.", miktar: daire },
  { id: "tv-data", asama: 8, ad: "TV, telefon ve internet altyapısı", birim: "daire", varsa: konut, tarif: "Uydu santrali payı, fiber ve veri kablosu.", miktar: daire },
  { id: "kamera", asama: 8, ad: "Kamera ve güvenlik sistemi", birim: "takım", tarif: "Kameralar, kayıt cihazı ve kablo.", miktar: toplu() },
  { id: "yangin-algilama", asama: 8, ad: "Yangın algılama sistemi", birim: "m²", tarif: "Dedektör, buton, siren ve santral.", miktar: (_, __, o) => m(o.ortakZemin + o.bodrum, "Merdiven ve hol + bodrum") },
  { id: "jenerator", asama: 8, ad: "Jeneratör", birim: "takım", tarif: "Cihaz, transfer panosu ve montaj. Yoksa çıkarın.", miktar: toplu() },
  { id: "arac-sarj", asama: 8, ad: "Elektrikli araç şarj altyapısı", birim: "takım", varsa: bodrumlu, tarif: "Hat, pano ve priz altyapısı.", miktar: toplu() },
  // 9
  { id: "asansor", asama: 9, ad: "Asansör", birim: "durak", varsa: (b) => b.asansor > 0, tarif: { ekonomik: "Standart kabinli asansör; toplam teklif / durak sayısı.", orta: "Makine dairesiz, paslanmaz kabinli asansör; toplam teklif / durak sayısı.", ust: "Üst sınıf hız ve kabin; toplam teklif / durak sayısı." }, miktar: (b, __, o) => m(b.asansor * o.tumKat, `${b.asansor} asansör × ${f(o.tumKat, 0)} durak`) },
  { id: "asansor-tescil", asama: 9, ad: "Asansör proje, etiket ve tescil", birim: "adet", varsa: (b) => b.asansor > 0, tek: "iscilik", tarif: "Avan ve uygulama projesi, ilk kontrol ve tescil.", miktar: (b) => m(b.asansor, `${b.asansor} asansör`) },
  // 10
  { id: "basamak", asama: 10, ad: "Merdiven basamağı ve rıhtı", birim: "m", fire: 0.08, tarif: { ekonomik: "3 cm yerli mermer basamak, 2 cm rıht.", orta: "3 cm seçme mermer basamak, 2 cm rıht.", ust: "3 cm granit ya da ithal taş basamak ve rıht." }, miktar: (b, __, o) => m(merdiven(b) * o.merdivenKol * o.basamak * merdivenEn(b), `${merdiven(b)} merdiven × ${f(o.merdivenKol, 0)} kat arası × ${o.basamak} basamak × ${f(merdivenEn(b), 2)} m kol genişliği`) },
  { id: "ortak-mermer", asama: 10, ad: "Sahanlık ve kat holü zemini", birim: "m²", fire: 0.08, tarif: { ekonomik: "2 cm yerli mermer.", orta: "2 cm seçme mermer.", ust: "2 cm granit ya da ithal taş." }, miktar: (_, k, o) => m(o.ortakZemin, `Yer üstü alanın %${f(k.ortakOran * 100)}'i`) },
  { id: "giris-duvar", asama: 10, ad: "Giriş holü duvar kaplaması", birim: "m²", fire: 0.08, tarif: "Mermer, granit ya da büyük plaka porselen.", miktar: (b, __, o) => m((o.ortakZemin / Math.max(1, o.tumKat)) * 0.8 * b.katYuksekligi, "Zemin kat holünün duvarları, yaklaşık") },
  { id: "denizlik", asama: 10, ad: "Pencere denizliği", birim: "m", fire: 0.08, tarif: "3 cm mermer denizlik.", miktar: (_, __, o) => m(o.pencere / 1.5, "Pencere alanı / 1,50 m ortalama yükseklik") },
  { id: "parapet", asama: 10, ad: "Parapet ve balkon harpuştası", birim: "m", fire: 0.08, tarif: "3 cm mermer harpuşta.", miktar: (b, k, o) => m((b.cati === "teras" ? o.cevre : 0) + s(b.daire) * k.balkonMt, "Balkon kenarı ve terasta parapet") },
  { id: "esik", asama: 10, ad: "Kapı eşiği", birim: "adet", fire: 0.05, varsa: konut, tarif: "Daire ve ıslak hacim kapılarına mermer eşik.", miktar: (b) => m(s(b.daire) + s(b.banyo), "Daire kapısı + banyo ve WC kapısı") },
  // 11
  { id: "zemin-seramik", asama: 11, ad: "Islak hacim ve mutfak zemin seramiği", birim: "m²", fire: 0.08, varsa: konut, tarif: { ekonomik: "60x60 yerli seramik, yapıştırıcı ve derz dahil.", orta: "60x120 porselen, yapıştırıcı ve derz dahil.", ust: "Büyük plaka ya da ithal porselen, yapıştırıcı ve derz dahil." }, miktar: (b, k) => m(s(b.banyo) * k.banyoAlani + s(b.daire) * k.mutfakAlani, `${s(b.banyo)} × ${f(k.banyoAlani)} m² banyo + ${s(b.daire)} × ${f(k.mutfakAlani)} m² mutfak`) },
  { id: "duvar-seramik", asama: 11, ad: "Banyo duvar seramiği", birim: "m²", fire: 0.08, varsa: konut, tarif: { ekonomik: "30x60 yerli seramik, yapıştırıcı ve derz dahil.", orta: "60x120 porselen, yapıştırıcı ve derz dahil.", ust: "Büyük plaka ya da ithal porselen, yapıştırıcı ve derz dahil." }, miktar: (b, k) => m(s(b.banyo) * k.banyoDuvar, `${s(b.banyo)} × ${f(k.banyoDuvar)} m²`) },
  { id: "balkon-seramik", asama: 11, ad: "Balkon seramiği", birim: "m²", fire: 0.08, varsa: konut, tarif: "Kaymaz dış mekân porseleni.", miktar: (b, k) => m(s(b.daire) * k.balkonMt * 1.2, `${s(b.daire)} daire × ${f(k.balkonMt)} m × 1,20 m derinlik`) },
  { id: "parke", asama: 11, ad: "Parke", birim: "m²", fire: 0.07, varsa: konut, tarif: { ekonomik: "8 mm laminat parke, şilte dahil.", orta: "14 mm lamine parke, şilte dahil.", ust: "Geniş lamel lamine ya da masif parke." }, miktar: (_, __, o) => m(o.netKonut - o.islakZemin, `Net ${f(o.netKonut)} m² eksi seramik zemin`) },
  { id: "supurgelik", asama: 11, ad: "Süpürgelik", birim: "m", fire: 0.07, varsa: konut, tarif: "Lake MDF süpürgelik.", miktar: (_, __, o) => m((o.netKonut - o.islakZemin) * 1.1, "Parke m² başına 1,10 m") },
  { id: "ic-boya", asama: 11, ad: "İç cephe duvar boyası", birim: "m²", fire: 0.05, tarif: "Astar ve iki kat su bazlı saten boya.", miktar: (b, k, o) => m(Math.max(0, o.icDuvar * 2 + o.doluCephe - s(b.banyo) * k.banyoDuvar), "Sıvalı duvar eksi banyo seramiği") },
  { id: "tavan-boya", asama: 11, ad: "Tavan boyası", birim: "m²", fire: 0.05, tarif: "Astar ve iki kat tavan boyası; bodrum dahil.", miktar: (_, __, o) => m(o.ustAlan * 0.9 + o.bodrum, "Yer üstü tavan + bodrum tavanı") },
  { id: "asma-tavan", asama: 11, ad: "Asma tavan", birim: "m²", fire: 0.05, tarif: "Alçıpan asma tavan; banyoda neme dayanıklı levha.", miktar: (b, k, o) => m(s(b.banyo) * k.banyoAlani + o.ortakZemin, "Banyolar + kat holleri") },
  { id: "kartonpiyer", asama: 11, ad: "Kartonpiyer", birim: "m", fire: 0.05, varsa: konut, tarif: "Alçı ya da poliüretan. İstenmiyorsa çıkarın.", miktar: (_, __, o) => m((o.netKonut - o.islakZemin) * 1.1, "Parke m² başına 1,10 m") },
  // 12
  { id: "mutfak-dolabi", asama: 12, ad: "Mutfak dolabı", birim: "m", varsa: konut, tarif: { ekonomik: "Alt ve üst dolap, melamin ya da membran kapak.", orta: "Alt ve üst dolap, lake ya da akrilik kapak, frenli aksam.", ust: "Özel üretim lake ya da cam kapak, ithal aksam." }, miktar: (b, k) => m(s(b.daire) * k.mutfakMt, `${s(b.daire)} daire × ${f(k.mutfakMt)} m`) },
  { id: "tezgah", asama: 12, ad: "Mutfak tezgahı ve eviye", birim: "m", fire: 0.05, varsa: konut, tarif: { ekonomik: "Laminat ya da yerli granit tezgah.", orta: "Kuvars yüzey tezgah.", ust: "Porselen ya da üst seri kuvars tezgah." }, miktar: (b, k) => m(s(b.daire) * k.mutfakMt, `${s(b.daire)} daire × ${f(k.mutfakMt)} m`) },
  { id: "ankastre", asama: 12, ad: "Ankastre set", birim: "takım", varsa: konut, tarif: "Fırın, ocak ve davlumbaz.", miktar: daire },
  { id: "banyo-dolabi", asama: 12, ad: "Banyo dolabı ve aynası", birim: "adet", varsa: konut, tarif: { ekonomik: "Hazır banyo dolabı.", orta: "Lake banyo dolabı ve aydınlatmalı ayna.", ust: "Özel üretim dolap, taş tezgah ve ayna." }, miktar: banyo },
  { id: "dusakabin", asama: 12, ad: "Duşakabin", birim: "adet", varsa: konut, tarif: "Temperli cam kabin ve duş teknesi ya da kanalı. Yalnız WC olanları düşün.", miktar: banyo },
  { id: "ic-kapi", asama: 12, ad: "İç kapı", birim: "adet", varsa: konut, tarif: { ekonomik: "Amerikan panel ya da PVC kaplı kapı, kasa ve pervaz.", orta: "Lake kapı, kasa, pervaz ve kol.", ust: "Gizli kasalı ya da tavana kadar lake kapı." }, miktar: (b, k) => m(s(b.daire) * k.icKapi, `${s(b.daire)} daire × ${f(k.icKapi)} kapı`) },
  { id: "vestiyer", asama: 12, ad: "Vestiyer ve gömme dolap", birim: "daire", varsa: konut, tarif: "Daire başına antre dolabı.", miktar: daire },
  // 13
  { id: "sert-zemin", asama: 13, ad: "Bahçe sert zemini", birim: "m²", fire: 0.05, tarif: "Kilit parke, andezit ya da doğal taş; altyapısı dahil.", miktar: (b, __, o) => m(Math.max(0, s(b.parselAlani) - o.taban) / 2, `Açık alan ${f(Math.max(0, s(b.parselAlani) - o.taban))} m², yarısı sert zemin`) },
  { id: "peyzaj", asama: 13, ad: "Yeşil alan ve bitkilendirme", birim: "m²", fire: 0.05, tarif: "Bitki toprağı, çim, ağaç ve sulama.", miktar: (b, __, o) => m(Math.max(0, s(b.parselAlani) - o.taban) / 2, "Açık alanın öteki yarısı") },
  { id: "bahce-duvari", asama: 13, ad: "Bahçe duvarı ve çit", birim: "m", tarif: "Duvar, harpuşta ve üstü çit ya da korkuluk.", miktar: (b) => m(Math.sqrt(s(b.parselAlani)) * 4, "Parsel çevresi, kare kabulü") },
  { id: "otopark-zemin", asama: 13, ad: "Otopark zemin kaplaması ve çizgileri", birim: "m²", fire: 0.05, varsa: bodrumlu, tarif: "Yüzey sertleştirici ya da epoksi, park çizgisi ve köşe koruma.", miktar: (_, __, o) => m(o.bodrum, "Bodrum alanı") },
  { id: "altyapi", asama: 13, ad: "Şehir şebekesi bağlantıları", birim: "takım", tek: "iscilik", tarif: "Su, kanal, elektrik, doğalgaz ve telefon bağlantı bedelleri.", miktar: toplu() },
  // 14
  { id: "proje", asama: 14, ad: "Mimari, statik, mekanik ve elektrik projeleri", birim: "m²", tek: "iscilik", tarif: "Bütün projelerin toplam bedeli / inşaat alanı.", miktar: alan },
  { id: "zemin-etudu", asama: 14, ad: "Zemin etüdü ve aplikasyon", birim: "takım", tek: "iscilik", tarif: "Sondaj, laboratuvar, rapor ve harita işleri.", miktar: toplu() },
  { id: "yapi-denetim", asama: 14, ad: "Yapı denetim bedeli", birim: "m²", tek: "iscilik", tarif: "Resmî birim maliyet × hizmet oranı, KDV hariç. Sonraki yıla kalan iş o yılın birim maliyetiyle ödenir.", resmi: yapiDenetim, miktar: alan },
  { id: "ruhsat", asama: 14, ad: "Ruhsat, harç ve iskân giderleri", birim: "takım", tek: "iscilik", tarif: "Belediye, kadastro, tapu ve noter. 6306 kapsamında bazı harçlar alınmaz; belediyeye sorun.", miktar: toplu() },
  { id: "sgk", asama: 14, ad: "SGK asgari işçilik fark primi", birim: "takım", tek: "iscilik", tarif: "Bildirilen işçilik asgari orana yetmezse ödenecek fark. Mali müşavirinize hesaplatın; yoksa 0 yazın.", miktar: toplu() },
  { id: "sigorta", asama: 14, ad: "Bütün riskler ve sorumluluk sigortası", birim: "takım", tek: "iscilik", tarif: "Poliçe primi.", miktar: toplu() },
  { id: "santiye-kurulum", asama: 14, ad: "Şantiye kurulumu ve çevre güvenliği", birim: "takım", tarif: "Şantiye perdesi, konteyner, geçici elektrik ve su.", miktar: toplu() },
  { id: "santiye-ekip", asama: 14, ad: "Şantiye şefi, formen ve bekçi", birim: "ay", tek: "iscilik", tarif: "Ekibin aylık toplam maliyeti, SGK dahil.", miktar: ay },
  { id: "isg", asama: 14, ad: "İş güvenliği uzmanı ve malzemesi", birim: "ay", tek: "iscilik", tarif: "Aylık hizmet bedeli ve koruyucu malzeme.", miktar: ay },
  { id: "vinc", asama: 14, ad: "Vinç ve yük asansörü", birim: "ay", tek: "iscilik", tarif: "Aylık kira, operatör ve yakıt.", miktar: (b) => m(Math.ceil(s(b.sureAy) * 0.6), `${s(b.sureAy)} ayın %60'ı`) },
  { id: "santiye-tuketim", asama: 14, ad: "Şantiye elektrik, su ve temizlik", birim: "ay", tek: "iscilik", tarif: "Aylık fatura, moloz ve temizlik giderleri.", miktar: ay },
  { id: "son-temizlik", asama: 14, ad: "Teslim öncesi temizlik", birim: "m²", tek: "iscilik", tarif: "İnce inşaat temizliği.", miktar: alan },
];
