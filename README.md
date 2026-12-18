# Kısa İnşaat · Ön Teklif

Kentsel dönüşüm için ön teklif hazırlayan araç. Parsel, imar ve mevcut bina
bilgilerinden yeni bina kurgusunu, malik–müteahhit paylaşımını, eski–yeni
daire eşleştirmesini çıkarır ve maliklere gidecek 8 sayfalık teklif dosyasını
üretir. Yöntem: "Kentsel Dönüşüm Ön Teklif Şablonu" belgesi.

## Çalıştırma

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # hesap motoru testleri
```

PDF için ekrandaki "PDF olarak kaydet" düğmesi tarayıcının yazdırma
penceresini açar; hedef olarak "PDF olarak kaydet" seçilir. Sayfa boyutu A4.

## Parola

Vercel'de **Settings → Environment Variables** altında `TEKLIF_PAROLA`
tanımlanınca site kullanıcı adı ve parola ister (kullanıcı adı varsayılan
`kisa`, değiştirmek için `TEKLIF_KULLANICI`). Değişken eklendikten sonra
yeniden dağıtım (Redeploy) gerekir. Tanımlı değilse koruma kapalıdır.

## Yapı

| Yol | İçerik |
| --- | --- |
| `src/engine/types.ts` | Girdi ve sonuç tipleri (şablonun 1–6. adımları) |
| `src/engine/hesap.ts` | Hesap motoru: imar, paylaşım, m² satışı, kat kurgusu, eşleştirme, kontroller |
| `src/engine/hesap.test.ts` | Sınama vakaları: Bostancı 3210/54, 4→2 daire geçişi, 672/39 hisseli parsel |
| `src/engine/bos.ts` | Boş başlangıç ve zorunlu alan denetimi |
| `src/engine/__ornekler__/` | Yalnızca testlerde kullanılan örnekler (3210/54, Kadıköy imar yazısı) |
| `src/components/Uygulama.tsx` | Giriş formu |
| `src/components/TeklifDosyasi.tsx` | 8 sayfalık teklif dosyası |
| `src/components/ImarYukle.tsx` | İmar belgesini tarayıcıda okuyup forma öneren bileşen |
| `src/engine/imarOku.ts` | İmar belgesi metninden değer çıkaran ayrıştırıcı |
| `src/proxy.ts` | Parola koruması |

## Veri

Girdiler yalnızca kullanıcının tarayıcısında (localStorage) saklanır; sunucuya
gönderilmez. Malik adı ve telefonu gibi kişisel veriler programa girilmez,
bağımsız bölümler numarayla izlenir.
