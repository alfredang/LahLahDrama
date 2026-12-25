// A small PDF writer: text in the built-in Helvetica, lines, boxes and pictures. Enough for the
// Pre-Production Pack, so nothing extra has to be installed. Chinese text uses the reader's own font.
import zlib from "node:zlib";

const widths = (s: string) => s.split(",").map(Number);
/** Character widths for codes 32 to 255 in WinAnsi, from Adobe's font metrics. */
const W = {
  R: widths("278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500"),
  B: widths("278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556"),
};
export type Face = keyof typeof W;
const HIGH = "€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ"; // WinAnsi 128 to 159
const SWAP: Record<string, string> = { "→": "->", "←": "<-", "−": "-", "‑": "-", "\u00a0": " ", "\u202f": " ", "\u2009": " ", "✓": "yes", "≤": "<=", "≥": ">=" };
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;

/** The WinAnsi code of a character, -1 for Chinese, -2 when it cannot be shown. */
function code(ch: string): number {
  const c = ch.codePointAt(0)!;
  if ((c >= 32 && c < 127) || (c >= 161 && c <= 255)) return c;
  const h = HIGH.indexOf(ch);
  if (h >= 0 && c > 0) return 128 + h;
  return CJK.test(ch) ? -1 : -2;
}

export interface Picture {
  width: number;
  height: number;
  dict: string;
  data: Buffer;
  extra?: Buffer; // a palette
}
/** Read a PNG or JPEG for the PDF. Null when it is a kind this small reader does not know. */
export function readPicture(b: Buffer): Picture | null {
  try {
    return b[0] === 0xff ? readJpeg(b) : b[0] === 0x89 ? readPng(b) : null;
  } catch {
    return null;
  }
}
function readJpeg(b: Buffer): Picture | null {
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
      const n = b[i + 9];
      const space = n === 1 ? "/DeviceGray" : n === 3 ? "/DeviceRGB" : "";
      return space && b[i + 4] === 8 ? { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5), dict: `/ColorSpace ${space} /BitsPerComponent 8 /Filter /DCTDecode`, data: b } : null;
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
function readPng(b: Buffer): Picture | null {
  const [width, height, depth, type, interlace] = [b.readUInt32BE(16), b.readUInt32BE(20), b[24], b[25], b[28]];
  const idat: Buffer[] = [];
  let palette: Buffer | undefined;
  let clear = false;
  for (let i = 8; i + 8 <= b.length; ) {
    const len = b.readUInt32BE(i);
    const kind = b.toString("latin1", i + 4, i + 8);
    const body = b.subarray(i + 8, i + 8 + len);
    if (kind === "IDAT") idat.push(body);
    else if (kind === "PLTE") palette = body;
    else if (kind === "tRNS") clear = true;
    i += 12 + len;
  }
  if (interlace || !idat.length || !width || !height) return null;
  const data = Buffer.concat(idat);
  if ([0, 2, 3].includes(type) && !clear) {
    if (type === 3 && !palette) return null;
    const colours = type === 2 ? 3 : 1;
    return { width, height, extra: type === 3 ? palette : undefined, dict: `/ColorSpace ${type === 2 ? "/DeviceRGB" : type === 0 ? "/DeviceGray" : `[/Indexed /DeviceRGB ${palette!.length / 3 - 1} PALETTE]`} /BitsPerComponent ${depth} /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${colours} /BitsPerComponent ${depth} /Columns ${width} >>`, data };
  }
  if (depth !== 8 || (type !== 4 && type !== 6)) return null;
  // See-through pixels go on white paper: undo the PNG row filters, blend, and pack again.
  const n = type === 6 ? 4 : 2;
  const row = width * n;
  const raw = zlib.inflateSync(data);
  const out = Buffer.alloc(width * height * 3);
  let prev = Buffer.alloc(row);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (row + 1)];
    const cur = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let x = 0; x < row; x++) {
      const a = x >= n ? cur[x - n] : 0;
      const up = prev[x];
      const c = x >= n ? prev[x - n] : 0;
      const p = a + up - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - up), Math.abs(p - c)];
      cur[x] += f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0;
    }
    for (let x = 0; x < width; x++) {
      const alpha = cur[x * n + n - 1] / 255;
      for (let k = 0; k < 3; k++) out[(y * width + x) * 3 + k] = Math.round(cur[x * n + (n === 4 ? k : 0)] * alpha + 255 * (1 - alpha));
    }
    prev = cur;
  }
  return { width, height, dict: "/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode", data: zlib.deflateSync(out) };
}

const f2 = (n: number) => String(Math.round(n * 100) / 100);
const rgb = (hex: string) => [0, 2, 4].map((i) => f2(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");

/** Measures from the top left of the page, in points. */
export class Pdf {
  static readonly width = 595.28; // A4
  static readonly height = 841.89;
  private pages: string[][] = [];
  private pictures: Picture[] = [];
  private at = -1;
  lost = false; // a character had to be shown as "?"

  addPage() {
    this.at = this.pages.push([]) - 1;
  }
  get count() {
    return this.pages.length;
  }
  goTo(page: number) {
    this.at = page;
  }
  private put(s: string) {
    this.pages[this.at].push(s);
  }
  private clean = (text: string) => [...text.normalize("NFC")].map((c) => SWAP[c] ?? c).join("");
  measure(text: string, size: number, face: Face = "R"): number {
    let w = 0;
    for (const ch of this.clean(text)) {
      const c = code(ch);
      w += c === -1 ? 1000 : W[face][(c < 0 ? 63 : c) - 32];
    }
    return (w * size) / 1000;
  }
  /** Break into lines that fit. Chinese may break anywhere, everything else at spaces. */
  wrap(text: string, width: number, size: number, face: Face = "R"): string[] {
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.match(/[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]|[^\s\u3000-\u303f\u3400-\u9fff\uff00-\uffef]+\s*|\s+/g) ?? []) {
        if (this.measure((line + word).trimEnd(), size, face) <= width) {
          line += word;
          continue;
        }
        if (line.trim()) out.push(line.trimEnd());
        line = word.trimStart();
        while (this.measure(line.trimEnd(), size, face) > width && line.length > 1) {
          let k = line.length - 1;
          while (k > 1 && this.measure(line.slice(0, k), size, face) > width) k--;
          out.push(line.slice(0, k));
          line = line.slice(k);
        }
      }
      out.push(line.trimEnd());
    }
    return out;
  }
  /** One line of text; y is its baseline. */
  text(x: number, y: number, text: string, size: number, face: Face = "R", colour = "1c1b19") {
    const runs: { cjk: boolean; hex: string }[] = [];
    for (const ch of this.clean(text)) {
      const c = code(ch);
      if (c === -2) this.lost = true;
      const cjk = c === -1;
      const hex = cjk ? Buffer.from(ch, "utf16le").swap16().toString("hex") : (c < 0 ? 63 : c).toString(16).padStart(2, "0");
      const last = runs[runs.length - 1];
      if (last?.cjk === cjk) last.hex += hex;
      else runs.push({ cjk, hex });
    }
    this.put(`BT ${rgb(colour)} rg ${f2(x)} ${f2(Pdf.height - y)} Td ${runs.map((r) => `/${r.cjk ? "C" : face} ${f2(size)} Tf <${r.hex}> Tj`).join(" ")} ET`);
  }
  box(x: number, y: number, w: number, h: number, fill: string) {
    this.put(`${rgb(fill)} rg ${f2(x)} ${f2(Pdf.height - y - h)} ${f2(w)} ${f2(h)} re f`);
  }
  line(x1: number, y1: number, x2: number, y2: number, colour = "d9d3c7", width = 0.7) {
    this.put(`${rgb(colour)} RG ${f2(width)} w ${f2(x1)} ${f2(Pdf.height - y1)} m ${f2(x2)} ${f2(Pdf.height - y2)} l S`);
  }
  addPicture(p: Picture): number {
    const i = this.pictures.indexOf(p);
    return i >= 0 ? i : this.pictures.push(p) - 1;
  }
  picture(p: Picture, x: number, y: number, w: number, h: number) {
    this.put(`q ${f2(w)} 0 0 ${f2(h)} ${f2(x)} ${f2(Pdf.height - y - h)} cm /P${this.addPicture(p)} Do Q`);
  }

  save(title: string): Buffer {
    const objects: Buffer[] = [];
    const add = (body: string | Buffer) => objects.push(typeof body === "string" ? Buffer.from(body, "latin1") : body);
    const stream = (dict: string, data: Buffer) => Buffer.concat([Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream", "latin1")]);
    const text16 = (s: string) => `<feff${Buffer.from(s, "utf16le").swap16().toString("hex")}>`;
    // 1 catalog, 2 pages, 3 info, 4 to 8 fonts, then two per picture, then two per page
    const firstPicture = 9;
    const firstPage = firstPicture + this.pictures.length * 2;
    const kids = this.pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(" ");
    add("<< /Type /Catalog /Pages 2 0 R /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> >>");
    add(`<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>`);
    add(`<< /Title ${text16(title)} /Producer (LahLah Drama) /Creator (LahLah Drama) >>`);
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UTF16-H /DescendantFonts [7 0 R] >>");
    add("<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /DW 1000 /FontDescriptor 8 0 R >>");
    add("<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >>");
    this.pictures.forEach((p, i) => {
      add(stream(`/Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} ${p.dict.replace("PALETTE", `${firstPicture + i * 2 + 1} 0 R`)}`, p.data));
      add(stream("", p.extra ?? Buffer.alloc(0)));
    });
    const xobjects = this.pictures.map((_, i) => `/P${i} ${firstPicture + i * 2} 0 R`).join(" ");
    this.pages.forEach((ops, i) => {
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${Pdf.width} ${Pdf.height}] /Resources << /Font << /R 4 0 R /B 5 0 R /C 6 0 R >> /XObject << ${xobjects} >> >> /Contents ${firstPage + i * 2 + 1} 0 R >>`);
      add(stream("/Filter /FlateDecode", zlib.deflateSync(Buffer.from(ops.join("\n"), "latin1"))));
    });
    const out: Buffer[] = [Buffer.from("%PDF-1.5\n%\xe2\xe3\xcf\xd3\n", "latin1")];
    let at = out[0].length;
    const offsets = objects.map((body, i) => {
      const o = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1")]);
      out.push(o);
      at += o.length;
      return at - o.length;
    });
    out.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${at}\n%%EOF\n`, "latin1"));
    return Buffer.concat(out);
  }
}
