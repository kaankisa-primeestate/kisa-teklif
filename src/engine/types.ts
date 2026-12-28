// Teklif programının veri modeli. Şablon: "Kentsel Dönüşüm Ön Teklif Şablonu", Adım 1–6.

export type Cephe = "on" | "arka";
export type Kullanim = "daire" | "dukkan";

/** Adım 1 — Parsel ve imar durumu */
export interface Parsel {
  il: string;
  ilce: string;
  mahalle: string;
  sokak?: string;
  pafta?: string;
  ada: string;
  parsel: string;
  /** Tapu alanı, m² */
  tapuAlani: number;
  /** Bina payına düşen hisse oranı (0–1). Parsel tek binanınsa 1. */
  hisse: number;
  /** Yola / kamuya terk edilen alan, m² (emsal hesabından düşülür) */
  terk: number;
  taks: number;
  kaks: number;
  /** Zemin dahil azami kat adedi */
  yencok: number;
  nizam?: string;
  /** Bahçe mesafeleri, m (imar durumunda yazıyorsa) */
  cekmeOn?: number;
  cekmeYan?: number;
  cekmeArka?: number;
  /** Parselin yol cephesi genişliği ve derinliği, m (dikdörtgen kabulü). Girilirse oturum çekmelere göre de sınanır. */
  en?: number;
  boy?: number;
  /** Eski ruhsat / iskândaki iskâna konu toplam inşaat alanı, m² (riskli yapı plan notu karşılaştırması) */
  mevcutIskan?: number;
}

/** Adım 2 — Mevcut bağımsız bölüm */
export interface MevcutBolum {
  /** Tapudaki bağımsız bölüm numarası */
  no: number;
  kullanim: Kullanim;
  /** 0 = zemin */
  kat: number;
  cephe: Cephe;
  /** Tapu / brüt alan, m² */
  brut: number;
  /** Net alan, m² (bilinmiyorsa boş) */
  net?: number;
  arsaPayi?: number;
}

/** Adım 3 — Yeni bina tercihleri */
export interface Kurgu {
  kattaDaire: number;
  /** En üst müteahhit katındaki daireler dubleks olur, çatı katı eklenir */
  catiDubleks: boolean;
  /** Her dubleksin çatı katı emsal alanı, m² */
  catiAlani: number;
  /** Müteahhide kalan artık emsal zeminde dükkâna çevrilir */
  zeminArtaniDukkan: boolean;
  /** Yeni binada malik dükkânı başına emsal alanı, m² */
  malikDukkanEmsal: number;
  /** Bina giriş holünün ve çatıdaki merdiven kulesinin emsale giren alanı, m²; paylaşımdan önce düşülür */
  girisEmsal?: number;
  kuleEmsal?: number;
  /** Müteahhit katındaki daire sayısı; boşsa malik katıyla aynı */
  muteahhitKattaDaire?: number;
  /** Zeminde ticaret mümkün mü; değilse artan zemin alanı müteahhit dairesi olur. Boşsa evet. */
  zeminTicaret?: boolean;
}

/** Müteahhit bölümlerinin değerlemesi (yalnızca alternatif karşılaştırmasında kullanılır) */
export interface Satis {
  /** TL / net m²; boşsa malike m² satış fiyatı */
  konutNet?: number;
  /** TL / net m²; boşsa konut fiyatı */
  dukkanNet?: number;
}

/** Adım 4 — Paylaşım */
export interface Paylasim {
  /** Baz malik oranı (0–1), ör. 0.60 */
  malikOrani: number;
  /** Maliklerin ulaşmak istediği daire net alanı, m². Boşsa m² satışı yok. */
  hedefNet?: number;
  /** m² satış fiyatı, TL / net m² */
  m2FiyatNet?: number;
  /**
   * Daire maliklerinin baz hakkı neye göre bölünür:
   * eşit, eski brüt m² oranında ya da arsa payı oranında.
   * Dükkân malikleri her durumda malikDukkanEmsal kadar alır.
   */
  dagitim?: Dagitim;
  serefiye?: Serefiye;
}

export type Dagitim = "esit" | "eskiM2" | "arsaPayi";

/**
 * Konum farkının parayla denkleştirilmesi. Her yeni dairenin konum katsayısı
 * kat × cephe katsayısıdır; konum primi = net × birim değer × (katsayı − 1).
 * Malik, aldığı dairenin primi ile hakkı oranındaki ortalama prim arasındaki
 * farkı öder (+) ya da alır (−). Farkların toplamı sıfırdır.
 */
export interface Serefiye {
  acik: boolean;
  /** TL / net m² (boşsa m² satış fiyatı kullanılır) */
  birimDeger?: number;
  /** Zemin kat dairesinin katsayısı, ör. 0.90 */
  zemin: number;
  /** 1. kattan sonra her kat için artış, ör. 0.01 = kat başına %1 */
  katArtisi: number;
  on: number;
  arka: number;
}

export interface Katsayilar {
  /** Brüt = emsal × brutEmsal */
  brutEmsal: number;
  /** Net = brüt × netBrut */
  netBrut: number;
}

/** Adım 6 — Ticari şartlar */
export interface Ticari {
  sureAy: number;
  kiraAylik: number;
  tasinma: number;
  teminatMektubu: number;
  ipotek: number;
  gecikme: string;
  yarisiBizden: boolean;
}

export interface Firma {
  unvan: string;
  yetkili: string;
  telefon: string;
  adres: string;
}

/** İmar belgesinden okunup kullanıcının kontrol etmesi gereken alan */
export interface KontrolIsareti {
  durum: "belirsiz" | "okunamadi";
  /** Belirsizse okumalarda çıkan değerler */
  adaylar?: (string | number)[];
}

export interface TeklifGirdisi {
  projeAdi: string;
  /** Kontrol bekleyen imar alanları; kullanıcı değeri düzeltince ya da onaylayınca kalkar */
  kontrol?: Partial<Record<keyof Parsel, KontrolIsareti>>;
  tarih: string;
  parsel: Parsel;
  mevcut: MevcutBolum[];
  kurgu: Kurgu;
  paylasim: Paylasim;
  katsayilar: Katsayilar;
  satis?: Satis;
  ticari: Ticari;
  firma: Firma;
}

// ---- Çıktılar ----

export type Sahip = "malik" | "muteahhit";

export interface Alan {
  emsal: number;
  brut: number;
  net: number;
}

export interface YeniBolum {
  no: number;
  sahip: Sahip;
  tip: "daire" | "dukkan" | "dubleks";
  /** 0 = zemin */
  kat: number;
  cephe: Cephe;
  alan: Alan;
  /** Dubleksin çatı katı payı (dahil) */
  catiAlani?: Alan;
}

export interface Eslesme {
  eski: MevcutBolum;
  yeni: YeniBolum;
  /** Baz payla gelen alan */
  hak: Alan;
  /** Satın alınan alan */
  alinan: Alan;
  bedel: number;
  /** Cephe korunamadı */
  cepheDegisti: boolean;
  /** Yeni net, eski netin altında */
  kuculdu: boolean;
  /** Dağıtım ağırlığı (daireler içinde, toplamı 1) */
  agirlik: number;
  /** Konum katsayısı (şerefiye açıksa) */
  katsayi?: number;
  /** Şerefiye denkleştirmesi, TL: + öder, − alır */
  serefiyeFarki?: number;
}

export interface KatSatiri {
  kat: number;
  ad: string;
  emsal: number;
  brut: number;
  bolumler: string;
}

export interface Uyari {
  seviye: "hata" | "uyari";
  metin: string;
}

export interface TeklifSonucu {
  arsaEsas: number;
  tabanAlani: number;
  emsalHakki: number;
  toplamBrut: number;
  malikHak: number;
  muteahhitHak: number;
  /** Bütün malik daireleri aynı büyüklükte mi */
  esitDaireler: boolean;
  /** Baz payla bir malik dairesi (eşit değilse ortalama) */
  hakDaire: Alan;
  /** Yeni malik dairesi */
  malikDaire: Alan;
  /** Daire başı satın alınan */
  alinanDaire: Alan;
  toplamAlinan: Alan;
  toplamBedel: number;
  malikToplam: number;
  muteahhitToplam: number;
  sonMalikOrani: number;
  malikKatSayisi: number;
  muteahhitKatSayisi: number;
  /** Zemindeki müteahhit bölümü (dükkân ya da daire), emsal m² */
  muteahhitDukkan: number;
  /** Giriş holü + merdiven kulesi */
  ortakEmsal: number;
  /** Bir katta kullanılabilecek en çok emsal (TAKS ve çekme mesafelerinden) */
  katKapasitesi: number;
  /** Çekme mesafelerinden kalan oturum alanı; parsel ölçüsü yoksa tanımsız */
  oturum?: Oturum;
  /** Hiçbir yere sığmayan emsal */
  yerlesmeyen: number;
  /** Malik ve müteahhidin aynı katı paylaştığı kat */
  karmaKat?: number;
  gereksinim: Gereksinim;
  kullanilanEmsal: number;
  yeniBolumler: YeniBolum[];
  eslesmeler: Eslesme[];
  katlar: KatSatiri[];
  uyarilar: Uyari[];
}

export interface Oturum {
  genislik: number;
  derinlik: number;
  alan: number;
  yan: number;
  arka: number;
}

/** Bodrumu belirleyen zorunlu alanlar (ön tahmin) */
export interface Gereksinim {
  otopark: number;
  siginak: number;
  /** Bodrumda gereken yaklaşık alan, m² */
  bodrumAlani: number;
  /** Parsel ölçüsü girilmişse gereken bodrum kat sayısı */
  bodrumKat?: number;
}

export interface Alternatif {
  kattaDaire: number;
  muteahhitKattaDaire: number;
  catiDubleks: boolean;
  dukkan: number;
  daireSayisi: number;
  ortNet: number;
  yerlesmeyen: number;
  /** Müteahhit bölümlerinin toplam satış değeri, TL */
  deger: number;
  cepheDegisen: number;
  secili: boolean;
}
