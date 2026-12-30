# Kısa İnşaat · Teklif Programı — Durum Belgesi

Bu belge, yeni bir oturumun "ne yaptık, nerede kaldık" sorusunu tek okumada
yanıtlaması içindir. Sohbet geçmişi taşınmaz; bilinmesi gereken her şey burada.
Son güncelleme: 30 Aralık 2026.

**Kullanıcı Türkçe konuşur, yanıtlar Türkçe olmalıdır.**

## Bir bakışta

| Ne | Durum |
| --- | --- |
| 1. modül: Teklif | Bitti, yayında |
| 2. modül: Maliyet | Tasarım konuşuluyor, kod yazılmadı (aşağıda "Nerede kaldık") |
| Yayın | https://kisa-teklif.vercel.app |
| Depo | `kaankisa-primeestate/kisa-teklif`, dal `main`; push edilince Vercel yayınlar |
| Test | `npm test`, 59 test |
| Parola | Henüz tanımlı değil, site herkese açık (kullanıcı "daha sonra yapalım" dedi) |

Kurumsal web sitesi (`kisa-insaat-web`) ayrı bir projedir, bu programla kod paylaşmaz.

## Programın amacı

Kentsel dönüşüme girecek bir bina için kat karşılığı ön teklif hazırlar:
imar durumunu alır, eski binayı tarif ettirir, imar ve yönetmelik sınırları
içinde yeni binayı kurgular, malik ile müteahhit arasında paylaştırır ve
maliklere verilecek 8 sayfalık PDF teklif dosyasını üretir.

## Ekran akışı

1. **İmar durumu.** Parsel, TAKS, KAKS, yençok, bahçe mesafeleri, parsel ölçüsü,
   kat yükseklikleri, alan katsayıları. İmar belgesi (PDF ya da fotoğraf)
   yüklenince form dolar.
2. **Mevcut bina.** Kat kat tarif: normal kat, zemin, bodrum, çatı; her katta
   daire ve dükkânlar, cephe, ortak alanlar. İstenirse tek tek bölüm listesi.
3. **Paylaşım ve yeni bina.** Malik oranı, dağıtım yöntemi, m² satışı, katta
   daire, artan alan seçimi, yönetmelik denetimi, kat planı şemaları,
   alternatif karşılaştırması, oranın sınanması (müteahhit kârı).
4. **Teklif dosyası.** Ticari şartlar, firma bilgisi, 8 sayfalık dosya.
   PDF tarayıcının yazdırma penceresiyle alınır (A4).

## Hesap yöntemi

| Adım | Kural |
| --- | --- |
| Emsal hakkı | (tapu alanı × hisse − terk) × KAKS. KAKS 0 ise taban alanı × yençok |
| Brüt / net | Brüt = emsal × 1,30; net = brüt × 0,80 (değiştirilebilir) |
| Paylaşımdan önce | Giriş holü ve merdiven kulesi (varsayılan 12'şer m² emsal) düşülür |
| Malik havuzu | Kalan emsal × malik oranı; önce dükkânlar kendi alanını alır, kalanı dairelere |
| Dağıtım | Eski net m² oranında (varsayılan), eşit ya da arsa payı oranında |
| Yerleşim | Malikler alttan yukarı, müteahhit üst katlar ve çatı dubleksi; eski kat ve cepheye en yakın eşleştirme |
| m² satışı | Malik hedef nete ya da eski alanının bir oranına kadar satın alır; fiyat **net** m² üzerinden |
| Şerefiye | İsteğe bağlı; kat × cephe katsayısı, farkların toplamı sıfır |
| Bodrum | Otopark × 30 m² + sığınak + 60 m² teknik alan, ön tahmin |
| Müteahhit kârı | Satış + malik ödemesi − (inşaat + bodrum + kira + diğer giderler) |

### Tek kat plağı

Zemin üstündeki bütün normal katlar aynı alandadır. 7 ve üzeri normal katlı
konutta kapalı çıkma yasak olduğu için (PAİY m.5/30-b) üst kat alttakinden
büyük olamaz; program hiçbir yükseklikte çıkma planlamaz. Aynı hizadaki
daireler her katta aynı ölçüdedir. Malikin hakkı ile aldığı daire arasındaki
fark `tipFarki` olarak durur ve malikler arasında parayla kapanır, toplamı sıfırdır.

### Artan ya da eksik alan

Program kendisi karar vermez, seçenekleri m² ve TL karşılığıyla gösterir.
Kararsız alan 2 m²'yi geçiyorsa teklif dosyası çıkmaz.

| Yol (`kurgu.artan`) | Ne yapar |
| --- | --- |
| `sat` | Bütün katlar büyür; malikler bedelini öder |
| `dukkan` | Zeminde müteahhit dükkânı, en az 20 m² emsal |
| `zeminDaire` | Zeminde müteahhit dairesi, en az 40 m² net |
| `dubleks` | Dubleksin çatı katı büyür, sınır kat alanının %41'i |
| `kat` | Daireler en çok %10 küçülür, bir kat fazla yapılır |
| `kucult` | Alan eksikse daireler en çok %10 küçülür |
| `birak` | Alandan vazgeçilir |

Birden fazla yol sırayla uygulanır. Uygun olmayan yol nedeniyle kapalı görünür.

## Yönetmelik denetimi

`src/engine/kurallar.ts`. Dayanak: Planlı Alanlar İmar Yönetmeliği (PAİY),
24.12.2026 değişikliği dahil; Kadıköy'de ayrıca plan notları. Sonuç dört
durumdan biridir: uygun, ihlal, teyit gerekli, projede sağlanacak.
**İhlal varken teklif dosyası kapanır.** Yönetmelik değişirse
`YONETMELIK_TARIHI` ile ilgili kurallar birlikte güncellenir.

Denetlenenler: kat adedi, emsal, TAKS, bahçeler, parsel genişlik ve derinliği,
kapalı çıkma, emsal harici alan (%30), kat ve zemin yüksekliği, en küçük konut,
çatı katı, zeminde ticaret, asansör, su deposu, otopark, sığınak, kapıcı dairesi.

Bilinmesi gereken kabuller:

- **Eksik katlı binada bahçe** plandaki azami kata göre bırakılır (m.23/8).
  Belediye yapılan katı kabul ediyorsa 1. aşamada kutu işaretlenir. Kadıköy'ün
  hangisini istediği kullanıcıya soruldu, **yanıt bekleniyor**.
- **Zeminde dükkân** için yol boyu ticaret kararı gerekir; teyit edilmediyse uyarı verir.
- Parsel dikdörtgen kabul edilir. Parsel cephesi ve derinliği dosya için zorunludur.
- Oda planı, merdiven, kot, yangın ve deprem hesapları denetlenmez.

## Kod haritası

| Yol | İçerik |
| --- | --- |
| `src/engine/types.ts` | Bütün girdi ve sonuç tipleri |
| `src/engine/hesap.ts` | Hesap motoru: `hesapla`, `artanSecenekleri`, `alternatifler`, `fizibilite`, `oranTablosu` |
| `src/engine/kurallar.ts` | Yönetmelik denetimi: `denetle`, `parselKurallari` |
| `src/engine/bina.ts` | Kat kat tarif ile bölüm listesi arasında çeviri |
| `src/engine/bos.ts` | Boş başlangıç ve aşama aşama zorunlu alanlar |
| `src/engine/imarOku.ts` | İmar belgesi metninden değer çıkarma |
| `src/components/Uygulama.tsx` | Ana ekran, form ve aşama geçişi |
| `src/components/Asamalar.tsx` | Aşama sonuçları |
| `src/components/ArtanAlan.tsx`, `Denetim.tsx`, `Alternatifler.tsx`, `Cizimler.tsx` | 3. aşamanın kartları ve şemalar |
| `src/components/BinaTarif.tsx`, `ImarYukle.tsx` | Mevcut bina tarifi, imar belgesi yükleme |
| `src/components/TeklifDosyasi.tsx`, `src/app/dosya.css` | 8 sayfalık dosya ve baskı düzeni |
| `src/components/ui.tsx`, `Alanlar.tsx` | Ortak kart, rozet, düğme ve giriş alanları |
| `src/proxy.ts` | Parola koruması (`TEKLIF_PAROLA`, `TEKLIF_KULLANICI`) |

Hesap motoru arayüzden bağımsızdır; yeni kural önce motora ve teste yazılır.
Girdiler yalnızca tarayıcıda durur (`localStorage`, `kisa-teklif:girdi:v2`), sunucuya gitmez.

## Verilmiş kararlar

- Program **boş açılır**, örnek veri göstermez. Örnekler yalnızca testlerdedir.
- Belgeden okunamayan ya da emin olunamayan değer **işaretlenir**, kullanıcı onaylar.
- Program imar ve yönetmelik dışına **hiçbir şekilde** çıkmaz.
- Fiyatlar **net** m² üzerindendir. Bölge satış fiyatı kullanıcıya göre 200-220 bin TL/m².
- Maliyet ve kâr maliklere giden dosyaya **girmez**.
- Kişisel veri (malik adı, telefon, adres) programa ve depoya **girmez**; bölümler numarayla izlenir.
- Kullanıcının verdiği gerçek teklifler yöntemi öğrenmek içindir, hata aranmaz.
- Arayüz: tek vurgu lacivert `#1E3A8A`; malik yeşil, müteahhit gül, dükkân
  kehribar, ortak alan gri. Emoji yok. Telefon ve tablette de çalışır.
- Commit mesajları Türkçe, ne ve **neden** yapıldığını anlatır.

## Sınama

`npm test`: gerçek örnekler (Bostancı 3210/54, 672/39 hisseli parsel) ve 4.032
kurguluk tarama. Tarama şunları güvenceye alır: normal katlar eşittir, hatasız
sonuçta hiçbir sınır aşılmaz, emsal ve para toplamı korunur, her malik yerleşir.
Yayından önce ayrıca `npx tsc --noEmit`, `npm run lint`, `npm run build`.

## Teklif modülünde açık işler

1. Vercel'de `TEKLIF_PAROLA` tanımlanması.
2. Kadıköy'ün eksik katlı binada bahçe esası (yukarıda).
3. Maliklere ödeme planı tablosu.
4. Müteahhit için bağımsız çatı dairesi.
5. Eski ruhsat hakkıyla (yeni plan yerine) hesap.
6. Bugünkü maliyet satırı bodrumu aynı m² fiyatından ayrıca ekliyor. Maliyet
   modülü gelince bu satır onun sonucunu kullanacak.

## Nerede kaldık: 2. modül, maliyet

Kullanıcının tarifi (30 Aralık 2026): belirli bir binanın maliyeti değil,
**genel bir maliyet hesaplama programı** isteniyor.

- Bina, teklif modülünden de gelebilir, tamamen başka bir bina da olabilir.
- İşler aşama aşama ilerler: kaba inşaat, elektrik, mekanik, doğrama, mermer
  ve diğer bütün işler; sonunda icmal.
- Birim fiyatlar piyasadan otomatik çekilir; ulaşılamayan fiyat kullanıcıdan istenir.
- Otomatik gelenler dahil her değer değiştirilebilir. Değiştirilmiyorsa kullanıcı **onaylar**.
- Önce program tarif edilecek, birlikte karar verilecek, sonra kod yazılacak.

Kaynak denemesi: Çevre Bakanlığı her ay güncel rayiç ve birim fiyat listesi
yayımlıyor (`yfk.csb.gov.tr`), ama geliştirme ortamından sunucu bağlantıyı
kesti. Vercel'den erişilip erişilmediği denenmedi; kod yazılırken ilk iş bu.

## Belgeler

- [Teklif yöntemi](https://claude.ai/artifact/1u8wdGxjTpReesoSmggW9t)
- [Ön teklif şablonu](https://claude.ai/artifact/2FjGmEhb5ZBKP2q2X3zLUC)
- [Eksik analizi raporu](https://claude.ai/artifact/L8tFtXD6UeKr4w9GVmoqVL)
- [Maliyet: yöntem araştırması](https://claude.ai/artifact/7WSyJXwbwi8WJUExd966XZ)
