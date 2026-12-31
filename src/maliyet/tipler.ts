// 2. modül: genel maliyet hesabı. Boş (undefined) sayı "girilmedi" demektir.

export type Kalite = "ekonomik" | "orta" | "ust";

export interface Bina {
  kaynak: "elle" | "teklif";
  /** Tekliften geldiyse ilçe ada/parsel; sonucu geri aktarırken eşleştirilir */
  teklifNo?: string;
  /** Zemin dahil, çatı katı hariç yer üstü kat sayısı */
  katSayisi?: number;
  /** Normal kat brüt alanı, m² */
  katAlani?: number;
  /** Boşsa normal kat alanı */
  zeminAlani?: number;
  /** Çatı katının (dubleks üstü) brüt alanı, m² */
  catiKatAlani?: number;
  bodrumKat?: number;
  /** Bir bodrum katının alanı, m² */
  bodrumAlani?: number;
  daire?: number;
  /** Bütün dairelerdeki toplam banyo ve WC sayısı */
  banyo?: number;
  dukkan?: number;
  dukkanAlani?: number;
  /** Dairelerin toplam net alanı, m²; boşsa brütten hesaplanır */
  netKonut?: number;
  /** Bina cephesi ve derinliği, m; boşsa kat alanından tahmin */
  en?: number;
  boy?: number;
  katYuksekligi: number;
  parselAlani?: number;
  /** Yıkılacak eski binanın toplam inşaat alanı, m²; yoksa 0 */
  yikimAlani?: number;
  asansor: number;
  /** Yangın merdiveni dahil; her biri bütün katlardan geçer sayılır */
  merdiven?: number;
  /** Kol genişliği, m; boşsa 1,20 */
  merdivenEn?: number;
  sureAy?: number;
  kalite: Kalite;
  cati: "kiremit" | "teras";
  isitma: "kombi" | "merkezi";
  iksa: boolean;
  zeminIyilestirme: boolean;
  panjur: boolean;
}

/** Metraj katsayıları: hepsi kabuldür, projede ölçülünce değiştirilir */
export interface Katsayi {
  beton: number;
  demir: number;
  kalip: number;
  radyeKatBasi: number;
  duvar: number;
  acilik: number;
  cepheKaplama: number;
  netBrut: number;
  banyoAlani: number;
  mutfakAlani: number;
  banyoDuvar: number;
  mutfakMt: number;
  icKapi: number;
  balkonMt: number;
  ortakOran: number;
  kabarma: number;
}

export type Birim = "m²" | "m³" | "ton" | "m" | "adet" | "daire" | "durak" | "ay" | "takım" | "kg" | "m³ (hacim)";

export interface Miktar {
  deger?: number;
  /** Nasıl bulundu */
  aciklama: string;
}

export interface KalemTanim {
  id: string;
  asama: number;
  ad: string;
  birim: string;
  /** Malzemeye uygulanan fire, 0–1 */
  fire?: number;
  /** Fiyat sorulurken neyin fiyatı istendiği; kaliteye göre değişiyorsa üç ayrı tarif */
  tarif: string | Record<Kalite, string>;
  miktar: (b: Bina, k: Katsayi, o: Olcu) => Miktar;
  /** Bu binada kalem var mı */
  varsa?: (b: Bina) => boolean;
  /** Tek fiyatlı işlerde öteki taraf boşken 0 sayılır */
  tek?: "malzeme" | "iscilik";
  piyasa?: PiyasaAnahtar;
  /** Mevzuatla belirlenen bedel. Binaya göre değiştiği için ortak listede hatırlanmaz. */
  resmi?: (b: Bina, o: Olcu) => ResmiBedel | undefined;
}

export interface ResmiBedel {
  /** KDV hariç, kalemin birimiyle */
  fiyat: number;
  /** Nasıl bulundu */
  ad: string;
  adres: string;
}

/** Binadan türeyen ortak ölçüler */
export interface Olcu {
  ustAlan: number;
  bodrum: number;
  toplam: number;
  taban: number;
  en: number;
  boy: number;
  cevre: number;
  /** Yer üstü katların yüksekliği */
  yukseklik: number;
  /** Yönetmelikteki tanım: bodrumlar ve çatı katı dahil bütün katlar */
  yapiYuksekligi: number;
  /** Zemin dahil, çatı katı ve bodrumlar dahil kat adedi */
  tumKat: number;
  cephe: number;
  pencere: number;
  doluCephe: number;
  temelAlani: number;
  temelCevre: number;
  temelKalinlik: number;
  kaziDerinlik: number;
  kazi: number;
  beton: number;
  radye: number;
  icDuvar: number;
  netKonut: number;
  islakZemin: number;
  merdivenKol: number;
  basamak: number;
  ortakZemin: number;
}

export type PiyasaAnahtar = "grobeton" | "c30" | "c35" | "pompa" | "demir" | "gazbeton15" | "gazbeton10" | "membran" | "kiremit";

export interface PiyasaFiyat {
  anahtar: PiyasaAnahtar;
  alt: number;
  ust: number;
  /** KDV hariç, kalemin birimiyle */
  fiyat: number;
  kaynak: string;
  adres: string;
  /** Kaynak sayfanın kendi tarihi */
  tarih?: string;
  not?: string;
}

export interface FiyatKaynagi {
  tur: "siz" | "onceki" | "piyasa" | "excel" | "resmi";
  ad: string;
  adres?: string;
  /** YYYY-AA-GG */
  tarih?: string;
}

export interface Onay {
  miktar: number;
  fire: number;
  malzeme: number;
  iscilik: number;
  mk?: FiyatKaynagi;
  ik?: FiyatKaynagi;
}

/** Kullanıcının bir kalemde yaptıkları; boş alanlarda programın değeri geçerlidir */
export interface KalemKaydi {
  miktar?: number;
  fire?: number;
  malzeme?: number;
  iscilik?: number;
  mk?: FiyatKaynagi;
  ik?: FiyatKaynagi;
  /** Kullanıcı değiştirmeden önceki fiyat; ortak liste sonradan değişse de korunur */
  once?: Partial<Record<"malzeme" | "iscilik", { deger?: number; kaynak?: FiyatKaynagi }>>;
  onay?: Onay;
  cikar?: boolean;
}

export interface EkKalem {
  id: string;
  asama: number;
  ad: string;
  birim: string;
}

export interface Oranlar {
  genelGider: number;
  beklenmeyen: number;
  kdv: number;
  onay?: boolean;
}

export interface Proje {
  id: string;
  ad: string;
  bina: Bina;
  katsayi: Katsayi;
  kayit: Record<string, KalemKaydi>;
  ek: EkKalem[];
  oranlar: Oranlar;
}

/** Daha önce onaylanan fiyat; bütün projelerde ortak */
export interface OrtakFiyat {
  ad: string;
  birim: string;
  malzeme?: number;
  iscilik?: number;
  malzemeTarih?: string;
  iscilikTarih?: string;
}

export type Durum = "gerekli" | "bekliyor" | "onayli" | "degisti";

export interface Kalem {
  id: string;
  asama: number;
  ad: string;
  birim: string;
  tarif: string;
  ek: boolean;
  tek?: "malzeme" | "iscilik";
  fiyatAnahtari?: string;
  aciklama: string;
  miktar?: number;
  fire: number;
  malzeme?: number;
  iscilik?: number;
  mk?: FiyatKaynagi;
  ik?: FiyatKaynagi;
  /** Programın kendi değerleri; kullanıcı değiştirmişse yanında gösterilir */
  ilk: { miktar?: number; fire: number; malzeme?: number; iscilik?: number };
  malzemeTutar: number;
  iscilikTutar: number;
  tutar: number;
  eksik: ("miktar" | "malzeme" | "işçilik")[];
  degisen: ("miktar" | "fire" | "malzeme" | "iscilik")[];
  durum: Durum;
}

export interface AsamaToplami {
  no: number;
  ad: string;
  malzeme: number;
  iscilik: number;
  toplam: number;
  oran: number;
  kalem: number;
  gerekli: number;
  bekleyen: number;
}

export interface Icmal {
  asamalar: AsamaToplami[];
  malzeme: number;
  iscilik: number;
  yapim: number;
  genelGider: number;
  beklenmeyen: number;
  araToplam: number;
  kdv: number;
  toplam: number;
  m2: number;
  m2Kdvli: number;
  gerekli: number;
  bekleyen: number;
  taslak: boolean;
}
