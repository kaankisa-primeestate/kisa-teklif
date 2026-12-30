import { alanOf, binaYuksekligi, CATI_ORANI, fmt, imarHesabi, kadikoyMu } from "./hesap";
import type { Kural, TeklifGirdisi, TeklifSonucu } from "./types";

/** Denetimin dayandığı metin: 24.12.2026 tarihli 33470 sayılı değişiklik dahil Planlı Alanlar İmar Yönetmeliği */
export const YONETMELIK_TARIHI = "24.12.2026";

const EPS = 0.01;
/** m.29: oturma 12 + yatak 9 + mutfak 3,30 + banyo ve tuvalet birlikte 3 m² */
const EN_AZ_KONUT = 27.3;

/** Parselin yapıya elverişliliği (m.6). Komşular yapılaşmışsa m.8/4 istisna tanıdığı için ihlal değil uyarıdır. */
export function parselKurallari(p: TeklifGirdisi["parsel"]): Kural[] {
  const l: Kural[] = [];
  const bitisik = (p.nizam ?? "").toLocaleLowerCase("tr").includes("bitişik");
  if (p.en && p.en > 0) {
    const bina = p.yencok <= 4 ? 6 : p.yencok <= 9 ? 6 + (p.yencok - 4) * 0.6 : 12;
    const enAz = bina + (bitisik ? 0 : 2 * (p.cekmeYan ?? (kadikoyMu(p) ? 4 : 3)));
    const tamam = p.en >= enAz - EPS;
    l.push({ madde: "PAİY m.6/2", ad: "Parsel genişliği", sinir: `en az ${fmt(enAz)} m`, deger: `${fmt(p.en)} m`, durum: tamam ? "uygun" : "uyari", aciklama: tamam ? undefined : "Parsel bu kat adedi için dar. Komşu parseller yapılaşmışsa m.8/4 istisnası belediyeye sorulmalı, değilse tevhit gerekir." });
  }
  if (p.boy && p.boy > 0) {
    const enAz = (p.cekmeOn ?? 5) + 13;
    const tamam = p.boy >= enAz - EPS;
    l.push({ madde: "PAİY m.6/3", ad: "Parsel derinliği", sinir: `en az ${fmt(enAz)} m`, deger: `${fmt(p.boy)} m`, durum: tamam ? "uygun" : "uyari", aciklama: tamam ? undefined : "Parsel derinliği asgari ölçünün altında; m.8/4 istisnası belediyeye sorulmalı." });
  }
  return l;
}

/** Tasarlanan binayı imar durumu ve yönetmelik sınırlarıyla karşılaştırır. "ihlal" teklif dosyasını kapatır. */
export function denetle(g: TeklifGirdisi, s: TeklifSonucu): Kural[] {
  const p = g.parsel;
  const k = g.katsayilar;
  const l: Kural[] = [];
  const ekle = (madde: string, ad: string, sinir: string, deger: string, durum: Kural["durum"], aciklama?: string) => l.push({ madde, ad, sinir, deger, durum, aciklama });
  const m2 = (x: number) => `${fmt(x)} m²`;
  const enUst = s.malikKatSayisi + s.muteahhitKatSayisi;
  const kat = 1 + enUst;
  const konut = s.yeniBolumler.filter((b) => b.tip !== "dukkan");
  const dukkan = s.yeniBolumler.filter((b) => b.tip === "dukkan");
  const taban = imarHesabi(p).tabanAlani;

  // İmar durumu
  ekle("İmar durumu, PAİY m.5/11", "Kat adedi", `en çok ${p.yencok}`, `${kat}`, kat > p.yencok ? "ihlal" : "uygun", kat > p.yencok ? `Kat adedi (${kat}) yençok sınırını (${p.yencok}) aşıyor.` : undefined);
  const emsalAsti = s.kullanilanEmsal > s.emsalHakki + EPS;
  ekle("İmar durumu, PAİY m.21", "Emsal", `en çok ${m2(s.emsalHakki)}`, m2(s.kullanilanEmsal), emsalAsti ? "ihlal" : "uygun", emsalAsti ? `Kullanılan emsal (${fmt(s.kullanilanEmsal)}) emsal hakkını (${fmt(s.emsalHakki)}) aşıyor.` : undefined);
  const oturan = s.katlar.filter((x) => x.kat <= enUst);
  const enGenis = oturan.reduce((a, b) => (b.brut > a.brut ? b : a), oturan[0]);
  const tabanAsti = enGenis.brut > taban + EPS;
  ekle("İmar durumu, PAİY m.20", "Taban alanı (TAKS)", `en çok ${m2(taban)}`, `${m2(enGenis.brut)} (${enGenis.ad})`, tabanAsti ? "ihlal" : "uygun", tabanAsti ? `${enGenis.ad} brütü ${m2(enGenis.brut)}; taban alanı sınırı ${m2(taban)}. Katta daire sayısını ya da daire alanını düşürün.` : undefined);

  // Bahçeler
  if (s.oturum) {
    const o = s.oturum;
    const asti = enGenis.brut > o.alan + EPS;
    ekle(kadikoyMu(p) ? "Kadıköy plan notu 10" : "PAİY m.23", "Bahçe mesafelerinden sonra oturum", `en çok ${m2(o.alan)} (yan ${fmt(o.yan)}, arka ${fmt(o.arka)} m)`, m2(enGenis.brut), asti ? "ihlal" : "uygun", asti ? `${enGenis.ad} brütü ${m2(enGenis.brut)}; bahçe mesafelerinden sonra en çok ${m2(o.alan)} kalıyor.` : undefined);
    if (kat < p.yencok)
      ekle("PAİY m.23/8, m.25", "Eksik katlı binada bahçe", `${p.yencok} kata göre`, p.bahceYapilanKat ? `${kat} kata göre` : `${p.yencok} kata göre`, p.bahceYapilanKat ? "uyari" : "uygun", p.bahceYapilanKat ? "Bahçeler yapılan kata göre alındı. Yönetmelik planın azami katını esas alır; belediyeden yazılı görüş alın." : undefined);
  } else {
    ekle(kadikoyMu(p) ? "Kadıköy plan notu 10" : "PAİY m.23", "Bahçe mesafeleri", "parsel ölçüsüne göre", "denetlenemedi", "uyari", "Parsel cephesi ve derinliği girilmeden binanın bahçelere sığıp sığmadığı bilinemez. 1. aşamada girin.");
  }
  l.push(...parselKurallari(p));

  // Çıkma ve kat plağı
  const normal = s.katlar.filter((x) => x.kat >= 1 && x.kat <= enUst).map((x) => x.brut);
  if (normal.length) {
    const fark = Math.max(...normal) - Math.min(...normal);
    ekle("PAİY m.5/30-b, m.41", "Kapalı çıkma", enUst >= 7 ? `yasak (zemin üstü ${enUst} kat)` : "bu programda planlanmaz", fark > 0.05 ? `katlar arası ${m2(fark)} fark` : `yok, ${normal.length} normal katın hepsi ${m2(normal[0])}`, fark > 0.05 ? "ihlal" : "uygun", fark > 0.05 ? "Normal katlar aynı büyüklükte değil." : undefined);
  }

  // Alan katsayısı
  const harici = k.brutEmsal - 1;
  ekle("PAİY m.5/8", "Emsal harici alan", "emsalin en çok %30'u", `%${fmt(harici * 100, 1)}`, harici > 0.3 + 1e-6 ? "uyari" : "uygun", harici > 0.3 + 1e-6 ? "%30'u aşan bölüm yalnızca yangın merdiveni ve güvenlik holü gibi maddede sayılan alanlardan oluşabilir." : undefined);
  if (p.kaks === 0 && p.taks > 0.4)
    ekle("PAİY m.5/6", "KAKS verilmemiş parselde hak", "taban en çok %40 × kat", `TAKS ${fmt(p.taks)}`, "uyari", "Planda TAKS açıkça yazmıyorsa emsal, %40 taban × kat adediyle sınırlıdır.");

  // Yükseklikler
  const ky = p.katYuksekligi || 3;
  const zy = p.zeminYuksekligi || 3;
  const kyUygun = ky <= 3.6 + 1e-9 && ky >= 2.6;
  ekle("PAİY m.28", "Normal kat yüksekliği", "en çok 3,60 m, iç yükseklik en az 2,60 m", `${fmt(ky)} m`, !kyUygun ? "ihlal" : ky < 2.8 ? "uyari" : "uygun", !kyUygun ? `Normal kat yüksekliği ${fmt(ky)} m olamaz.` : ky < 2.8 ? "Döşeme ve kaplama düşülünce iç yükseklik 2,60 m'nin altına inebilir." : undefined);
  const zUst = dukkan.length ? 4.5 : 3.6;
  // m.5/30-a "4.50 metreden az" der; dükkânlı zeminde sınırın kendisi de uygun değildir
  const zUygun = zy >= 2.6 && (dukkan.length ? zy < zUst : zy <= zUst + 1e-9);
  ekle(dukkan.length ? "PAİY m.5/30-a, m.28" : "PAİY m.28", "Zemin kat yüksekliği", dukkan.length ? "4,50 m'den az" : "en çok 3,60 m", `${fmt(zy)} m`, zUygun ? "uygun" : "ihlal", zUygun ? undefined : `Zemin kat yüksekliği ${fmt(zy)} m olamaz.`);
  const h = binaYuksekligi(p, kat);
  if (h > 21.5) ekle("PAİY m.4/1-aaaaa", "Yüksek yapı", "bina yüksekliği 21,50 m üstü", `yaklaşık ${fmt(h, 1)} m`, "bilgi", "Yangın yönetmeliğinin yüksek bina hükümleri uygulanır; kaçış merdivenleri projede yer ister.");

  // Bağımsız bölümler
  if (konut.length) {
    const kucuk = konut.reduce((a, b) => (b.alan.net < a.alan.net ? b : a));
    const alti = kucuk.alan.net < EN_AZ_KONUT;
    ekle("PAİY m.29", "En küçük konut", `en az ${fmt(EN_AZ_KONUT, 1)} m² net`, `${fmt(kucuk.alan.net, 1)} m² net`, alti ? "ihlal" : "uygun", alti ? `BB ${kucuk.no} (${fmt(kucuk.alan.net, 1)} m² net) zorunlu oda ölçülerini karşılamıyor.` : undefined);
  }
  const dubleks = konut.filter((b) => b.catiAlani);
  if (dubleks.length) {
    const buyuk = dubleks.some((b) => b.catiAlani!.emsal > b.alan.emsal - b.catiAlani!.emsal + EPS);
    const yanlisKat = dubleks.some((b) => b.kat !== enUst);
    const catiBrut = alanOf(s.catiEmsal, k).brut;
    const sinir = alanOf(s.katPlagi * CATI_ORANI, k).brut;
    const ihlal = buyuk || yanlisKat;
    ekle("PAİY m.40", "Çatı katı", `son kat dairesine bağlı, 5 m mahyada yaklaşık ${fmt(sinir, 0)} m²`, `${m2(catiBrut)}, ${dubleks.length} dubleks`, ihlal ? "ihlal" : catiBrut > sinir + EPS ? "uyari" : "uygun", ihlal ? "Çatı katı yalnızca son kattaki dairenin parçası olabilir ve o daireyi aşamaz." : catiBrut > sinir + EPS ? "Kırma çatı altında 1,80 m'den yüksek alan bu kadar çıkmayabilir; çatı biçimi ve plan notu belediyeden teyit edilmeli." : undefined);
  }
  if (dukkan.length) {
    ekle("PAİY m.19/1-f, m.51/5", "Zeminde ticaret", "plan ya da meclis kararı gerekir", g.kurgu.zeminTicaret ? "var olarak işaretlendi" : g.kurgu.zeminTicaret === false ? "yok olarak işaretlendi" : "teyit edilmedi", g.kurgu.zeminTicaret === false ? "ihlal" : g.kurgu.zeminTicaret ? "uygun" : "uyari", g.kurgu.zeminTicaret ? undefined : g.kurgu.zeminTicaret === false ? "Zeminde ticaret izni yokken dükkân planlanamaz; dükkân maliklerinin hakkı daireye çevrilmeli." : "Konut alanında dükkân için yol boyu ticaret kararı gerekir; belediyeden teyit edip soldaki seçimi yapın.");
    ekle("PAİY m.5/30-a, m.30/7", "Dükkânlı zeminde taşıyıcı sistem", "A12, A13, A14 ya da A15; asma kat yok", "projede sağlanacak", "bilgi", "Dükkân girişleri yalnızca yol cephesinden yapılır.");
  }

  // Projede yer tutan zorunluluklar
  const ustKonut = konut.filter((b) => b.kat > 0).length;
  const asansor = kat >= 10 || p.yencok >= 10 || ustKonut > 20 ? 2 : kat >= 4 ? 1 : 0;
  if (asansor) ekle("PAİY m.34", "Asansör", asansor === 2 ? "en az 2" : "en az 1", "projede sağlanacak", "bilgi", kat >= 10 ? "Biri sedye taşıyacak ölçüde: kabin en az 1,20 m ve 2,52 m²." : undefined);
  if (kat >= 7) ekle("PAİY m.32", "Işıklık (yapılırsa)", "dar kenar 2,00 m, 9,00 m²", "projede sağlanacak", "bilgi");
  const depo = Math.max(h > 21.5 ? 15 : 0, s.yeniBolumler.length < 10 ? 3 : 5) + Math.max(0, konut.length - 10) * 0.5;
  ekle("PAİY m.36", "Su deposu", `en az ${fmt(depo, 1)} m³`, "projede sağlanacak", "bilgi");
  ekle("Otopark Yönetmeliği, PAİY m.27", "Otopark ve sığınak", `${s.gereksinim.otopark} araç${s.gereksinim.siginak ? `, ${fmt(s.gereksinim.siginak, 0)} m² sığınak` : ""}`, s.gereksinim.bodrumKat ? `yaklaşık ${s.gereksinim.bodrumKat} bodrum kat` : `yaklaşık ${fmt(s.gereksinim.bodrumAlani, 0)} m² bodrum`, "bilgi");
  if (konut.length > 60) ekle("PAİY m.44", "Kapıcı dairesi", `${konut.length > 150 ? 1 + Math.ceil((konut.length - 150) / 150) : 1} adet, en az 50 m² brüt`, "alan ayrılmadı", "uyari", "60'tan fazla dairede kapıcı dairesi zorunludur; bodrum ya da zeminde yer ayrılmalı.");
  ekle("PAİY m.23/6", "Ağaç", "bahçenin her 30 m²'sine 1", `${Math.ceil(Math.max(0, s.arsaEsas - enGenis.brut) / 30)} ağaç`, "bilgi");
  return l;
}
