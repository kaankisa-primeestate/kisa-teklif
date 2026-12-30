"use client";

import { ArrowLeft, ArrowRight, Building2, Check, ChevronDown, Cloud, CloudOff, FilePlus2, FolderOpen, Layers, RefreshCw, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bugun as bugunTarihi } from "@/engine/bos";
import { bosProje, eksikBina, olculer } from "@/maliyet/bina";
import { baglan, bilgiKapat, dinle, fiyatYaz, oku, projeAc, projeSil, projeYaz, type Durum } from "@/maliyet/depo";
import { fiyatDegistir, fiyatGeri, icmal, kalemleriKur, onayla, ortakFiyat, type PiyasaFiyatlar } from "@/maliyet/hesap";
import { ASAMALAR, KALEMLER } from "@/maliyet/kalemler";
import { lira } from "@/maliyet/sayi";
import type { FiyatKaynagi, Kalem, KalemKaydi, OrtakFiyat, PiyasaFiyat, Proje } from "@/maliyet/tipler";
import Moduller from "../Moduller";
import { BosDurum, Dugme, GIRDI, cx } from "../ui";
import AsamaEkrani from "./AsamaEkrani";
import BinaGirisi from "./BinaGirisi";
import IcmalDosyasi from "./IcmalDosyasi";
import IcmalEkrani from "./IcmalEkrani";
import type { Alan } from "./KalemSatiri";

const SON = ASAMALAR.length + 1;
const EKRANLAR = ["Bina", ...ASAMALAR.map((a) => a.ad), "İcmal"];
const ALT = (e: number) => (e === 0 ? "Teklifteki binayı aktarın ya da başka bir binayı girin. Program bütün metrajı buradan çıkarır." : e === SON ? "Bütün aşamaların toplamı, genel gider, beklenmeyen gider ve KDV." : "Her kalemin miktarını ve fiyatını kontrol edin. Değiştirin ya da onaylayın.");

const BAGLANTI: Record<Durum["baglanti"], string> = {
  bekliyor: "Bağlanıyor",
  bagli: "Ortak kayıt açık",
  "veritabani-yok": "Yalnız bu tarayıcıda",
  "parola-yok": "Yalnız bu tarayıcıda",
  hata: "Bağlantı kurulamadı",
};
const BAGLANTI_ACIKLAMA: Record<Durum["baglanti"], string> = {
  bekliyor: "Ortak kayıtlara bağlanılıyor.",
  bagli: "Projeler ve fiyatlar ortak veri tabanına kaydediliyor.",
  "veritabani-yok": "Ortak veri tabanı henüz bağlanmadı. Projeler ve fiyatlar yalnızca bu tarayıcıda saklanıyor.",
  "parola-yok": "Siteye parola konmadığı için ortak kayıt kapalı. Projeler ve fiyatlar yalnızca bu tarayıcıda saklanıyor.",
  hata: "Ortak kayıtlara ulaşılamadı. Değişiklikler bu tarayıcıda duruyor, bağlanınca gönderilecek.",
};

export default function MaliyetUygulama() {
  const d = useSyncExternalStore(dinle, oku);
  const [ekran, setEkranHam] = useState(0);
  const [piyasa, setPiyasa] = useState<{ fiyatlar: PiyasaFiyatlar; hata?: string }>({ fiyatlar: {} });
  const [bugun] = useState(bugunTarihi);
  const pencere = useRef<HTMLDialogElement>(null);
  const [silinecek, setSilinecek] = useState<string>();

  useEffect(() => {
    let iptal = false;
    fetch("/api/fiyat")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((c: { fiyatlar: PiyasaFiyat[]; okunamayan: string[] }) => {
        if (iptal) return;
        setPiyasa({ fiyatlar: Object.fromEntries(c.fiyatlar.map((x) => [x.anahtar, x])), hata: c.okunamayan.length ? `${c.okunamayan.length} piyasa sayfası okunamadı; o malzemelerin fiyatını siz girin.` : undefined });
      })
      .catch(() => !iptal && setPiyasa({ fiyatlar: {}, hata: "Piyasa fiyatlarına ulaşılamadı; fiyatları siz girin ya da daha sonra yeniden açın." }));
    return () => {
      iptal = true;
    };
  }, []);

  const setEkran = (e: number) => {
    setEkranHam(e);
    window.scrollTo(0, 0);
  };
  const p = d.acik ? d.projeler[d.acik]?.veri : undefined;
  const ortak = useMemo(() => Object.fromEntries(Object.entries(d.fiyatlar).map(([k, v]) => [k, v.veri])), [d.fiyatlar]);
  const eksik = useMemo(() => (p ? eksikBina(p.bina) : []), [p]);
  const h = useMemo(() => {
    if (!p || eksik.length) return undefined;
    const { liste, cikan } = kalemleriKur(p, ortak, piyasa.fiyatlar);
    return { liste, cikan, i: icmal(p, liste), alan: olculer(p.bina, p.katsayi).toplam };
  }, [p, eksik, ortak, piyasa]);
  const kalemPiyasa = useMemo(() => Object.fromEntries(KALEMLER.filter((k) => k.piyasa).map((k) => [k.id, piyasa.fiyatlar[k.piyasa!]])), [piyasa]);

  const yeniProje = () => {
    projeYaz(bosProje(crypto.randomUUID()));
    setEkran(0);
    pencere.current?.close();
  };
  // Her değişiklik en son kayıt üzerine yapılır; aynı anda iki kutu işlenirse biri ötekini ezmez
  const degistir = (f: (p: Proje) => Proje) => {
    const s = oku();
    const x = s.acik ? s.projeler[s.acik]?.veri : undefined;
    if (x) projeYaz(f(x));
  };

  /** Kalemleri onaylar ve kullanıcının yazdığı fiyatları ortak listeye geçirir */
  const onaylaYaz = (x: Proje, idler: string[]): Proje => {
    const s = oku();
    const eski = Object.fromEntries(Object.entries(s.fiyatlar).map(([k, v]) => [k, v.veri]));
    const kayit = { ...x.kayit };
    const yeni: Record<string, OrtakFiyat> = {};
    for (const k of kalemleriKur(x, eski, piyasa.fiyatlar).liste) {
      if (!idler.includes(k.id) || k.eksik.length) continue;
      kayit[k.id] = onayla(kayit[k.id], k);
      const f = ortakFiyat(k, eski[k.fiyatAnahtari ?? ""], bugun);
      if (f) yeni[k.fiyatAnahtari!] = f;
    }
    fiyatYaz(yeni);
    return { ...x, kayit };
  };

  const siz: FiyatKaynagi = { tur: "siz", ad: "Sizin fiyatınız", tarih: bugun };
  const alanYaz = (k: Kalem, alan: Alan, v: number | undefined) =>
    degistir((x) => {
      const r = x.kayit[k.id];
      const ile = (y: KalemKaydi): Proje => ({ ...x, kayit: { ...x.kayit, [k.id]: y } });
      if (alan === "miktar" || alan === "fire") {
        const y = ile({ ...r, [alan]: v });
        return v === undefined ? y : onaylaYaz(y, [k.id]);
      }
      if (v !== undefined) return onaylaYaz(ile(fiyatDegistir(r, k, alan, v, siz)), [k.id]);
      const g = fiyatGeri(r, k, alan, k.fiyatAnahtari ? oku().fiyatlar[k.fiyatAnahtari]?.veri : undefined);
      if (g.ortak) fiyatYaz({ [k.fiyatAnahtari!]: g.ortak });
      return ile(g.r);
    });

  const kayitYaz = (id: string, r: Partial<KalemKaydi>) => degistir((x) => ({ ...x, kayit: { ...x.kayit, [id]: { ...x.kayit[id], ...r } } }));
  const projeler = Object.values(d.projeler).sort((a, b) => a.veri.ad.localeCompare(b.veri.ad, "tr"));
  const kirli = projeler.some((x) => x.kirli) || Object.values(d.fiyatlar).some((x) => x.kirli);
  const asama = (e: number) => (e > 0 && e < SON ? h?.i.asamalar[e - 1] : undefined);

  const isaret = (e: number) => {
    const a = asama(e);
    const say = e === 0 ? eksik.length : a ? a.gerekli + a.bekleyen : 0;
    if (e === SON || (e > 0 && !h)) return null;
    return say ? (
      <span title={e === 0 ? `${say} bilgi eksik` : `${a!.gerekli} fiyat gerekli, ${a!.bekleyen} onay bekliyor`} className={cx("grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-[11px] font-semibold tabular-nums", e === 0 || a!.gerekli ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700")}>
        {say}
      </span>
    ) : (
      <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700" title="Tamam">
        <Check className="size-3" strokeWidth={3} aria-hidden />
      </span>
    );
  };

  return (
    <>
      <div className="print:hidden">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <Moduller etkin="maliyet" />
              {p && <span className="truncate text-sm text-slate-500 max-md:hidden">{p.ad}</span>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="flex items-center gap-1.5 text-[13px] text-slate-500 max-lg:hidden" title={BAGLANTI_ACIKLAMA[d.baglanti]} role="status">
                {d.baglanti === "bagli" ? <Cloud className="size-4 text-emerald-700" aria-hidden /> : <CloudOff className="size-4" aria-hidden />}
                {d.baglanti === "bagli" && (d.gonderiliyor || kirli) ? "Kaydediliyor" : BAGLANTI[d.baglanti]}
              </span>
              <Dugme kucuk ikon={FolderOpen} onClick={() => pencere.current?.showModal()}>
                <span className="max-sm:sr-only">Projeler</span>
              </Dugme>
            </div>
          </div>
        </header>

        <dialog ref={pencere} onClose={() => setSilinecek(undefined)} className="m-auto w-[min(calc(100%-2rem),34rem)] rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-lg backdrop:bg-slate-900/30" aria-labelledby="projeler-baslik">
          <div className="flex items-center justify-between gap-3">
            <h2 id="projeler-baslik" className="text-base font-semibold">
              Projeler
            </h2>
            <Dugme kucuk tur="sessiz" ikon={X} aria-label="Kapat" onClick={() => pencere.current?.close()} />
          </div>
          <p className="mt-1 text-[13px] leading-5 text-slate-500">{BAGLANTI_ACIKLAMA[d.baglanti]}</p>
          {d.baglanti === "hata" && (
            <Dugme kucuk ikon={RefreshCw} className="mt-3" onClick={() => void baglan()}>
              Yeniden bağlan
            </Dugme>
          )}
          <ul className="mt-4 max-h-[50vh] divide-y divide-slate-200 overflow-auto">
            {projeler.map(({ veri }) => (
              <li key={veri.id} className="flex items-center gap-2 py-2">
                {silinecek === veri.id ? (
                  <>
                    <span className="min-w-0 flex-1 text-[13px] text-slate-700">“{veri.ad}” {d.baglanti === "bagli" ? "herkes için" : ""} silinsin mi? Geri alınamaz.</span>
                    <Dugme kucuk onClick={() => setSilinecek(undefined)}>
                      Vazgeç
                    </Dugme>
                    <Dugme
                      kucuk
                      tur="tehlike"
                      onClick={() => {
                        projeSil(veri.id);
                        setSilinecek(undefined);
                        setEkran(0);
                      }}
                    >
                      Sil
                    </Dugme>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className={cx("min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-left text-sm transition-all outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-ana/40", d.acik === veri.id && "font-semibold text-ana")}
                      onClick={() => {
                        projeAc(veri.id);
                        setEkran(0);
                        pencere.current?.close();
                      }}
                    >
                      {veri.ad || "Adsız proje"}
                    </button>
                    <Dugme kucuk tur="sessiz" ikon={Trash2} aria-label={`${veri.ad} projesini sil`} onClick={() => setSilinecek(veri.id)} />
                  </>
                )}
              </li>
            ))}
            {!projeler.length && <li className="py-4 text-sm text-slate-500">Kayıtlı proje yok.</li>}
          </ul>
          <Dugme tur="ana" ikon={FilePlus2} className="mt-5 w-full" onClick={yeniProje}>
            Yeni proje
          </Dugme>
        </dialog>

        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-10">
          {d.bilgi && (
            <div role="alert" className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 py-2 pr-2 pl-4 text-[13px] leading-5 text-amber-900">
              {d.bilgi}
              <Dugme kucuk tur="sessiz" ikon={X} aria-label="Kapat" onClick={bilgiKapat} />
            </div>
          )}
          {!p ? (
            <BosDurum ikon={Building2} baslik="Maliyet hesabına başlayın" aciklama="Bina bilgisini girin; program iş kalemlerini ve miktarlarını çıkarsın. Bulabildiği fiyatları getirir, bulamadıklarını sizden ister.">
              <div className="flex flex-wrap gap-3">
                <Dugme tur="ana" ikon={FilePlus2} onClick={yeniProje}>
                  Yeni proje
                </Dugme>
                {projeler.length > 0 && (
                  <Dugme ikon={FolderOpen} onClick={() => pencere.current?.showModal()}>
                    Kayıtlı projeler
                  </Dugme>
                )}
              </div>
            </BosDurum>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-8">
              <nav aria-label="Aşamalar" className="lg:sticky lg:top-6">
                <label className="relative block lg:hidden">
                  <span className="sr-only">Aşama seçin</span>
                  <select className={cx(GIRDI, "h-11 appearance-none pr-9 pl-3 font-medium")} value={ekran} onChange={(e) => setEkran(Number(e.target.value))}>
                    {EKRANLAR.map((ad, e) => {
                      const a = asama(e);
                      return (
                        <option key={ad} value={e}>
                          {e > 0 && e < SON ? `${e}. ` : ""}
                          {ad}
                          {a && a.gerekli + a.bekleyen > 0 ? ` (${a.gerekli + a.bekleyen})` : ""}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-3.5 right-3 size-4 text-slate-500" aria-hidden />
                </label>
                <ul className="grid gap-0.5 max-lg:hidden">
                  {EKRANLAR.map((ad, e) => (
                    <li key={ad}>
                      <button
                        type="button"
                        aria-current={ekran === e ? "step" : undefined}
                        onClick={() => setEkran(e)}
                        className={cx("flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-all outline-none focus-visible:ring-2 focus-visible:ring-ana/40", ekran === e ? "bg-white font-semibold text-ana shadow-xs ring-1 ring-slate-200" : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900")}
                      >
                        <span className="min-w-0">
                          {e > 0 && e < SON ? `${e}. ${ASAMALAR[e - 1].kisa}` : ad}
                        </span>
                        {isaret(e)}
                      </button>
                    </li>
                  ))}
                </ul>
                {h && (
                  <p className="mt-4 border-t border-slate-200 px-3 pt-4 text-[13px] text-slate-500 max-lg:hidden">
                    {h.i.taslak ? "Taslak toplam" : "Toplam"}, KDV hariç
                    <span className="mt-0.5 block text-base font-semibold text-slate-900 tabular-nums">{lira(h.i.araToplam)}</span>
                  </p>
                )}
              </nav>
              <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight">{EKRANLAR[ekran]}</h1>
                  <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">{ALT(ekran)}</p>
                </div>
                {ekran === 0 && <BinaGirisi key={p.id} p={p} set={degistir} ileri={() => setEkran(1)} />}
                {ekran > 0 && !h && (
                  <BosDurum ikon={Layers} baslik="Önce bina bilgileri" aciklama={`Metraj çıkarmak için ${eksik.length} bilgi daha gerekiyor: ${eksik.join(", ")}.`}>
                    <Dugme tur="ana" onClick={() => setEkran(0)}>
                      Bina bilgilerine git
                    </Dugme>
                  </BosDurum>
                )}
                {ekran > 0 && h && piyasa.hata && ekran < 6 && <p className="text-[13px] leading-5 text-amber-800">{piyasa.hata}</p>}
                {ekran > 0 && ekran < SON && h && (
                  <AsamaEkrani
                    key={`${p.id}-${ekran}`}
                    a={h.i.asamalar[ekran - 1]}
                    liste={h.liste.filter((k) => k.asama === ekran)}
                    cikan={h.cikan.filter((k) => k.asama === ekran)}
                    bugun={bugun}
                    piyasa={kalemPiyasa}
                    set={alanYaz}
                    onayla={(l) => degistir((x) => onaylaYaz(x, l.map((k) => k.id)))}
                    cikar={(k) => kayitYaz(k.id, { cikar: true })}
                    geriKoy={(id) => kayitYaz(id, { cikar: undefined })}
                    ekle={(ad, birim) => degistir((x) => ({ ...x, ek: [...x.ek, { id: `ek-${crypto.randomUUID().slice(0, 8)}`, asama: ekran, ad, birim }] }))}
                  />
                )}
                {ekran === SON && h && (
                  <IcmalEkrani
                    key={p.id}
                    p={p}
                    liste={h.liste}
                    i={h.i}
                    alan={h.alan}
                    git={setEkran}
                    setOran={(oranlar) => degistir((x) => ({ ...x, oranlar }))}
                    fiyatlariAl={(l) =>
                      degistir((x) => {
                        const kayit = { ...x.kayit };
                        const k: FiyatKaynagi = { tur: "excel", ad: "Excel listeniz", tarih: bugun };
                        for (const f of l) {
                          const kalem = h.liste.find((y) => y.id === f.id);
                          if (!kalem) continue;
                          if (f.malzeme !== undefined) kayit[f.id] = fiyatDegistir(kayit[f.id], kalem, "malzeme", f.malzeme, k);
                          if (f.iscilik !== undefined) kayit[f.id] = fiyatDegistir(kayit[f.id], kalem, "iscilik", f.iscilik, k);
                        }
                        return { ...x, kayit };
                      })
                    }
                  />
                )}
                {ekran > 0 && h && (
                  <div className="flex justify-between gap-3">
                    <Dugme ikon={ArrowLeft} onClick={() => setEkran(ekran - 1)}>
                      Önceki
                    </Dugme>
                    {ekran < SON && (
                      <Dugme tur="ana" onClick={() => setEkran(ekran + 1)}>
                        {ekran + 1 === SON ? "İcmale geç" : "Sonraki aşama"}
                        <ArrowRight className="size-4" aria-hidden />
                      </Dugme>
                    )}
                  </div>
                )}
              </main>
            </div>
          )}
        </div>
      </div>
      {p && h && ekran === SON && <IcmalDosyasi p={p} liste={h.liste} i={h.i} alan={h.alan} tarih={bugun} />}
    </>
  );
}
