import { fmt } from "@/engine/hesap";
import { ORTAK_ADLARI, katOrtaklari } from "@/engine/bina";
import type { BinaTarifi, MevcutBolum, Oturum, Parsel, TeklifGirdisi, TeklifSonucu, YeniBolum } from "@/engine/types";

const OWN = ["#e3efe2", "#5d9a63"];
const CON = ["#f6e1da", "#b9533f"];
const COM = ["#ece8e1", "#a39a8b"];
const YAZI = "#1f1c19";
const SOLUK = "#6b6359";
const cepheAd = (c: string) => (c === "on" ? "ön" : "arka");
/** Çekirdeğin (merdiven, asansör, hol) kat planında kapladığı pay, çizim kabulü */
const CEKIRDEK = 0.13;

export const katAdi = (k: number) => (k < 0 ? `${-k}. bodrum` : k === 0 ? "Zemin" : `${k}. kat`);

interface Birim {
  ad: string;
  alt?: string;
  alan: number;
  renk: string[];
  bos?: boolean;
}

/** Bir katın ölçekli şeması. Yol cephesi altta; alanlar brüt paylarıyla orantılı. */
function KatPlani({ on, arka, gen, der, etiket }: { on: Birim[]; arka: Birim[]; gen: number; der: number; etiket: string }) {
  const olcek = Math.min(300 / gen, 230 / der);
  const W = gen * olcek;
  const H = der * olcek;
  const x0 = (400 - W) / 2;
  const y0 = 12;
  const t = (l: Birim[]) => l.reduce((s, b) => s + b.alan, 0);
  const toplam = t(on) + t(arka) || 1;
  const hArka = (H * t(arka)) / toplam;
  const cw = W * 0.24;
  const ch = (W * H * CEKIRDEK) / cw;
  // İki sıra varsa çekirdek ortada, tek sıra varsa arka duvarda
  const cy = Math.max(0, Math.min(H - ch, hArka > 0 && hArka < H ? hArka - ch / 2 : 0));
  const sira = (l: Birim[], y: number, h: number, ust: boolean) => {
    let x = x0;
    return l.map((b, i) => {
      const w = (W * b.alan) / t(l);
      // Kutunun ortası merdivene denk geliyorsa yazı kutunun boş kalan geniş yanına yazılır
      const c0 = x0 + (W - cw) / 2;
      const cakisir = x + w / 2 > c0 - 20 && x + w / 2 < c0 + cw + 20 && c0 - x > 50;
      const cx = cakisir ? (x + c0) / 2 : x + w / 2;
      const ty = cakisir ? y + h / 2 - 2 : ust ? y + Math.min(20, h * 0.35) : y + h - Math.min(22, h * 0.4);
      const kutu = (
        <g key={i}>
          <rect x={x} y={y} width={w} height={h} fill={b.renk[0]} stroke={b.renk[1]} strokeWidth="1.4" strokeDasharray={b.bos ? "4 3" : undefined} />
          <text x={cx} y={ty} fontSize="10" fontWeight="700" textAnchor="middle" fill={YAZI}>
            {w < 34 ? "" : b.ad}
          </text>
          {b.alt && w >= 34 && (
            <text x={cx} y={ty + 12} fontSize="9.5" textAnchor="middle" fill={YAZI}>
              {b.alt}
            </text>
          )}
        </g>
      );
      x += w;
      return kutu;
    });
  };
  return (
    <svg viewBox={`0 0 400 ${H + 46}`} role="img" aria-label={etiket}>
      {sira(arka, y0, hArka, true)}
      {sira(on, y0 + hArka, H - hArka, false)}
      <rect x={x0 + (W - cw) / 2} y={y0 + cy} width={cw} height={ch} fill={COM[0]} stroke={COM[1]} strokeWidth="1.2" />
      <text x={200} y={y0 + cy + ch / 2 + 3} fontSize="8.5" textAnchor="middle" fill={YAZI}>
        merdiven
      </text>
      <rect x={x0} y={y0} width={W} height={H} fill="none" stroke={YAZI} strokeWidth="2.2" />
      <text x={200} y={y0 + H + 14} fontSize="10" textAnchor="middle" fill={SOLUK}>
        {fmt(gen, 1)} m · yol cephesi
      </text>
      <text x={x0 - 6} y={y0 + H / 2} fontSize="10" textAnchor="middle" fill={SOLUK} transform={`rotate(-90 ${x0 - 6} ${y0 + H / 2})`}>
        {fmt(der, 1)} m
      </text>
    </svg>
  );
}

/** Birbirinin aynı katları gruplayıp her düzen için bir plan çizer. */
export function KatPlanlari({ g, s, enCok = 6 }: { g: TeklifGirdisi; s: TeklifSonucu; enCok?: number }) {
  const enUst = s.malikKatSayisi + s.muteahhitKatSayisi;
  const k = g.katsayilar.brutEmsal;
  const katBrut = (l: YeniBolum[], kat: number) => l.reduce((t, b) => t + b.alan.brut - (b.catiAlani?.brut ?? 0), 0) + (kat === 0 ? (g.kurgu.girisEmsal || 0) * k : 0);
  const katlar = Array.from({ length: enUst + 1 }, (_, kat) => ({ kat, l: s.yeniBolumler.filter((b) => b.kat === kat) })).filter((x) => katBrut(x.l, x.kat) > 0);
  const buyuk = Math.max(...katlar.map((x) => katBrut(x.l, x.kat)));
  // Bütün katlar aynı cephe genişliğinde; derinlik kat alanından çıkar
  // Zemin genelde daha büyüktür; oran normal kattan alınır, zemin geriye doğru uzar
  const normal = Math.max(0, ...katlar.filter((x) => x.kat > 0).map((x) => katBrut(x.l, x.kat))) || buyuk;
  let gen = Math.sqrt(normal * 1.35);
  if (s.oturum && s.oturum.genislik > 0) {
    gen = Math.min(gen, s.oturum.genislik);
    if (buyuk / gen > s.oturum.derinlik) gen = Math.min(s.oturum.genislik, buyuk / s.oturum.derinlik);
  }
  const gruplar: { ilk: number; son: number; l: YeniBolum[] }[] = [];
  const imza = (l: YeniBolum[]) => l.map((b) => `${b.sahip}${b.tip}${b.cephe}${b.alan.net.toFixed(1)}`).join("|");
  for (const { kat, l } of katlar) {
    const o = gruplar.at(-1);
    if (o && o.ilk > 0 && imza(o.l) === imza(l)) o.son = kat;
    else gruplar.push({ ilk: kat, son: kat, l });
  }
  const birim = (b: YeniBolum): Birim => {
    const alt = b.alan.net - (b.catiAlani?.net ?? 0);
    return {
      ad: b.tip === "dukkan" ? "Dükkân" : b.sahip === "malik" ? "Malik" : "Müteahhit",
      alt: `${fmt(alt, 1)} net${b.catiAlani ? ` + ${fmt(b.catiAlani.net, 1)} çatı` : ""}`,
      alan: b.alan.brut - (b.catiAlani?.brut ?? 0),
      renk: b.sahip === "malik" ? OWN : CON,
    };
  };
  return (
    <>
      <div className="planlar">
        {gruplar.slice(0, enCok).map(({ ilk, son, l }) => {
          const alan = katBrut(l, ilk);
          const ad = ilk === son ? katAdi(ilk) : `${ilk}–${son}. katlar`;
          const on = l.filter((b) => b.cephe === "on").map(birim);
          if (ilk === 0 && g.kurgu.girisEmsal) on.splice(Math.ceil(on.length / 2), 0, { ad: "Giriş", alan: g.kurgu.girisEmsal * k, renk: COM });
          const arka = l.filter((b) => b.cephe === "arka").map(birim);
          // Zemin üst kattan küçükse kalan yer boş gösterilir; bina kütlesi değişmez
          const bos = ilk === 0 ? Math.max(0, katBrut(katlar[1]?.l ?? [], 1) - alan) : 0;
          if (bos > 5) arka.push({ ad: "Boş / ortak", alt: `${fmt(bos, 0)} m²`, alan: bos, renk: ["#ffffff", COM[1]], bos: true });
          return (
            <figure key={ilk}>
              <figcaption>
                <b>{ad}</b> {fmt(alan, 0)} m² brüt
              </figcaption>
              <KatPlani on={on} arka={arka} gen={gen} der={(alan + (bos > 5 ? bos : 0)) / gen} etiket={`${ad} planı`} />
            </figure>
          );
        })}
      </div>
      {gruplar.length > enCok && <p className="soluk">{gruplar.length - enCok} farklı kat düzeni daha var; kat tablosuna bakın.</p>}
      <p className="soluk">
        Ölçekli yerleşim şemasıdır, mimari plan değildir.{" "}
        {s.oturum ? "Bina genişliği bahçe mesafelerinden sonra kalan alana göre alındı." : "Parsel ölçüsü girilmediği için bina eni ve derinliği kabuldür."}
      </p>
    </>
  );
}

/** Parsel, bahçe mesafeleri ve binanın oturabileceği alan */
export function Vaziyet({ p, oturum, taban }: { p: Parsel; oturum: Oturum; taban: number }) {
  const en = p.en!;
  const boy = p.boy!;
  const o = Math.min(300 / en, 260 / boy);
  const x0 = (400 - en * o) / 2;
  const on = Math.max(0, boy - oturum.arka - oturum.derinlik);
  const bx = x0 + oturum.yan * o;
  const by = 10 + oturum.arka * o;
  const H = boy * o;
  return (
    <svg viewBox={`0 0 400 ${H + 40}`} role="img" aria-label="Vaziyet şeması">
      <rect x={x0} y={10} width={en * o} height={H} fill="#f1f4ea" stroke={YAZI} strokeWidth="1.6" />
      <rect x={bx} y={by} width={oturum.genislik * o} height={oturum.derinlik * o} fill="#f3e9da" stroke="#a87c3c" strokeWidth="1.8" strokeDasharray="5 3" />
      <text x={200} y={by + (oturum.derinlik * o) / 2 - 4} fontSize="11" fontWeight="700" textAnchor="middle" fill={YAZI}>
        {fmt(oturum.genislik, 1)} × {fmt(oturum.derinlik, 1)} m
      </text>
      <text x={200} y={by + (oturum.derinlik * o) / 2 + 11} fontSize="10" textAnchor="middle" fill={SOLUK}>
        {fmt(oturum.alan, 0)} m²
      </text>
      <text x={200} y={by + (oturum.derinlik * o) / 2 + 25} fontSize="10" textAnchor="middle" fill={SOLUK}>
        taban en çok {fmt(Math.min(taban, oturum.alan), 0)}
      </text>
      <text x={200} y={10 + (oturum.arka * o) / 2 + 4} fontSize="9.5" textAnchor="middle" fill={SOLUK}>
        arka {fmt(oturum.arka, 1)} m
      </text>
      <text x={200} y={10 + H - (on * o) / 2 + 4} fontSize="9.5" textAnchor="middle" fill={SOLUK}>
        ön {fmt(on, 1)} m
      </text>
      <text x={x0 - 6} y={10 + H / 2} fontSize="10" textAnchor="middle" fill={SOLUK} transform={`rotate(-90 ${x0 - 6} ${10 + H / 2})`}>
        {fmt(boy, 1)} m · yan {fmt(oturum.yan, 1)} m
      </text>
      <text x={200} y={H + 26} fontSize="10" textAnchor="middle" fill={SOLUK}>
        {fmt(en, 1)} m · yol
      </text>
    </svg>
  );
}

/** Mevcut binanın kat kat bölümleri */
export function EskiKesit({ mevcut, bina, net }: { mevcut: MevcutBolum[]; bina?: BinaTarifi; net: (b: MevcutBolum) => number }) {
  const ortaklar = katOrtaklari(bina);
  const katlar = [...new Set([...mevcut.map((b) => b.kat), ...ortaklar.keys()])].filter(Number.isFinite).sort((a, b) => b - a);
  const satir = (kat: number) => {
    const o = ortaklar.get(kat);
    const l = mevcut.filter((b) => b.kat === kat).sort((a, b) => (a.cephe === b.cephe ? a.no - b.no : a.cephe === "on" ? -1 : 1));
    return (
      <div className="row" key={kat}>
        <div className="units">
          {l.map((b, i) => (
            <div key={i} className={`u ${b.kullanim === "dukkan" ? "D" : "M"}`}>
              <b>
                BB {b.no} · {b.kullanim === "dukkan" ? "dükkân" : cepheAd(b.cephe)}
              </b>
              {net(b) > 0 ? `${fmt(net(b), 1)} net` : "m² girilmedi"}
            </div>
          ))}
          {o?.ortak.map((x) => (
            <div key={x} className="u C">
              {ORTAK_ADLARI[x]}
            </div>
          ))}
          {!l.length && !o?.ortak.length && <div className="u C">Boş kat</div>}
        </div>
        <span className="lab">{o?.cati ? "Çatı" : katAdi(kat)}</span>
      </div>
    );
  };
  return (
    <div className="kesit">
      {katlar.filter((k) => k >= 0).map(satir)}
      <div className="gr" />
      {katlar.filter((k) => k < 0).map(satir)}
    </div>
  );
}

/** Yeni binanın dağılım şeması: kat kat hangi bölüm kimin */
export function Kesit({ g, s, eskiler }: { g: TeklifGirdisi; s: TeklifSonucu; eskiler?: boolean }) {
  const enUst = s.malikKatSayisi + s.muteahhitKatSayisi;
  const eskiNo = new Map(s.eslesmeler.map((e) => [e.yeni.no, e]));
  const u = (b: YeniBolum) => {
    const e = eskiler ? eskiNo.get(b.no) : undefined;
    return (
      <div key={b.no} className={`u ${b.sahip === "malik" ? "M" : "T"}`} style={{ flexGrow: b.alan.net - (b.catiAlani?.net ?? 0) }}>
        <b>
          BB {b.no}
          {b.tip === "dukkan" ? " · dükkân" : b.tip === "dubleks" ? " · dubleks" : ` · ${cepheAd(b.cephe)}`}
        </b>
        {fmt(b.alan.net, eskiler ? 1 : 2)} N{e ? ` · eski BB ${e.eski.no}` : ""}
      </div>
    );
  };
  const rows: React.ReactNode[] = [];
  if (s.katlar.some((k) => k.ad === "Çatı")) {
    rows.push(
      <div className="row" key="cati">
        <div className="units">
          {Array.from({ length: s.yeniBolumler.filter((b) => b.tip === "dubleks").length }, (_, i) => (
            <div key={i} className="u T">
              <b>Dubleks üst</b>
              {fmt(g.kurgu.catiAlani)} E
            </div>
          ))}
        </div>
        <span className="lab">Çatı</span>
      </div>,
    );
  }
  for (let kat = enUst; kat >= 1; kat--) {
    rows.push(
      <div className="row" key={kat}>
        <div className="units">{s.yeniBolumler.filter((b) => b.kat === kat).map(u)}</div>
        <span className="lab">{kat}. kat</span>
      </div>,
    );
  }
  const zemin = s.yeniBolumler.filter((b) => b.kat === 0);
  const dukkan = zemin.filter((b) => b.tip === "dukkan" && b.sahip === "malik");
  const diger = zemin.filter((b) => !(b.tip === "dukkan" && b.sahip === "malik"));
  rows.push(
    <div className="row" key="z">
      <div className="units">
        {dukkan.map(u)}
        <div className="u C" style={{ flexGrow: 25 }}>
          <b>Giriş</b>
        </div>
        {diger.map(u)}
      </div>
      <span className="lab">Zemin</span>
    </div>,
  );
  return (
    <div className="kesit">
      {rows}
      <div className="gr" />
      <div className="row">
        <div className="units">
          <div className="u C">
            Otopark · sığınak · teknik hacim{s.gereksinim.bodrumKat && s.gereksinim.bodrumKat > 1 ? ` (${s.gereksinim.bodrumKat} bodrum)` : ""}
          </div>
        </div>
        <span className="lab">Bodrum</span>
      </div>
    </div>
  );
}

export function Lejant() {
  return (
    <div className="leg">
      <span>
        <i className="M" />
        Kat malikleri
      </span>
      <span>
        <i className="T" />
        Müteahhit
      </span>
      <span>
        <i className="C" />
        Ortak alan
      </span>
    </div>
  );
}
