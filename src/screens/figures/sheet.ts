/**
 * A spreadsheet as a file (`.xlsx`): numbers are numbers and days are days in every language's Excel, LibreOffice or Numbers.
 * A list with commas or semicolons would be read by the reader's own country, where 12.50 may become the 12th of May.
 *
 * Whatever somebody typed is written as text and marked as text. It never runs as a formula, however it begins.
 */
export type Cell = string | number | { money: number } | { day: string } | null;
export interface SheetFile {
  /** On the tab at the bottom. */
  name: string;
  heads: readonly string[];
  rows: readonly (readonly Cell[])[];
  /** Decimals of the currency. */
  digits: number;
}

const xml = (text: string): string =>
  text
    // eslint-disable-next-line no-control-regex -- what XML has no way to write
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const columnName = (i: number): string => (i < 26 ? "" : columnName(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** Days since the last day of 1899, as a spreadsheet counts them. */
const serial = (day: string): number => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);
const [TEXT, HEAD, MONEY, DAY] = [1, 2, 3, 4];
function cellOf(cell: Cell, at: string): string {
  if (cell === null || cell === "") return "";
  if (typeof cell === "string") return `<c r="${at}" s="${String(TEXT)}" t="inlineStr"><is><t xml:space="preserve">${xml(cell)}</t></is></c>`;
  if (typeof cell === "number") return `<c r="${at}"><v>${String(cell)}</v></c>`;
  return "money" in cell ? `<c r="${at}" s="${String(MONEY)}"><v>${String(cell.money)}</v></c>` : `<c r="${at}" s="${String(DAY)}"><v>${String(serial(cell.day))}</v></c>`;
}
const shown = (cell: Cell): number => (cell === null ? 0 : typeof cell === "object" ? 11 : String(cell).length);

function sheetXml({ heads, rows }: SheetFile): string {
  const widths = heads.map((h, i) => Math.min(44, Math.max(h.length, ...rows.slice(0, 500).map((r) => shown(r[i] ?? null))) + 2));
  const lines = rows.map((r, y) => `<row r="${String(y + 2)}">${r.map((c, x) => cellOf(c, `${columnName(x)}${String(y + 2)}`)).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${String(i + 1)}" max="${String(i + 1)}" width="${String(w)}" customWidth="1"/>`).join("")}</cols><sheetData><row r="1">${heads.map((h, x) => `<c r="${columnName(x)}1" s="${String(HEAD)}" t="inlineStr"><is><t xml:space="preserve">${xml(h)}</t></is></c>`).join("")}</row>${lines}</sheetData></worksheet>`;
}
const stylesXml = (digits: number): string => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0${digits === 0 ? "" : `.${"0".repeat(digits)}`}"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf numFmtId="49" applyNumberFormat="1" quotePrefix="1"/><xf fontId="1" applyFont="1" quotePrefix="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/></cellXfs></styleSheet>`;

// ── the box they come in: a zip whose files are not squeezed ──
const TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let k = 0; k < 8; k += 1) c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function zip(files: readonly (readonly [string, string])[]): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  const list: Uint8Array[] = [];
  let at = 0;
  const numbers = (...fields: (readonly [number, 2 | 4])[]): Uint8Array => {
    const out = new DataView(new ArrayBuffer(fields.reduce((s, [, size]) => s + size, 0)));
    let i = 0;
    for (const [value, size] of fields) {
      if (size === 2) out.setUint16(i, value, true);
      else out.setUint32(i, value, true);
      i += size;
    }
    return new Uint8Array(out.buffer);
  };
  for (const [name, body] of files) {
    const [n, b] = [text.encode(name), text.encode(body)];
    // The first of January 1980, the oldest day a zip knows: the same figures give the same file.
    const same = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [33, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]] as const;
    parts.push(numbers([0x04034b50, 4], ...same), n, b);
    list.push(numbers([0x02014b50, 4], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n);
    at += 30 + n.length + b.length;
  }
  const size = list.reduce((s, x) => s + x.length, 0);
  const all = [...parts, ...list, numbers([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let i = 0;
  for (const x of all) {
    out.set(x, i);
    i += x.length;
  }
  return out;
}

export function sheetFile(file: SheetFile): Uint8Array<ArrayBuffer> {
  const tab = xml(file.name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31));
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const open = "http://schemas.openxmlformats.org";
  return zip([
    ["[Content_Types].xml", `${head}<Types xmlns="${open}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `${head}<Relationships xmlns="${open}/package/2006/relationships"><Relationship Id="rId1" Type="${open}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${head}<workbook xmlns="${open}/spreadsheetml/2006/main" xmlns:r="${open}/officeDocument/2006/relationships"><sheets><sheet name="${tab}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${head}<Relationships xmlns="${open}/package/2006/relationships"><Relationship Id="rId1" Type="${open}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${open}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", stylesXml(file.digits)],
    ["xl/worksheets/sheet1.xml", sheetXml(file)],
  ]);
}
/** Handed to whoever pressed, as any file from the net is. */
export function handOut(bytes: Uint8Array<ArrayBuffer>, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
