import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type Hucre = string | number | undefined | { f: string; v: number };
export interface Sayfa {
  ad: string;
  genislik: number[];
  /** İlk satır başlıktır */
  satirlar: Hucre[][];
  /** Kalın yazılacak satırlar (0 tabanlı) */
  kalin?: number[];
}

const kacis = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const harf = (i: number): string => (i >= 26 ? harf(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** Tek dosyada biçimli .xlsx üretir. Metinler hücreye metin olarak yazılır, formül sayılmaz. */
export function xlsxYaz(sayfalar: Sayfa[]): Uint8Array {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const N = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const P = "http://schemas.openxmlformats.org/package/2006";
  const d: Record<string, Uint8Array> = {};
  const ekle = (yol: string, s: string) => (d[yol] = strToU8(X + s));
  ekle("[Content_Types].xml", `<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sayfalar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  ekle("_rels/.rels", `<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  ekle("xl/workbook.xml", `<workbook xmlns="${N}" xmlns:r="${R}"><sheets>${sayfalar.map((s, i) => `<sheet name="${kacis(s.ad)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  ekle("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${P}/relationships">${sayfalar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sayfalar.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`);
  // Stiller: 0 düz, 1 başlık, 2 sayı, 3 kalın, 4 kalın sayı
  ekle("xl/styles.xml", `<styleSheet xmlns="${N}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="2" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="4" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf fontId="1" applyFont="1"/><xf fontId="1" numFmtId="4" applyFont="1" applyNumberFormat="1"/></cellXfs></styleSheet>`);
  sayfalar.forEach((s, i) => {
    const satir = (r: Hucre[], y: number) =>
      `<row r="${y + 1}">${r
        .map((h, x) => {
          if (h === undefined || h === "") return "";
          const ad = `${harf(x)}${y + 1}`;
          const kalin = s.kalin?.includes(y);
          if (typeof h === "string") return `<c r="${ad}" t="inlineStr" s="${y === 0 ? 1 : kalin ? 3 : 0}"><is><t xml:space="preserve">${kacis(h)}</t></is></c>`;
          const st = kalin ? 4 : 2;
          return typeof h === "number" ? `<c r="${ad}" s="${st}"><v>${h}</v></c>` : `<c r="${ad}" s="${st}"><f>${kacis(h.f)}</f><v>${h.v}</v></c>`;
        })
        .join("")}</row>`;
    ekle(`xl/worksheets/sheet${i + 1}.xml`, `<worksheet xmlns="${N}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.genislik.map((g, x) => `<col min="${x + 1}" max="${x + 1}" width="${g}" customWidth="1"/>`).join("")}</cols><sheetData>${s.satirlar.map(satir).join("")}</sheetData></worksheet>`);
  });
  return zipSync(d);
}

const coz = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
const metinler = (x: string) => coz([...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

/** .xlsx içindeki bütün sayfaların hücreleri */
export function xlsxOku(b: Uint8Array): (string | number | undefined)[][][] {
  const d = unzipSync(b, { filter: (f) => /^xl\/(sharedStrings|worksheets\/[^/]+)\.xml$/.test(f.name) && f.originalSize < 20_000_000 });
  const ortak = d["xl/sharedStrings.xml"] ? [...strFromU8(d["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => metinler(m[1])) : [];
  return Object.keys(d)
    .filter((k) => k.includes("worksheets/"))
    .sort()
    .map((k) =>
      [...strFromU8(d[k]).matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((r) => {
        const satir: (string | number | undefined)[] = [];
        for (const [, oz, ic = ""] of (r[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const sut = oz.match(/\br="([A-Z]+)\d+"/)?.[1];
          const i = sut ? [...sut].reduce((t, c) => t * 26 + c.charCodeAt(0) - 64, 0) - 1 : satir.length;
          const tip = oz.match(/\bt="(\w+)"/)?.[1];
          const v = ic.match(/<v>([\s\S]*?)<\/v>/)?.[1];
          satir[i] = tip === "inlineStr" ? metinler(ic) : v === undefined ? undefined : tip === "s" ? ortak[Number(v)] : tip === "str" ? coz(v) : Number(v);
        }
        return satir;
      }),
    );
}
