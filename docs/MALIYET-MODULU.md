# 2. modül: Maliyet

Genel bina maliyeti programı (`/maliyet`). Belirli bir binaya göre yazılmadı:
bina tekliften tek tuşla gelir ya da sıfırdan girilir. Kullanıcı tarifi
30 Aralık 2026'da onayladı.

## Akış

1. **Bina:** kat, alan, daire, banyo, cephe, kalite, seçenekler. Tekliften gelen
   binada banyo sayısı yoktur; uydurulmaz, sorulur.
2. **14 aşama:** hafriyat, kaba, duvar/sıva, çatı/yalıtım, cephe, doğrama,
   mekanik, elektrik, asansör, mermer, ince işler, mobilya, çevre, proje/şantiye.
3. **İcmal:** aşama toplamları, malzeme/işçilik ayrımı, genel gider, beklenmeyen,
   KDV, m² maliyeti. PDF, Excel. Tekliften gelen binada sonuç teklife yazılır.

## Kurallar

- Malzeme ve işçilik **ayrı** fiyatlanır. Fire yalnız malzemeye uygulanır.
- **Fiyat uydurulmaz.** Sıra: bu projede yazılan, bu projede onaylanan, önceki
  onaylı fiyat (ortak), piyasa sayfası. Hiçbiri yoksa "fiyat gerekli".
- Miktarın nasıl bulunduğu kalemin altında yazar. Katsayılar Bina ekranında
  değiştirilir; çoğu ön çalışma kabulüdür.
- Onay, onaylandığı andaki değerlerin fotoğrafıdır (`Onay`). Bina değişip miktar
  oynarsa kalem yeniden onay ister, onaylı fiyat korunur.
- Kullanıcının yazdığı değer kendiliğinden onaylıdır ("Siz girdiniz"); ilk değer
  saklanır ve geri alınabilir. Geri alınan fiyat ortak listeden de çekilir.
- Excel ile gelen fiyat **onay bekler**.
- Fiyatı eksik ya da onaysız kalem, ya da onaysız oran varken icmal **taslaktır**.
- Merdiven sayısı sorulur, 1 sayılmaz: basamak, korkuluk ve yangın kapısı buna bağlıdır.
  Bodrumlar dahil 21,50 m'yi geçen konutta tek merdiven uyarı verir (yangın yön. m.48).
- Yapı sınıfı `yapiYuksekligi` ile seçilir (bodrum ve çatı katı dahil), `yukseklik` ile değil.
- Kaliteye göre değişen kalemlerin fiyatı her kalite için ayrı hatırlanır (`id@kalite`).
- Kalem `id`'leri değiştirilmez; ortak fiyatlar onlara bağlıdır.

## Fiyat kaynakları

- **Bakanlık (YFK) aylık listesi KULLANILMAZ.** Teknik olarak ulaşılıyor, ama
  sitedeki Erişim Beyanı listelerin yazılı izin olmadan bilgisayar programında
  ve veri tabanında kullanılmasını, ticari kullanımını yasaklıyor. Deneme uç
  noktası kaldırıldı. Bakanlıktan yazılı izin alınırsa yeniden değerlendirilir.
- **ustahesapla.com:** kullanım koşulu, kaynak gösterilen kısa alıntıya izin
  veriyor. Günde bir kez dört sayfa okunur; yalnız beton, pompa, demir,
  gazbeton, membran ve kiremit satırları alınır (`src/maliyet/piyasa.ts`).
  Aralığın ortası önerilir, aralık ve tarih gösterilir. Sütun başlığı değişirse
  ya da rakam mantıksızsa fiyat okunmaz.
- karekod.org ticari kullanımı, sanalsantiye kopyayı kısıtlıyor; kullanılmadı.
- İşçilik için güvenilir ve izinli kaynak bulunamadı: kullanıcı girer.
- **Yapı denetim bedeli** hesaplanır (`src/maliyet/yapiDenetim.ts`): birim maliyet ×
  oran, KDV hariç (yönetmelik m.26). 2026 birimleri Yapı Denetim Kuruluşları Birliği
  sayfasından; Bakanlık duyurusu görülemedi, yönetmelikteki taban tutarların %29,28
  fazlası olduğu denetlendi. **Her 1 Ocak'ta `YAPI_DENETIM_YILI` ve `BIRIM` güncellenir**,
  güncellenmezse ekranda uyarı çıkar. Konutsuz binada ve 5 yılı aşan sürede sorulur.
  Bedel binaya bağlıdır: ortak listeye girmez, bina değişince yeniden onay ister.
- 2026 yapı yaklaşık birim maliyeti (Resmî Gazete) yalnız karşılaştırma içindir.

## Kayıt ve güvenlik

Kayıt önce tarayıcıya (`localStorage`, `kisa-maliyet:v1`), bağlıysa ortak
PostgreSQL'e yazılır (`src/maliyet/depo.ts`, `/api/veri`). Tablo (`kisa_kayit`)
ilk kullanımda kendiliğinden kurulur.

- Vercel'de iki şey gerekir: `TEKLIF_PAROLA` ve Storage > Neon (`DATABASE_URL`
  kendiliğinden gelir). **Parola yoksa veri uç noktası hiçbir şey okumaz, yazmaz.**
- Aynı proje iki cihazda değişirse sonraki hâl ayrı kopya olur, silinmez.
- Bağlantı yokken yapılanlar "kirli" işaretlenir, bağlanınca gönderilir.

## Kod

| Dosya | İş |
|---|---|
| `src/maliyet/kalemler.ts` | Aşamalar, kalemler, tarif ve metraj formülleri |
| `src/maliyet/bina.ts` | Bina girdisi, katsayılar, ortak ölçüler, tekliften aktarma |
| `src/maliyet/hesap.ts` | Fiyat sırası, onay, icmal, resmî karşılaştırma |
| `src/maliyet/piyasa.ts`, `api/fiyat` | Piyasa sayfası okuma |
| `src/maliyet/depo.ts`, `api/veri`, `src/server/` | Kayıt, eşitleme, parola |
| `src/maliyet/excel.ts`, `dosyalar.ts` | .xlsx yazma/okuma (kütüphane yerine; `exceljs` açık taşıyor) |
| `src/maliyet/teklifBag.ts` | Teklifle iki yönlü bağ |
| `src/components/maliyet/` | Ekranlar ve yazdırma |

## Açık işler

1. Vercel'de parola ve veri tabanı (kullanıcı yapacak).
2. Teklif modülünün kayıtları hâlâ yalnız tarayıcıda; ortak veri tabanına taşınmadı.
3. Metraj katsayıları gerçek bir projenin keşfiyle karşılaştırılmadı. Kullanıcının verdiği
   örnek raporla karşılaştırıldı: beton ve demir %5 içinde, kalıp iki kat fazla, duvar ve
   sıva dörtte bir eksik. Rapor da ön hesap olduğu için katsayı değiştirilmedi.
4. İşçilik ve öteki malzemelerin fiyatlarını kullanıcı girecek (Excel listesiyle toplu).
5. Örnek rapordan çıkan sonraki işler: daire tipi ve oda m² girişi, eksik kalemler (cam
   balkon, klima, teminat mektubu, sığınak vb.), 28,50 m üstünde EPS/XPS mantolama uyarısı.
