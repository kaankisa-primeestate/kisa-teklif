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

## Yapı

| Yol | İçerik |
| --- | --- |
| `src/engine/types.ts` | Girdi ve sonuç tipleri (şablonun 1–6. adımları) |
| `src/engine/hesap.ts` | Hesap motoru: imar, paylaşım, m² satışı, kat kurgusu, eşleştirme, kontroller |
| `src/engine/hesap.test.ts` | Sınama vakaları: Bostancı 3210/54, 4→2 daire geçişi, 672/39 hisseli parsel |
| `src/engine/ornek.ts` | 3210/54 örnek girdisi |
| `src/components/Uygulama.tsx` | Giriş formu |
| `src/components/TeklifDosyasi.tsx` | 8 sayfalık teklif dosyası |

## Veri

Girdiler yalnızca kullanıcının tarayıcısında (localStorage) saklanır; sunucuya
gönderilmez. Malik adı ve telefonu gibi kişisel veriler programa girilmez,
bağımsız bölümler numarayla izlenir.
