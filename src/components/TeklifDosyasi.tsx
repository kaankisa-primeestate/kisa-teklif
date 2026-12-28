import { fmt, tl } from "@/engine/hesap";
import type { TeklifGirdisi, TeklifSonucu, YeniBolum } from "@/engine/types";

const SAYFA = 8;
const cepheAd = (c: string) => (c === "on" ? "ön" : "arka");
const katAd = (k: number) => (k === 0 ? "Zemin" : `${k}. kat`);
const tarihTr = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return d && m && y ? `${d}.${m}.${y}` : iso;
};

function Sayfa({ no, baslik, g, children, className }: { no: number; baslik?: string; g: TeklifGirdisi; children: React.ReactNode; className?: string }) {
  return (
    <section className={`a4 ${className ?? ""}`}>
      {baslik && (
        <div className="hd">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt={g.firma.unvan} />
          <span>{baslik}</span>
        </div>
      )}
      {children}
      {baslik && (
        <div className="ft">
          <span>
            {g.parsel.mahalle} {g.parsel.ada}/{g.parsel.parsel}
          </span>
          <span>
            {no} / {SAYFA}
          </span>
        </div>
      )}
    </section>
  );
}

export default function TeklifDosyasi({ g, s }: { g: TeklifGirdisi; s: TeklifSonucu }) {
  const p = g.parsel;
  const yuzde = (x: number) => `%${fmt(x * 100, Number.isInteger(Math.round(x * 1e4) / 100) ? 0 : 2)}`;
  const satisVar = s.toplamBedel > 0;
  const ser = g.paylasim.serefiye?.acik ? g.paylasim.serefiye : undefined;
  const dagitimAd = { esit: "eşit olarak", eskiM2: "eski brüt alanları oranında", arsaPayi: "arsa payları oranında" }[g.paylasim.dagitim ?? "esit"];
  const malikDukkan = s.yeniBolumler.filter((b) => b.sahip === "malik" && b.tip === "dukkan");
  const ozet = [
    ["Malik", "Daire", s.yeniBolumler.filter((b) => b.sahip === "malik" && b.tip === "daire")],
    ["Malik", "Dükkân", malikDukkan],
    ["Müteahhit", "Daire", s.yeniBolumler.filter((b) => b.sahip === "muteahhit" && b.tip === "daire")],
    ["Müteahhit", "Dubleks", s.yeniBolumler.filter((b) => b.tip === "dubleks")],
    ["Müteahhit", "Dükkân", s.yeniBolumler.filter((b) => b.sahip === "muteahhit" && b.tip === "dukkan")],
  ] as const;
  const enUst = s.malikKatSayisi + s.muteahhitKatSayisi;
  const sart: [string, string][] = [
    ["İnşaat süresi", `Ruhsat tarihinden itibaren ${g.ticari.sureAy} ay`],
    ["Kira yardımı", g.ticari.kiraAylik > 0 ? `Bölüm başına aylık ${tl(g.ticari.kiraAylik)}, teslime kadar` : "Ödenmez"],
    ["Taşınma yardımı", g.ticari.tasinma > 0 ? `Bölüm başına gidiş-dönüş ${tl(g.ticari.tasinma)}` : "Ödenmez"],
    ["Teminat mektubu", `Belediye teminatı hariç ${tl(g.ticari.teminatMektubu)}`],
    ...(g.ticari.ipotek > 0 ? [["İnşaat teminat ipoteği", `Müteahhit bölümleri üzerine ${tl(g.ticari.ipotek)}`] as [string, string]] : []),
    ...(g.ticari.gecikme?.trim() ? [["Gecikme cezası", g.ticari.gecikme] as [string, string]] : []),
  ];

  return (
    <div className="dosya">
      <Sayfa no={1} g={g} className="cover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt={g.firma.unvan} className="cover-logo" />
        <div>
          <div className="sub">Kentsel dönüşüm ön teklifi</div>
          <div className="big">
            {p.mahalle} {p.ada} Ada
            <br />
            {p.parsel} Parsel
          </div>
          <dl>
            <dt>İl / ilçe</dt>
            <dd>
              {p.il} / {p.ilce}
            </dd>
            <dt>Mahalle</dt>
            <dd>
              {p.mahalle}
              {p.sokak ? `, ${p.sokak}` : ""}
            </dd>
            {p.pafta && (
              <>
                <dt>Pafta</dt>
                <dd>{p.pafta}</dd>
              </>
            )}
            <dt>Teklif tarihi</dt>
            <dd>{tarihTr(g.tarih)}</dd>
          </dl>
        </div>
        <dl>
          <dt>Teklif veren</dt>
          <dd>{g.firma.unvan}</dd>
          {g.firma.yetkili && (
            <>
              <dt>Yetkili</dt>
              <dd>{g.firma.yetkili}</dd>
            </>
          )}
          {g.firma.telefon && (
            <>
              <dt>Telefon</dt>
              <dd>{g.firma.telefon}</dd>
            </>
          )}
        </dl>
      </Sayfa>

      <Sayfa no={2} baslik="Teklif mektubu" g={g}>
        <p>Sayın Kat Malikleri,</p>
        <p>
          {p.mahalle} Mahallesi {p.ada} ada {p.parsel} parseldeki {s.eslesmeler.filter((e) => e.eski.kullanim === "daire").length} daire
          {malikDukkan.length ? ` ve ${malikDukkan.length} dükkândan` : "den"} oluşan binanızın yıkılarak zemin + {enUst} kat
          {s.katlar.some((k) => k.ad === "Çatı") ? " ve çatı katından" : "tan"} oluşan, {s.yeniBolumler.length} bağımsız bölümlü yeni bir bina olarak
          yapılmasını teklif ederiz.
        </p>
        <h5>Paylaşım</h5>
        <p>
          {s.ortakEmsal > 0 ? `Giriş holü ve merdiven kulesi (${fmt(s.ortakEmsal)} m²) düşüldükten sonra emsal` : "Emsal"} alanının {yuzde(g.paylasim.malikOrani)}’ı ({fmt(s.malikHak)} m²) kat maliklerine, {yuzde(1 - g.paylasim.malikOrani)}’ı (
          {fmt(s.muteahhitHak)} m²) firmamıza aittir. Maliklerin daire payı daire malikleri arasında {dagitimAd} bölünür.
          {satisVar &&
            ` Dairesini ${fmt(g.paylasim.hedefNet ?? 0, 0)} m² nete büyütmek isteyen malikler eksik alanı net m² başına ${tl(g.paylasim.m2FiyatNet ?? 0)}’den satın alır; bu durumda malik payı ${yuzde(s.sonMalikOrani)}’a çıkar.`}
        </p>
        <h5>Şartlar</h5>
        <table>
          <tbody>
            {sart.map(([a, b]) => (
              <tr key={a}>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {g.ticari.yarisiBizden && (
          <>
            <h5>Yarısı Bizden</h5>
            <p>Kampanyaya başvurulacaktır. Onaylanması halinde hibe ve kredi tutarları maliklere yansıtılmaz.</p>
          </>
        )}
        <div className="sign">
          <div>
            {g.firma.unvan}
            <br />
            Yetkili imza
          </div>
          <div>Tarih</div>
        </div>
      </Sayfa>

      <Sayfa no={3} baslik="İmar ve alan hesabı" g={g}>
        <h4>İmar durumu</h4>
        <table>
          <tbody>
            <tr>
              <td>Parsel alanı (tapu){p.hisse < 1 ? ` × hisse ${fmt(p.hisse, 4)}` : ""}{p.terk ? ` − terk ${fmt(p.terk)}` : ""}</td>
              <td className="r">{fmt(s.arsaEsas)} m²</td>
            </tr>
            <tr>
              <td>TAKS {fmt(p.taks)} · taban alanı</td>
              <td className="r">{fmt(s.tabanAlani)} m²</td>
            </tr>
            <tr>
              <td>{p.kaks > 0 ? `KAKS ${fmt(p.kaks)}` : `Taban alanı × ${p.yencok} kat`} · emsal hakkı</td>
              <td className="r">{fmt(s.emsalHakki)} m²</td>
            </tr>
            {s.ortakEmsal > 0 && (
              <tr>
                <td>Giriş holü ve merdiven kulesi (paylaşım dışı)</td>
                <td className="r">{fmt(s.ortakEmsal)} m²</td>
              </tr>
            )}
            <tr>
              <td>Toplam brüt (× {fmt(g.katsayilar.brutEmsal)})</td>
              <td className="r">{fmt(s.toplamBrut)} m²</td>
            </tr>
            {(p.cekmeOn || p.cekmeYan || p.cekmeArka) && (
              <tr>
                <td>Bahçe mesafeleri (ön / yan / arka)</td>
                <td className="r">
                  {[p.cekmeOn, p.cekmeYan, p.cekmeArka].map((x) => (x ? fmt(x, 1) : "—")).join(" / ")} m
                </td>
              </tr>
            )}
            <tr>
              <td>Yençok · nizam</td>
              <td className="r">
                {p.yencok} kat{p.nizam ? ` · ${p.nizam.toLocaleLowerCase("tr")}` : ""}
              </td>
            </tr>
          </tbody>
        </table>
        <h5>Kat tablosu</h5>
        <table className="tiny">
          <thead>
            <tr>
              <th>Kat</th>
              <th className="r">Emsal m²</th>
              <th className="r">Brüt m²</th>
              <th>Bölümler</th>
            </tr>
          </thead>
          <tbody>
            {s.katlar.map((k) => (
              <tr key={k.ad}>
                <td>{k.ad}</td>
                <td className="r">{fmt(k.emsal)}</td>
                <td className="r">{fmt(k.brut)}</td>
                <td>{k.bolumler}</td>
              </tr>
            ))}
            <tr className="t">
              <td>Toplam</td>
              <td className="r">{fmt(s.kullanilanEmsal)}</td>
              <td className="r">{fmt(s.kullanilanEmsal * g.katsayilar.brutEmsal)}</td>
              <td>{s.yeniBolumler.length} bölüm</td>
            </tr>
          </tbody>
        </table>
      </Sayfa>

      <Sayfa no={4} baslik="Paylaşım" g={g}>
        <h4>Malikler emsal alanının {yuzde(g.paylasim.malikOrani)}’ı ile başlar</h4>
        <div className="fig">
          <div className="o">
            <small>Baz · kat malikleri</small>
            <b>
              {yuzde(g.paylasim.malikOrani)} · {fmt(s.malikHak)} m²
            </b>
          </div>
          <div className="c">
            <small>Baz · müteahhit</small>
            <b>
              {yuzde(1 - g.paylasim.malikOrani)} · {fmt(s.muteahhitHak)} m²
            </b>
          </div>
          {satisVar && (
            <>
              <div className="o">
                <small>m² satışı sonrası · kat malikleri</small>
                <b>
                  {yuzde(s.sonMalikOrani)} · {fmt(s.malikToplam)} m²
                </b>
              </div>
              <div className="c">
                <small>m² satışı sonrası · müteahhit</small>
                <b>
                  {yuzde(1 - s.sonMalikOrani)} · {fmt(s.muteahhitToplam)} m²
                </b>
              </div>
            </>
          )}
        </div>
        <h5>{s.esitDaireler ? "Bir malik dairesi" : "Malik daireleri (ortalama; daire bazında 6. sayfada)"}</h5>
        <table>
          <thead>
            <tr>
              <th></th>
              <th className="r">Emsal</th>
              <th className="r">Brüt</th>
              <th className="r">Net</th>
            </tr>
          </thead>
          <tbody>
            {[
              [`${yuzde(g.paylasim.malikOrani)} payla gelen`, s.hakDaire],
              ...(satisVar ? [[s.esitDaireler ? "Satın alınan" : "Satın alınan (ortalama)", s.alinanDaire] as const] : []),
            ].map(([ad, a]) => (
              <tr key={ad as string}>
                <td>{ad as string}</td>
                <td className="r">{fmt((a as typeof s.hakDaire).emsal)}</td>
                <td className="r">{fmt((a as typeof s.hakDaire).brut)}</td>
                <td className="r">{fmt((a as typeof s.hakDaire).net)}</td>
              </tr>
            ))}
            <tr className="t">
              <td>Yeni daire</td>
              <td className="r">{fmt(s.malikDaire.emsal)}</td>
              <td className="r">{fmt(s.malikDaire.brut)}</td>
              <td className="r">{fmt(s.malikDaire.net)}</td>
            </tr>
          </tbody>
        </table>
        <h5>Bağımsız bölümler</h5>
        <table>
          <thead>
            <tr>
              <th>Sahip</th>
              <th>Bölüm</th>
              <th className="r">Adet</th>
              <th className="r">Net m²</th>
            </tr>
          </thead>
          <tbody>
            {ozet
              .filter(([, , l]) => l.length)
              .map(([sahip, tip, l]) => (
                <tr key={sahip + tip}>
                  <td>{sahip}</td>
                  <td>
                    {tip}, {katAraligi(l)}
                  </td>
                  <td className="r">{l.length}</td>
                  <td className="r">
                    {new Set(l.map((b) => b.alan.net.toFixed(2))).size > 1 ? "ort. " : ""}
                    {fmt(l.reduce((t, b) => t + b.alan.net, 0) / l.length)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Sayfa>

      <Sayfa no={5} baslik="Paylaşım krokisi" g={g}>
        <h4>
          Zemin ve 1.–{s.malikKatSayisi}. katlar maliklerin{s.karmaKat ? `; ${s.karmaKat}. katı müteahhitle paylaşırlar` : ""}
        </h4>
        <Kesit g={g} s={s} />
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
      </Sayfa>

      <Sayfa no={6} baslik="Eski ve yeni bağımsız bölümler" g={g}>
        <h4>Her malik eski katı ve cephesine en yakın daireyi alır</h4>
        <table className="tiny">
          <thead>
            <tr>
              <th>Eski BB</th>
              <th>Eski konum</th>
              <th className="r">Eski brüt</th>
              <th>Yeni BB</th>
              <th>Yeni konum</th>
              <th className="r">Yeni net</th>
              {satisVar && <th className="r">Alınan net</th>}
              {satisVar && <th className="r">Bedel TL</th>}
              {ser && <th className="r">Şerefiye TL</th>}
            </tr>
          </thead>
          <tbody>
            {s.eslesmeler.map((e) => (
              <tr key={e.eski.no} className={e.cepheDegisti ? "flag" : ""}>
                <td>{e.eski.no}</td>
                <td>
                  {katAd(e.eski.kat)} · {e.eski.kullanim === "dukkan" ? "dükkân" : cepheAd(e.eski.cephe)}
                </td>
                <td className="r">{fmt(e.eski.brut)}</td>
                <td>{e.yeni.no}</td>
                <td>
                  {katAd(e.yeni.kat)} · {e.yeni.tip === "dukkan" ? "dükkân" : cepheAd(e.yeni.cephe)}
                </td>
                <td className="r">{fmt(e.yeni.alan.net)}</td>
                {satisVar && <td className="r">{e.alinan.net ? fmt(e.alinan.net) : "—"}</td>}
                {satisVar && <td className="r">{e.bedel ? Math.round(e.bedel).toLocaleString("tr-TR") : "—"}</td>}
                {ser && (
                  <td className="r">
                    {e.serefiyeFarki === undefined ? "—" : `${e.serefiyeFarki > 0 ? "+" : ""}${Math.round(e.serefiyeFarki).toLocaleString("tr-TR")}`}
                  </td>
                )}
              </tr>
            ))}
            {satisVar && (
              <tr className="t">
                <td colSpan={6}>Toplam satın alınan</td>
                <td className="r">{fmt(s.toplamAlinan.net)}</td>
                <td className="r">{Math.round(s.toplamBedel).toLocaleString("tr-TR")}</td>
                {ser && <td></td>}
              </tr>
            )}
          </tbody>
        </table>
        {ser && (
          <p className="soluk">
            Şerefiye: + işaretli malik farkı öder, − işaretli malik alır; toplamı sıfırdır. Konum katsayısı = kat × cephe; zemin daire {fmt(ser.zemin)}, 1. kattan
            sonra kat başına %{fmt(ser.katArtisi * 100, 1)} artış, ön cephe {fmt(ser.on)}, arka cephe {fmt(ser.arka)}.
          </p>
        )}
      </Sayfa>

      <Sayfa no={7} baslik="Kaba kat şemaları" g={g}>
        <h5 style={{ marginTop: 0 }}>Zemin kat</h5>
        <ZeminSema s={s} />
        <h5>Normal kat</h5>
        <NormalSema g={g} s={s} />
        <p className="soluk">Ölçeksiz yerleşim şemasıdır. Kesin plan aplikasyon krokisi ve çekme mesafeleriyle mimari projede belirlenir.</p>
      </Sayfa>

      <Sayfa no={8} baslik="Ekler" g={g}>
        <h4>Teknik şartname özeti</h4>
        <table>
          <tbody>
            {[
              ["Taşıyıcı sistem", "Betonarme karkas, radye temel, C35 beton"],
              ["Duvarlar", "Dış 15 cm, iç 10 cm gazbeton"],
              ["Cephe", "Taşyünü mantolama, seramik ve boya"],
              ["Doğrama", "PVC, ısıcam, ses yalıtımlı"],
              ["Zeminler", "Salon ve odalar laminat parke, ıslak hacimler seramik"],
              ["Mutfak", "Hazır mutfak, ankastre set"],
              ["Isıtma", "Kombi, yerden ısıtma"],
              ["Asansör", "İki adet, biri sedye ölçüsünde"],
            ].map(([a, b]) => (
              <tr key={a}>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h5>Varsayımlar</h5>
        <p>
          Brüt alan emsal × {fmt(g.katsayilar.brutEmsal)}, net alan brüt × {fmt(g.katsayilar.netBrut)} olarak hesaplanmıştır. Parsel alanı tapu
          alanıdır; yola terk sonrası değişirse alanlar aynı oranla güncellenir. Kesin alanlar onaylı mimari projeyle belirlenir.
        </p>
        <div className="sign">
          <div>{g.firma.unvan}</div>
          <div>Kat malikleri temsilcisi</div>
        </div>
      </Sayfa>
    </div>
  );
}

function katAraligi(l: readonly YeniBolum[]): string {
  const katlar = [...new Set(l.map((b) => b.kat))].sort((a, b) => a - b);
  const ad = (k: number) => (k === 0 ? "zemin" : `${k}.`);
  if (katlar.length === 1) return katlar[0] === 0 ? "zemin" : `${katlar[0]}. kat`;
  if (katlar[0] === 0) return `zemin ve ${ad(katlar[1])}–${ad(katlar.at(-1)!)} kat`;
  return `${ad(katlar[0])}–${ad(katlar.at(-1)!)} kat`;
}

function Kesit({ g, s }: { g: TeklifGirdisi; s: TeklifSonucu }) {
  const enUst = s.malikKatSayisi + s.muteahhitKatSayisi;
  const u = (b: YeniBolum) => (
    <div key={b.no} className={`u ${b.sahip === "malik" ? "M" : "T"}`}>
      <b>
        BB {b.no}
        {b.tip === "dukkan" ? " · dükkân" : b.tip === "dubleks" ? " · dubleks" : ` · ${cepheAd(b.cephe)}`}
      </b>
      {fmt(b.alan.net)} N
    </div>
  );
  const rows: React.ReactNode[] = [];
  const cati = s.katlar.find((k) => k.ad === "Çatı");
  if (cati) {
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
        <div className="u C">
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
          <div className="u C">Otopark · sığınak · teknik hacim</div>
        </div>
        <span className="lab">Bodrum</span>
      </div>
    </div>
  );
}

const OWN = ["#e3efe2", "#5d9a63"];
const CON = ["#f6e1da", "#b9533f"];
const COM = ["#ece8e1", "#a39a8b"];

function Kutu({ x, y, w, h, c, t, t2 }: { x: number; y: number; w: number; h: number; c: string[]; t: string; t2?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={c[0]} stroke={c[1]} strokeWidth="1.2" />
      <text x={x + w / 2} y={y + h / 2 - (t2 ? 2 : -3)} fontSize="10" fontWeight="700" textAnchor="middle" fill="#1f1c19">
        {t}
      </text>
      {t2 && (
        <text x={x + w / 2} y={y + h / 2 + 11} fontSize="9" textAnchor="middle" fill="#6b6359">
          {t2}
        </text>
      )}
    </g>
  );
}

function ZeminSema({ s }: { s: TeklifSonucu }) {
  const zemin = s.yeniBolumler.filter((b) => b.kat === 0);
  const on = zemin.filter((b) => b.tip === "dukkan");
  const arka = zemin.filter((b) => b.tip !== "dukkan");
  const w = 380 / Math.max(on.length, 1);
  const aw = arka.length ? 245 / arka.length : 0;
  return (
    <svg viewBox="0 0 420 220">
      <rect x="20" y="20" width="380" height="180" fill="none" stroke="#1f1c19" strokeWidth="2" />
      <text x="210" y="13" fontSize="9" textAnchor="middle" fill="#6b6359">
        yol cephesi
      </text>
      {on.map((b, i) => (
        <Kutu key={b.no} x={20 + i * w} y={20} w={w} h={80} c={b.sahip === "malik" ? OWN : CON} t={b.sahip === "malik" ? "Dükkân" : "Müt. dükkânı"} t2={`${fmt(b.alan.net)} m² net`} />
      ))}
      {arka.map((b, i) => (
        <Kutu key={b.no} x={20 + i * aw} y={100} w={aw} h={100} c={b.sahip === "malik" ? OWN : CON} t="Daire" t2={`${fmt(b.alan.net)} m² net`} />
      ))}
      <Kutu x={20 + 245} y={100} w={135} h={100} c={COM} t="Giriş ve çekirdek" t2="asansör, merdiven" />
    </svg>
  );
}

function NormalSema({ g, s }: { g: TeklifGirdisi; s: TeklifSonucu }) {
  const n = g.kurgu.kattaDaire;
  const sol = Math.ceil(n / 2);
  const sag = n - sol;
  const cw = 80;
  const side = (380 - cw) / 2;
  const net = `${fmt(s.malikDaire.net)} m² net`;
  const kolon = (count: number, x: number, ad: string) =>
    Array.from({ length: count }, (_, i) => {
      const h = 180 / count;
      return <Kutu key={ad + i} x={x} y={20 + i * h} w={side} h={h} c={OWN} t={`${ad} daire`} t2={net} />;
    });
  return (
    <svg viewBox="0 0 420 220">
      <rect x="20" y="20" width="380" height="180" fill="none" stroke="#1f1c19" strokeWidth="2" />
      {kolon(sol, 20, "Ön")}
      {kolon(sag, 20 + side + cw, "Arka")}
      <Kutu x={20 + side} y={20} w={cw} h={180} c={COM} t="Çekirdek" t2="asansör, merdiven" />
    </svg>
  );
}
