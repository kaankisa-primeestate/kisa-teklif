import type { OrtakFiyat, Proje } from "./tipler";

/**
 * Projelerin ve onaylanan fiyatların kaydı. Her değişiklik önce bu tarayıcıya,
 * bağlıysa ardından ortak veri tabanına yazılır. Bağlantı yokken yapılanlar
 * "kirli" işaretlenir ve bağlanınca gönderilir.
 */
export type Baglanti = "bekliyor" | "bagli" | "veritabani-yok" | "parola-yok" | "hata";

interface Kayit<T> {
  veri: T;
  /** Sunucudaki sürüm; 0 = sunucuya hiç yazılmadı */
  surum: number;
  kirli: boolean;
}

export interface Durum {
  projeler: Record<string, Kayit<Proje>>;
  fiyatlar: Record<string, Kayit<OrtakFiyat>>;
  silinen: string[];
  acik?: string;
  baglanti: Baglanti;
  gonderiliyor: boolean;
  bilgi?: string;
}

interface SunucuKaydi {
  tur: string;
  id: string;
  veri: unknown;
  surum: number;
}

const ANAHTAR = "kisa-maliyet:v1";
const BOS: Durum = { projeler: {}, fiyatlar: {}, silinen: [], baglanti: "bekliyor", gonderiliyor: false };

/** Sunucudan gelen kayıtları tarayıcıdakilerle birleştirir; gönderilmemiş yerel değişiklik ezilmez. */
export function birlestir(d: Durum, l: SunucuKaydi[]): Durum {
  const y: Durum = { ...d, projeler: { ...d.projeler }, fiyatlar: { ...d.fiyatlar } };
  const uzak = l.filter((k) => k.tur === "maliyet" && !d.silinen.includes(k.id));
  for (const k of uzak) if (!y.projeler[k.id]?.kirli) y.projeler[k.id] = { veri: k.veri as Proje, surum: k.surum, kirli: false };
  for (const [id, k] of Object.entries(y.projeler)) {
    if (uzak.some((u) => u.id === id)) continue;
    // Başka cihazda silinmiş. Sunucu bomboşsa silinmiş değil, yeni bağlanmış veri tabanıdır: yerel kopya gönderilir.
    if (k.surum > 0 && !k.kirli && l.length) delete y.projeler[id];
    else y.projeler[id] = { ...k, surum: 0, kirli: true };
  }
  const uf = l.filter((k) => k.tur === "fiyat");
  for (const k of uf) if (!y.fiyatlar[k.id]?.kirli) y.fiyatlar[k.id] = { veri: k.veri as OrtakFiyat, surum: k.surum, kirli: false };
  for (const [id, k] of Object.entries(y.fiyatlar)) if (!uf.some((u) => u.id === id)) y.fiyatlar[id] = { ...k, kirli: true };
  if (y.acik && !y.projeler[y.acik]) y.acik = undefined;
  return y;
}

let durum: Durum | undefined;
const dinleyen = new Set<() => void>();
let zaman: ReturnType<typeof setTimeout> | undefined;
let basladi = false;

export function oku(): Durum {
  if (!durum) {
    durum = BOS;
    try {
      const k = localStorage.getItem(ANAHTAR);
      if (k) durum = { ...BOS, ...JSON.parse(k) };
    } catch {}
  }
  return durum!;
}

function yaz(d: Durum) {
  durum = d;
  try {
    const { projeler, fiyatlar, silinen, acik } = d;
    localStorage.setItem(ANAHTAR, JSON.stringify({ projeler, fiyatlar, silinen, acik }));
  } catch {
    durum = { ...d, bilgi: "Tarayıcının kayıt alanı dolu ya da kapalı; değişiklikler saklanamadı." };
  }
  dinleyen.forEach((x) => x());
}

export function dinle(f: () => void) {
  dinleyen.add(f);
  if (!basladi) {
    basladi = true;
    void baglan();
  }
  return () => void dinleyen.delete(f);
}

export async function baglan() {
  try {
    const y = await fetch("/api/veri", { cache: "no-store" });
    const c = (await y.json()) as { durum: string; kayitlar?: SunucuKaydi[] };
    if (c.durum === "bagli" && c.kayitlar) {
      yaz({ ...birlestir(oku(), c.kayitlar), baglanti: "bagli", bilgi: undefined });
      gonder(0);
    } else yaz({ ...oku(), baglanti: c.durum === "parola-yok" || c.durum === "veritabani-yok" ? c.durum : "hata" });
  } catch {
    yaz({ ...oku(), baglanti: "hata" });
  }
}

function gonder(ms = 1200) {
  if (oku().baglanti !== "bagli") return;
  clearTimeout(zaman);
  zaman = setTimeout(() => void bosalt(), ms);
}

let calisiyor = false;
async function bosalt() {
  if (calisiyor) return gonder();
  calisiyor = true;
  yaz({ ...oku(), gonderiliyor: true });
  try {
    for (const id of oku().silinen) {
      const y = await fetch(`/api/veri?tur=maliyet&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!y.ok) throw new Error(String(y.status));
      yaz({ ...oku(), silinen: oku().silinen.filter((x) => x !== id) });
    }
    for (const alan of ["projeler", "fiyatlar"] as const)
      for (const [id, k] of Object.entries(oku()[alan])) {
        if (!k.kirli) continue;
        const y = await fetch("/api/veri", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tur: alan === "projeler" ? "maliyet" : "fiyat", id, veri: k.veri, surum: k.surum }) });
        const c = (await y.json()) as { surum?: number; kayit?: SunucuKaydi | null };
        const s = oku();
        const simdi = s[alan][id];
        if (y.ok && c.surum) {
          // Gönderim sırasında yeniden değiştiyse kirli kalır
          if (simdi) yaz({ ...s, [alan]: { ...s[alan], [id]: { ...simdi, surum: c.surum, kirli: simdi.veri !== k.veri } } });
        } else if (y.status === 409 && alan === "projeler" && simdi) {
          const p = { ...s.projeler };
          if (c.kayit) {
            const yeni = crypto.randomUUID();
            const veri = simdi.veri as Proje;
            p[id] = { veri: c.kayit.veri as Proje, surum: c.kayit.surum, kirli: false };
            p[yeni] = { veri: { ...veri, id: yeni, ad: `${veri.ad} (bu cihazdaki kopya)` }, surum: 0, kirli: true };
            yaz({ ...s, projeler: p, acik: s.acik === id ? yeni : s.acik, bilgi: `“${veri.ad}” başka bir cihazda da değiştirilmiş. Sizdeki hâli ayrı kopya olarak saklandı.` });
          } else {
            p[id] = { ...simdi, surum: 0 } as Kayit<Proje>;
            yaz({ ...s, projeler: p });
          }
        } else if (!y.ok) throw new Error(String(y.status));
      }
    yaz({ ...oku(), gonderiliyor: false });
    const s = oku();
    if ([...Object.values(s.projeler), ...Object.values(s.fiyatlar)].some((k) => k.kirli)) gonder();
  } catch {
    yaz({ ...oku(), gonderiliyor: false, baglanti: "hata" });
  } finally {
    calisiyor = false;
  }
}

export function projeYaz(p: Proje) {
  const s = oku();
  yaz({ ...s, projeler: { ...s.projeler, [p.id]: { veri: p, surum: s.projeler[p.id]?.surum ?? 0, kirli: true } }, acik: p.id });
  gonder();
}

export function projeAc(id: string | undefined) {
  yaz({ ...oku(), acik: id });
}

export function projeSil(id: string) {
  const s = oku();
  const p = { ...s.projeler };
  const sunucuda = (p[id]?.surum ?? 0) > 0;
  delete p[id];
  yaz({ ...s, projeler: p, silinen: sunucuda ? [...s.silinen, id] : s.silinen, acik: s.acik === id ? undefined : s.acik });
  gonder(0);
}

export function fiyatYaz(l: Record<string, OrtakFiyat>) {
  if (!Object.keys(l).length) return;
  const s = oku();
  const f = { ...s.fiyatlar };
  for (const [k, veri] of Object.entries(l)) f[k] = { veri, surum: f[k]?.surum ?? 0, kirli: true };
  yaz({ ...s, fiyatlar: f });
  gonder();
}

export const bilgiKapat = () => yaz({ ...oku(), bilgi: undefined });
