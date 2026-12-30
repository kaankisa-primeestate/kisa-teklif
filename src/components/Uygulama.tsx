"use client";

import { ArrowLeft, ArrowRight, Building2, Check, Download, FilePlus2, FileText, LandPlot, PieChart, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { alternatifler, eskiNetOf, fmt, hesapla, onerilenKattaDaire, yapiHesabi } from "@/engine/hesap";
import { listedenTarif, listeyiYenile } from "@/engine/bina";
import { bosGirdi, eksik1, eksik2, eksik3, eksikDosya } from "@/engine/bos";
import type { ImarOkuma } from "@/engine/imarOku";
import type { AlanKaynagi, Dagitim, MevcutBolum, Parsel, Serefiye, TeklifGirdisi, Uyari } from "@/engine/types";
import { Metin, Onay, Sayi, Secim, var_, type Kontrol } from "./Alanlar";
import { Acilir, Dugme, GIRDI, Izgara, Kart, Not, Tablo, Uyarilar, cx } from "./ui";
import { AsamaBina, AsamaPaylasim, AsamaYapi, Bekliyor } from "./Asamalar";
import { TEKLIF_ANAHTARI } from "@/maliyet/teklifBag";
import Moduller from "./Moduller";
import BinaTarif from "./BinaTarif";
import ImarYukle from "./ImarYukle";
import Alternatifler from "./Alternatifler";
import TeklifDosyasi from "./TeklifDosyasi";

const SEREFIYE: Serefiye = { acik: false, zemin: 0.9, katArtisi: 0.01, on: 1.05, arka: 0.95 };
const ANAHTAR = TEKLIF_ANAHTARI;

const ASAMALAR = [
  { ad: "İmar ve yapı", kisa: "İmar", ikon: LandPlot, alt: "İmar belgesinden bu parselde yapılabilecek net ve brüt alanı hesaplayın." },
  { ad: "Mevcut bina", kisa: "Bina", ikon: Building2, alt: "Eski binayı kat kat tarif edin; dükkânları, daireleri ve ortak yerleri ayırın." },
  { ad: "Paylaşım ve yeni bina", kisa: "Paylaşım", ikon: PieChart, alt: "Oranı girin; dağılım şeması, kat planları ve müteahhit hesabı oluşsun." },
  { ad: "Teklif dosyası", kisa: "Teklif", ikon: FileText, alt: "Şartları tamamlayıp maliklere verilecek PDF’i alın." },
] as const;
const ADIM = "kisa-teklif:adim";

const elle = (b: MevcutBolum, k: keyof MevcutBolum) => (b.kaynak && b.elle?.includes(k) ? "border-amber-300! bg-amber-50!" : undefined);

type Yol = (g: TeklifGirdisi) => TeklifGirdisi;

export default function Uygulama() {
  const [g, setG] = useState<TeklifGirdisi>(() => {
    try {
      localStorage.removeItem("kisa-teklif:girdi:v1"); // ilk sürümün örnek verisi
      const k = localStorage.getItem(ANAHTAR);
      // JSON'da NaN null olur; boş sayı alanlarını geri NaN yap
      if (k) {
        const g = JSON.parse(k, (_, v) => (v === null ? NaN : v)) as TeklifGirdisi;
        return !g.bina && g.mevcut.length ? { ...g, ...listedenTarif(g.mevcut) } : g;
      }
    } catch {}
    return bosGirdi();
  });
  const sil = useRef<HTMLDialogElement>(null);
  const [tur, setTur] = useState(0); // yeni teklifte belge yükleme alanı da sıfırlanır
  const [adim, setAdimHam] = useState(() => {
    try {
      const a = Number(sessionStorage.getItem(ADIM));
      return a >= 0 && a <= 3 ? a : 0;
    } catch {
      return 0;
    }
  });
  const setAdim = (a: number) => {
    setAdimHam(a);
    window.scrollTo(0, 0);
    try {
      sessionStorage.setItem(ADIM, String(a));
    } catch {}
  };

  useEffect(() => {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(g));
    } catch {}
  }, [g]);

  const eksik = useMemo(() => [eksik1(g), eksik2(g), eksik3(g), eksikDosya(g)], [g]);
  const hesapHazir = !eksik[0].length && !eksik[1].length && !eksik[2].length;
  // Katta daire sayısı boşsa programın önerisi kullanılır
  const oneri = useMemo(() => (hesapHazir ? onerilenKattaDaire(g) : undefined), [g, hesapHazir]);
  const h = useMemo<TeklifGirdisi>(() => (oneri && !(g.kurgu.kattaDaire > 0) ? { ...g, kurgu: { ...g.kurgu, kattaDaire: oneri } } : g), [g, oneri]);
  const s = useMemo(() => (hesapHazir ? hesapla(h) : null), [h, hesapHazir]);
  // İşaretli alanlar onay beklerken de sayılar tamamsa yapı hesabı gösterilir
  const yapi = useMemo(() => (eksik1({ ...g, kontrol: {} }).length ? null : yapiHesabi(g)), [g]);
  const secenekler = useMemo(() => (s ? alternatifler(h) : []), [h, s]);
  const up = (f: Yol) => setG((x) => f(x));
  const isaretsiz = (kontrol: TeklifGirdisi["kontrol"], k: keyof Parsel) => {
    const yeni = { ...(kontrol ?? {}) };
    delete yeni[k];
    return yeni;
  };
  // Kullanıcı bir imar alanını değiştirince o alanın kontrol işareti kalkar
  const P = <K extends keyof TeklifGirdisi["parsel"]>(k: K) => (v: TeklifGirdisi["parsel"][K]) =>
    up((x) => ({ ...x, parsel: { ...x.parsel, [k]: v }, kontrol: isaretsiz(x.kontrol, k) }));
  const kt = (k: keyof Parsel): Kontrol | undefined => {
    const v = g.kontrol?.[k];
    return v ? { ...v, onayla: () => up((x) => ({ ...x, kontrol: isaretsiz(x.kontrol, k) })) } : undefined;
  };
  /** İmar belgesinden okunanları forma yazar; emin olunamayan ve okunamayan alanları işaretler. */
  const imarAktar = (o: ImarOkuma) =>
    up((x) => {
      const kontrol = { ...(x.kontrol ?? {}) };
      for (const b of o.bulunan) {
        const k = b.alan as keyof Parsel;
        if (!(k in o.parsel)) continue;
        if (b.guven === "belirsiz") kontrol[k] = { durum: "belirsiz", adaylar: b.adaylar };
        else delete kontrol[k];
      }
      for (const k of o.okunamayan) {
        const v = x.parsel[k];
        const bos = v === undefined || v === "" || (typeof v === "number" && !Number.isFinite(v));
        if (bos) kontrol[k] = { durum: "okunamadi" };
      }
      return { ...x, parsel: { ...x.parsel, ...o.parsel }, kontrol };
    });
  const K = <K extends keyof TeklifGirdisi["kurgu"]>(k: K) => (v: TeklifGirdisi["kurgu"][K]) => up((x) => ({ ...x, kurgu: { ...x.kurgu, [k]: v } }));
  const Y = <K extends keyof TeklifGirdisi["paylasim"]>(k: K) => (v: TeklifGirdisi["paylasim"][K]) => up((x) => ({ ...x, paylasim: { ...x.paylasim, [k]: v } }));
  const T = <K extends keyof TeklifGirdisi["ticari"]>(k: K) => (v: TeklifGirdisi["ticari"][K]) => up((x) => ({ ...x, ticari: { ...x.ticari, [k]: v } }));
  const L = (k: "brutM2" | "digerOran" | "hedefKar") => (v: number | undefined) => up((x) => ({ ...x, maliyet: { ...x.maliyet, [k]: v, ...(k === "brutM2" ? { kaynak: undefined } : {}) } }));
  const F = <K extends keyof TeklifGirdisi["firma"]>(k: K) => (v: TeklifGirdisi["firma"][K]) => up((x) => ({ ...x, firma: { ...x.firma, [k]: v } }));
  const C = <K extends keyof TeklifGirdisi["katsayilar"]>(k: K) => (v: TeklifGirdisi["katsayilar"][K]) => up((x) => ({ ...x, katsayilar: { ...x.katsayilar, [k]: v } }));
  const n = (v: number | undefined, d = NaN) => v ?? d;
  const yuzde = (x: number | undefined) => (var_(x) ? Math.round(x * 1000) / 10 : undefined);
  const bolum = (i: number, d: Partial<MevcutBolum>) =>
    up((x) => ({ ...x, mevcut: x.mevcut.map((b, j) => (j === i ? { ...b, ...d, elle: [...new Set([...(b.elle ?? []), ...(Object.keys(d) as (keyof MevcutBolum)[])])] } : b)) }));
  const ser = g.paylasim.serefiye;
  // Artan alana karar verilmeden teklif dosyası çıkmaz
  const hatalar: Uyari[] = s
    ? [
        ...s.uyarilar.filter((u) => u.seviye === "hata"),
        ...(s.artan.kararBekleyen > 0 ? [{ seviye: "hata" as const, metin: `Artan ${fmt(s.artan.kararBekleyen, 1)} m² emsalin nasıl kullanılacağı 3. aşamada seçilmeli.` }] : []),
      ]
    : [];

  const gecis = (a: number, ad: string) => {
    const engel = eksik.slice(0, a).reduce((t, x) => t + x.length, 0);
    return (
      <div className="grid gap-3">
        <div className="flex gap-3">
          {a > 1 && <Dugme ikon={ArrowLeft} className="h-11 w-11" aria-label="Önceki aşama" title="Önceki aşama" onClick={() => setAdim(a - 2)} />}
          <Dugme tur="ana" className="flex-1" onClick={() => setAdim(a)} disabled={engel > 0}>
            {ad}
            <ArrowRight className="size-4" aria-hidden />
          </Dugme>
        </div>
        {engel > 0 && <Not>Devam etmek için {engel} bilgi eksik.</Not>}
      </div>
    );
  };
  const sonNo = g.mevcut.reduce((m, b) => Math.max(m, b.no || 0), 0);
  const mutPay = var_(g.paylasim.malikOrani) ? 1 - g.paylasim.malikOrani : undefined;
  const hedefTur = g.paylasim.hedefNet !== undefined ? "net" : g.paylasim.hedefEskiOran !== undefined ? "eski" : "yok";

  return (
    <>
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <Moduller etkin="teklif" />
            <span className="truncate text-sm text-slate-500 max-sm:hidden">{g.parsel.ada && g.parsel.parsel ? `${g.parsel.mahalle || g.parsel.ilce} ${g.parsel.ada}/${g.parsel.parsel}` : "Kat karşılığı teklif"}</span>
          </div>
          <Dugme kucuk ikon={FilePlus2} onClick={() => sil.current?.showModal()}>
            <span className="max-sm:sr-only">Yeni teklif</span>
          </Dugme>
        </div>
      </header>

      <nav className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden" aria-label="Aşamalar">
        <div className="mx-auto grid max-w-[1440px] grid-cols-4 px-1 sm:px-5">
          {ASAMALAR.map(({ ad, kisa, ikon: Ikon }, i) => (
            <button
              key={ad}
              type="button"
              aria-label={`${i < 3 ? `${i + 1}. aşama: ` : ""}${ad}${eksik[i].length ? `, ${eksik[i].length} eksik` : ", tamam"}`}
              aria-current={adim === i ? "step" : undefined}
              onClick={() => setAdim(i)}
              className={cx(
                "relative flex items-center justify-center gap-1.5 rounded-lg px-1 py-3.5 text-[13px] font-medium transition-all outline-none after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:transition-all focus-visible:ring-2 focus-visible:ring-ana/40 focus-visible:ring-inset max-lg:flex-col sm:text-sm lg:justify-start lg:gap-2.5 lg:px-3 lg:py-4",
                adim === i ? "text-ana after:bg-ana" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <Ikon className="size-[18px] shrink-0" aria-hidden />
              <span className="lg:hidden">{kisa}</span>
              <span className="hidden lg:inline">{i < 3 ? `${i + 1}. ${ad}` : ad}</span>
              <span className="max-lg:absolute max-lg:top-2 max-lg:left-1/2 max-lg:ml-3 lg:ml-auto">
                {eksik[i].length ? (
                  <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-slate-100 px-1 text-[11px] font-semibold text-slate-600 tabular-nums" title={`${eksik[i].length} eksik`}>
                    {eksik[i].length}
                  </span>
                ) : (
                  <span className="grid size-[18px] place-items-center rounded-full bg-emerald-50 text-emerald-700" title="Tamam">
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      </nav>

      <dialog ref={sil} className="m-auto w-[min(calc(100%-2rem),26rem)] rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-lg backdrop:bg-slate-900/30" aria-labelledby="sil-baslik">
        <h2 id="sil-baslik" className="text-base font-semibold">
          Yeni teklif başlatılsın mı?
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">Bu tarayıcıdaki teklifin bütün bilgileri silinir ve geri alınamaz.</p>
        <div className="mt-6 flex justify-end gap-3">
          <Dugme kucuk onClick={() => sil.current?.close()}>
            Vazgeç
          </Dugme>
          <Dugme
            kucuk
            tur="tehlike"
            onClick={() => {
              setG(bosGirdi());
              setTur((x) => x + 1);
              setAdim(0);
              sil.current?.close();
            }}
          >
            Sil ve başla
          </Dugme>
        </div>
      </dialog>

      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 sm:py-10 print:max-w-none print:p-0">
        <div className="mb-8 print:hidden">
          <h1 className="text-2xl font-semibold tracking-tight">{ASAMALAR[adim].ad}</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">{ASAMALAR[adim].alt}</p>
        </div>
        <div className={cx("grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:gap-8 print:block", adim === 1 ? "xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : "lg:grid-cols-[400px_minmax(0,1fr)]")}>
        <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 print:hidden">
          {adim === 0 && (
            <>
              <ImarYukle key={tur} parsel={g.parsel} uygula={imarAktar} />
              <Kart baslik="Parsel">
                <Izgara>
            <Metin ad="İl" deger={g.parsel.il} kontrol={kt("il")} set={P("il")} zorunlu />
            <Metin ad="İlçe" deger={g.parsel.ilce} kontrol={kt("ilce")} set={P("ilce")} zorunlu />
            <Metin ad="Mahalle" deger={g.parsel.mahalle} kontrol={kt("mahalle")} set={P("mahalle")} zorunlu />
            <Metin ad="Sokak" deger={g.parsel.sokak} kontrol={kt("sokak")} set={P("sokak")} />
            <Metin ad="Ada" deger={g.parsel.ada} kontrol={kt("ada")} set={P("ada")} zorunlu />
            <Metin ad="Parsel" deger={g.parsel.parsel} kontrol={kt("parsel")} set={P("parsel")} zorunlu />
            <Metin ad="Pafta" deger={g.parsel.pafta} kontrol={kt("pafta")} set={P("pafta")} />
            <Metin ad="Nizam" deger={g.parsel.nizam} kontrol={kt("nizam")} set={P("nizam")} />
                </Izgara>
              </Kart>
              <Kart baslik="İmar hakları">
                <Izgara>
            <Sayi ad="Tapu alanı" birim="m²" deger={g.parsel.tapuAlani} kontrol={kt("tapuAlani")} set={(v) => P("tapuAlani")(n(v))} zorunlu />
            <Sayi ad="Hisse oranı" ipucu="Tam parselse 1" deger={g.parsel.hisse} kontrol={kt("hisse")} set={(v) => P("hisse")(n(v, 1))} />
            <Sayi ad="Yola terk" birim="m²" deger={g.parsel.terk} kontrol={kt("terk")} set={(v) => P("terk")(n(v, 0))} />
            <Sayi ad="TAKS" deger={g.parsel.taks} kontrol={kt("taks")} set={(v) => P("taks")(n(v))} zorunlu />
            <Sayi ad="KAKS" ipucu="Planda yoksa 0" deger={g.parsel.kaks} kontrol={kt("kaks")} set={(v) => P("kaks")(n(v))} zorunlu />
            <Sayi ad="Yençok" birim="kat" adim="1" deger={g.parsel.yencok} kontrol={kt("yencok")} set={(v) => P("yencok")(n(v))} zorunlu />
                </Izgara>
              </Kart>
              <Kart baslik="Ölçüler ve bahçe mesafeleri" aciklama="Binanın bahçe mesafelerine uyup uymadığı bu ölçülerle denetlenir. Teklif dosyası için parsel cephesi ve derinliği gerekir.">
                <Izgara>
            <Sayi ad="Ön bahçe" birim="m" deger={g.parsel.cekmeOn} kontrol={kt("cekmeOn")} set={P("cekmeOn")} />
            <Sayi ad="Yan bahçe" birim="m" deger={g.parsel.cekmeYan} kontrol={kt("cekmeYan")} set={P("cekmeYan")} />
            <Sayi ad="Arka bahçe" birim="m" deger={g.parsel.cekmeArka} kontrol={kt("cekmeArka")} set={P("cekmeArka")} />
            <Sayi ad="Parsel cephesi" birim="m" deger={g.parsel.en} set={P("en")} />
            <Sayi ad="Parsel derinliği" birim="m" deger={g.parsel.boy} set={P("boy")} />
            <Sayi ad="Eski ruhsat iskân alanı" birim="m²" deger={g.parsel.mevcutIskan} set={P("mevcutIskan")} />
            <Sayi ad="Kat yüksekliği" birim="m" bosken="3" ipucu="En çok 3,60" deger={g.parsel.katYuksekligi} set={P("katYuksekligi")} />
            <Sayi ad="Zemin yüksekliği" birim="m" bosken="3" ipucu="Dükkânlıysa 4,50'den az" deger={g.parsel.zeminYuksekligi} set={P("zeminYuksekligi")} />
                </Izgara>
                <Onay ad="Belediye bahçeyi yapılan kata göre kabul ediyor" ipucu="İşaretsizse bahçeler yençoka göre bırakılır (PAİY m.23/8)" deger={!!g.parsel.bahceYapilanKat} set={P("bahceYapilanKat")} />
              </Kart>
              <Kart baslik="Alan katsayıları" aciklama="Ön çalışma kabulleri. Avan projede ölçülen değerler varsa onları yazın.">
                <Izgara>
                  <Sayi ad="Brüt / emsal" deger={g.katsayilar.brutEmsal} set={(v) => C("brutEmsal")(n(v, 1.3))} />
                  <Sayi ad="Net / brüt" deger={g.katsayilar.netBrut} set={(v) => C("netBrut")(n(v, 0.8))} />
                  <Sayi ad="Giriş holü emsal" birim="m²" deger={g.kurgu.girisEmsal} set={K("girisEmsal")} />
                  <Sayi ad="Merdiven kulesi emsal" birim="m²" deger={g.kurgu.kuleEmsal} set={K("kuleEmsal")} />
                </Izgara>
              </Kart>
              {gecis(1, "2. aşamaya geç")}
            </>
          )}

          {adim === 1 && (
            <>
              <BinaTarif
                bina={g.bina}
                dolu={g.mevcut.some((b) => b.brut > 0 || (b.net ?? 0) > 0)}
                set={(t, sifirdan) => up((x) => ({ ...x, bina: t, mevcut: sifirdan ? listeyiYenile(undefined, t, []) : listeyiYenile(x.bina, t, x.mevcut) }))}
              />
              <Kart baslik="Alanların dayanağı">
                <Secim
                  ad="Net alanların kaynağı"
                  deger={g.alanKaynagi ?? "beyan"}
                  set={(v: AlanKaynagi) => up((x) => ({ ...x, alanKaynagi: v }))}
                  secenekler={[["proje", "Belediye arşivindeki onaylı proje"], ["roleve", "Yerinde ölçü (röleve)"], ["beyan", "Malik beyanı ya da tahmin"]]}
                />
                {g.mevcut.length > 0 && (
                  <Acilir baslik={<>Tek tek düzelt ({g.mevcut.length} bölüm)</>}>
                    <Not>Yalnızca kalıba uymayan bölümler için. Burada değiştirdiğiniz değer renkli görünür ve yukarıdaki satır değişse de korunur.</Not>
                <Tablo sik yukseklik>
                    <thead>
                      <tr>
                        <th>BB</th>
                        <th>Kullanım</th>
                        <th>Kat</th>
                        <th>Cephe</th>
                        <th>Oda</th>
                        <th>Brüt m²</th>
                        <th>Net m²</th>
                        <th>Arsa payı</th>
                        <th>Ruhsatsız m²</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.mevcut.map((b, i) => (
                        <tr key={i}>
                          <td>
                            <input aria-label="Bölüm no" className={cx(GIRDI, "h-9 min-w-16 px-2 text-[13px]", elle(b, "no"))} type="number" step="1" value={var_(b.no) ? b.no : ""} onChange={(e) => bolum(i, { no: e.target.value === "" ? NaN : Number(e.target.value) })} />
                          </td>
                          <td>
                            <select aria-label="Kullanım" className={cx(GIRDI, "h-9 min-w-22 px-2 text-[13px]", elle(b, "kullanim"))} value={b.kullanim} onChange={(e) => bolum(i, { kullanim: e.target.value as MevcutBolum["kullanim"] })}>
                              <option value="daire">Daire</option>
                              <option value="dukkan">Dükkân</option>
                            </select>
                          </td>
                          <td>
                            <input aria-label="Kat" className={cx(GIRDI, "h-9 min-w-16 px-2 text-[13px]", elle(b, "kat"))} type="number" step="1" value={var_(b.kat) ? b.kat : ""} onChange={(e) => bolum(i, { kat: e.target.value === "" ? NaN : Number(e.target.value) })} />
                          </td>
                          <td>
                            <select aria-label="Cephe" className={cx(GIRDI, "h-9 min-w-22 px-2 text-[13px]", elle(b, "cephe"))} value={b.cephe} onChange={(e) => bolum(i, { cephe: e.target.value as MevcutBolum["cephe"] })}>
                              <option value="on">Ön</option>
                              <option value="arka">Arka</option>
                            </select>
                          </td>
                          <td>
                            <input aria-label="Oda" className={cx(GIRDI, "h-9 min-w-16 px-2 text-[13px]", elle(b, "oda"))} type="text" value={b.oda ?? ""} onChange={(e) => bolum(i, { oda: e.target.value })} />
                          </td>
                          {(["brut", "net", "arsaPayi", "ruhsatsiz"] as const).map((k) => (
                            <td key={k}>
                              <input
                                className={cx(GIRDI, "h-9 min-w-16 px-2 text-[13px]", elle(b, k))}
                                aria-label={{ brut: "Brüt m²", net: "Net m²", arsaPayi: "Arsa payı", ruhsatsiz: "Ruhsatsız m²" }[k]}
                                type="number"
                                step="any"
                                value={var_(b[k]) && b[k] !== 0 ? b[k] : ""}
                                onChange={(e) => bolum(i, { [k]: e.target.value === "" ? (k === "brut" ? 0 : undefined) : Number(e.target.value) })}
                              />
                            </td>
                          ))}
                          <td>
                            <Dugme kucuk tur="sessiz" ikon={Trash2} aria-label={`BB ${b.no} sil`} title="Bölümü sil" onClick={() => up((x) => ({ ...x, mevcut: x.mevcut.filter((_, j) => j !== i) }))} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Tablo>
                <Dugme kucuk ikon={Plus} className="justify-self-start" onClick={() => up((x) => ({ ...x, mevcut: [...x.mevcut, { ...(x.mevcut.at(-1) ?? { kullanim: "daire", kat: 1, cephe: "on", brut: 0 }), kaynak: undefined, elle: undefined, no: sonNo + 1 }] }))}>
                  Bölüm ekle
                </Dugme>
                  </Acilir>
                )}
              </Kart>
              {gecis(2, "3. aşamaya geç")}
            </>
          )}

          {adim === 2 && (
            <>
              <Kart baslik="Paylaşım oranı">
                <Izgara>
                  <Sayi ad="Kat malikleri" birim="%" deger={yuzde(g.paylasim.malikOrani)} set={(v) => Y("malikOrani")(n(v) / 100)} zorunlu />
                  <Sayi ad="Müteahhit" birim="%" deger={yuzde(mutPay)} set={(v) => Y("malikOrani")(1 - n(v) / 100)} />
                </Izgara>
                <Secim
                  ad="Malikler arasında dağıtım"
                  deger={g.paylasim.dagitim ?? "esit"}
                  set={(v: Dagitim) => Y("dagitim")(v)}
                  secenekler={[["eskiM2", "Eski net alan oranında (aynı yüzde)"], ["arsaPayi", "Arsa payı oranında"], ["esit", "Eşit"]]}
                />
                <Sayi ad="Küçülme sınırı" birim="%" ipucu="Aşan daireler uyarılır" deger={yuzde(g.paylasim.kuculmeSiniri)} set={(v) => Y("kuculmeSiniri")(v === undefined ? undefined : v / 100)} />
              </Kart>
              <Kart baslik="Malike m² satışı">
                <Secim
                  ad="Malikin seçeneği"
                  deger={hedefTur}
                  set={(v) => up((x) => ({ ...x, paylasim: { ...x.paylasim, hedefNet: v === "net" ? NaN : undefined, hedefEskiOran: v === "eski" ? 1 : undefined } }))}
                  secenekler={[["yok", "Hakkı kadar alır, satış yok"], ["eski", "Eski alanına tamamlar"], ["net", "Belirli bir net alana çıkar"]]}
                />
                <Izgara>
                  {hedefTur === "eski" && <Sayi ad="Eski netin" birim="%" deger={yuzde(g.paylasim.hedefEskiOran)} set={(v) => Y("hedefEskiOran")(n(v) / 100)} />}
                  {hedefTur === "net" && <Sayi ad="Hedef daire net" birim="m²" deger={g.paylasim.hedefNet} set={(v) => Y("hedefNet")(n(v))} />}
                  <Sayi ad="m² satış fiyatı" birim="TL/m²" ipucu="Net m²" adim="1000" deger={g.paylasim.m2FiyatNet} set={Y("m2FiyatNet")} zorunlu={hedefTur !== "yok"} />
                </Izgara>
              </Kart>
              <Kart baslik="Yeni bina">
                <Izgara>
                  <Sayi ad="Malik katında daire" bosken={oneri ? String(oneri) : undefined} ipucu={oneri ? `Boşsa öneri: ${oneri}` : "Boşsa program önerir"} adim="1" deger={g.kurgu.kattaDaire} set={(v) => K("kattaDaire")(v === undefined ? NaN : Math.max(1, Math.round(v)))} />
                  <Sayi ad="Müteahhit katında daire" ipucu="Boşsa malik katıyla aynı" adim="1" deger={g.kurgu.muteahhitKattaDaire} set={(v) => K("muteahhitKattaDaire")(v === undefined ? undefined : Math.max(1, Math.round(v)))} />
                  <Sayi ad="Malik dükkânı emsal" birim="m²" ipucu="Boşsa eski alanı" deger={g.kurgu.malikDukkanEmsal} set={(v) => K("malikDukkanEmsal")(n(v))} />
                  <Sayi ad="Çatı katı emsal" birim="m²" ipucu="Daire başına" deger={g.kurgu.catiAlani} set={(v) => K("catiAlani")(n(v))} />
                </Izgara>
                <Onay ad="En üst müteahhit katı çatı dubleksi olsun" deger={g.kurgu.catiDubleks} set={K("catiDubleks")} />
                <Secim
                  ad="Zeminde ticaret izni"
                  deger={g.kurgu.zeminTicaret === undefined ? "bilinmiyor" : g.kurgu.zeminTicaret ? "var" : "yok"}
                  set={(v) => K("zeminTicaret")(v === "bilinmiyor" ? undefined : v === "var")}
                  secenekler={[["bilinmiyor", "Henüz teyit edilmedi"], ["var", "Var (plan ya da yol boyu ticaret kararı)"], ["yok", "Yok"]]}
                />
          <Onay ad="Şerefiye farkını hesapla" ipucu="Kat ve cepheye göre değer farkı" deger={!!ser?.acik} set={(v) => Y("serefiye")({ ...SEREFIYE, ...ser, acik: v })} />
          {ser?.acik && (
            <Izgara>
              <Sayi ad="Zemin daire katsayısı" deger={ser.zemin} set={(v) => Y("serefiye")({ ...ser, zemin: n(v, 1) })} />
              <Sayi ad="Kat başına artış" birim="%" deger={Math.round(ser.katArtisi * 1000) / 10} set={(v) => Y("serefiye")({ ...ser, katArtisi: n(v) / 100 })} />
              <Sayi ad="Ön cephe katsayısı" deger={ser.on} set={(v) => Y("serefiye")({ ...ser, on: n(v, 1) })} />
              <Sayi ad="Arka cephe katsayısı" deger={ser.arka} set={(v) => Y("serefiye")({ ...ser, arka: n(v, 1) })} />
              <Sayi ad="Birim değer" birim="TL/m²" ipucu="Net m². Boşsa satış fiyatı" adim="1000" deger={ser.birimDeger} set={(v) => Y("serefiye")({ ...ser, birimDeger: v })} />
            </Izgara>
          )}
              </Kart>
              <Kart baslik="Oranın sınanması" aciklama="Müteahhit tarafının hesabıdır, teklif dosyasına girmez.">
                <Izgara>
                  <Sayi ad="İnşaat maliyeti" birim="TL/m²" ipucu={g.maliyet?.kaynak ? `Maliyet modülünden: ${g.maliyet.kaynak}` : "Brüt m²"} adim="1000" deger={g.maliyet?.brutM2} set={L("brutM2")} />
                  <Sayi ad="Diğer giderler" birim="%" ipucu="Maliyetin yüzdesi" deger={yuzde(g.maliyet?.digerOran)} set={(v) => L("digerOran")(v === undefined ? undefined : v / 100)} />
                  <Sayi ad="Konut satış" birim="TL/m²" ipucu="Net m². Boşsa malike satış fiyatı" adim="1000" deger={g.satis?.konutNet} set={(v) => up((x) => ({ ...x, satis: { ...x.satis, konutNet: v } }))} />
                  <Sayi ad="Dükkân satış" birim="TL/m²" ipucu="Net m². Boşsa konutla aynı" adim="1000" deger={g.satis?.dukkanNet} set={(v) => up((x) => ({ ...x, satis: { ...x.satis, dukkanNet: v } }))} />
                  <Sayi ad="İnşaat süresi" birim="ay" adim="1" deger={g.ticari.sureAy} set={(v) => T("sureAy")(n(v))} />
                  <Sayi ad="Aylık kira" birim="TL" ipucu="Bölüm başına" adim="1000" deger={g.ticari.kiraAylik} set={(v) => T("kiraAylik")(n(v))} />
                  <Sayi ad="Taşınma" birim="TL" ipucu="Bölüm başına" adim="1000" deger={g.ticari.tasinma} set={(v) => T("tasinma")(n(v))} />
                  <Sayi ad="Hedef kâr" birim="%" ipucu="Cironun yüzdesi" deger={yuzde(g.maliyet?.hedefKar)} set={(v) => L("hedefKar")(v === undefined ? undefined : v / 100)} />
                </Izgara>
              </Kart>
              {gecis(3, "Teklif dosyasına geç")}
            </>
          )}

          {adim === 3 && (
            <>
              <div className="grid gap-3">
                <Dugme tur="ana" ikon={Download} onClick={() => window.print()} disabled={!s || eksik[3].length > 0 || hatalar.length > 0}>
                  PDF olarak kaydet
                </Dugme>
                <Not>Açılan pencerede hedef olarak “PDF olarak kaydet”i seçin.</Not>
              </div>
              <Kart baslik="Şartlar">
                <Izgara>
                  <Sayi ad="İnşaat süresi" birim="ay" adim="1" deger={g.ticari.sureAy} set={(v) => T("sureAy")(n(v))} zorunlu />
                  <Sayi ad="Aylık kira" birim="TL" adim="1000" deger={g.ticari.kiraAylik} set={(v) => T("kiraAylik")(n(v))} zorunlu />
                  <Sayi ad="Taşınma" birim="TL" adim="1000" deger={g.ticari.tasinma} set={(v) => T("tasinma")(n(v))} zorunlu />
                  <Sayi ad="Teminat mektubu" birim="TL" adim="1000000" deger={g.ticari.teminatMektubu} set={(v) => T("teminatMektubu")(n(v))} zorunlu />
                  <Sayi ad="İpotek" birim="TL" adim="1000000" deger={g.ticari.ipotek} set={(v) => T("ipotek")(n(v))} />
                </Izgara>
                <Metin ad="Gecikme cezası" deger={g.ticari.gecikme} set={T("gecikme")} />
                <Onay ad="Yarısı Bizden kampanyasına başvurulacak" deger={g.ticari.yarisiBizden} set={T("yarisiBizden")} />
              </Kart>
              <Kart baslik="Firma">
                <Izgara>
                  <Metin ad="Unvan" deger={g.firma.unvan} set={F("unvan")} zorunlu />
                  <Metin ad="Yetkili" deger={g.firma.yetkili} set={F("yetkili")} />
                  <Metin ad="Telefon" tur="tel" deger={g.firma.telefon} set={F("telefon")} />
                  <Metin ad="Teklif tarihi" tur="date" deger={g.tarih} set={(v) => up((x) => ({ ...x, tarih: v }))} />
                </Izgara>
              </Kart>
            </>
          )}
          <Not>Bilgiler yalnızca bu tarayıcıda saklanır.</Not>
        </aside>

        <main className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 print:block", adim === 1 && "xl:sticky xl:top-20")}>
          {adim === 0 && <AsamaYapi g={g} y={yapi} eksik={eksik[0]} />}
          {adim === 1 && <AsamaBina g={g} eksik={eksik[1]} net={(b) => eskiNetOf(b, g.katsayilar)} />}
          {adim >= 2 && !s && <Bekliyor eksik={eksik} git={setAdim} adlar={ASAMALAR.map((a) => a.ad)} son={3} />}
          {adim === 2 && s && (
            <AsamaPaylasim g={h} s={s} sec={K("artan")}>
              <Alternatifler
                liste={secenekler}
                varsayilan={g.satis?.konutNet || g.paylasim.m2FiyatNet}
                sec={(a) => up((x) => ({ ...x, kurgu: { ...x.kurgu, kattaDaire: a.kattaDaire, muteahhitKattaDaire: a.muteahhitKattaDaire, catiDubleks: a.catiDubleks } }))}
              />
            </AsamaPaylasim>
          )}
          {adim === 3 && s && eksik[3].length > 0 && <Bekliyor eksik={eksik} git={setAdim} adlar={ASAMALAR.map((a) => a.ad)} son={4} />}
          {adim === 3 && s && hatalar.length > 0 && (
            <Uyarilar l={hatalar} />
          )}
          {adim === 3 && s && eksik[3].length === 0 && hatalar.length === 0 && <TeklifDosyasi g={h} s={s} />}
        </main>
      </div>
      </div>
    </>
  );
}
