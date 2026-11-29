// Branded A4 PDF documents (invoice / credit note / statement) with pdf-lib and the standard PDF fonts.
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1';
import { company } from './common.ts';

const INK = rgb(0.16, 0.13, 0.09), MUTED = rgb(0.45, 0.4, 0.32), GOLD = rgb(0.88, 0.66, 0.11), DARK = rgb(0.043, 0.035, 0.024), LINE = rgb(0.88, 0.83, 0.74), CREAM = rgb(0.95, 0.92, 0.85);
const W = 595.28, H = 841.89, M = 50;

/** The standard fonts only cover WinAnsi: swap common typographic characters and drop the rest. */
export const safe = (s: unknown) => String(s ?? '')
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/·/g, '-').replace(/…/g, '...').replace(/\u00A0/g, ' ')
  .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');

export interface Party { name: string; email?: string | null; company?: string | null; phone?: string | null }
export interface Row { cells: string[] }

export class Doc {
  pdf!: PDFDocument; page!: PDFPage; reg!: PDFFont; bold!: PDFFont; serif!: PDFFont; y = 0;
  static async create(title: string) {
    const d = new Doc();
    d.pdf = await PDFDocument.create();
    d.pdf.setTitle(safe(title)); d.pdf.setAuthor(company.name); d.pdf.setCreator(company.website);
    d.reg = await d.pdf.embedFont(StandardFonts.Helvetica);
    d.bold = await d.pdf.embedFont(StandardFonts.HelveticaBold);
    d.serif = await d.pdf.embedFont(StandardFonts.TimesRomanBoldItalic);
    return d;
  }

  text(s: string, x: number, y: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: 'left' | 'right' } = {}) {
    const size = o.size ?? 10, font = o.font ?? this.reg, t = safe(s);
    const dx = o.align === 'right' ? font.widthOfTextAtSize(t, size) : 0;
    this.page.drawText(t, { x: x - dx, y, size, font, color: o.color ?? INK });
  }

  /** New page with the dark brand band and the document title on the right. */
  newPage(title: string) {
    this.page = this.pdf.addPage([W, H]);
    this.page.drawRectangle({ x: 0, y: H - 86, width: W, height: 86, color: DARK });
    this.text('Zephyr', M, H - 52, { size: 30, font: this.serif, color: GOLD });
    this.text('CONSULTING', M + 2, H - 68, { size: 8, font: this.bold, color: CREAM });
    this.text(title.toUpperCase(), W - M, H - 52, { size: 18, font: this.bold, color: CREAM, align: 'right' });
    this.text('A gentle breeze of wealth', W - M, H - 68, { size: 8, color: GOLD, align: 'right' });
    this.y = H - 120;
  }

  /** Company details on the left, key/value pairs on the right. */
  header(pairs: [string, string][]) {
    const lines = [company.name, company.address, company.regNo && `Reg. no. ${company.regNo}`, company.vatNo && `VAT no. ${company.vatNo}`, company.email, company.website].filter(Boolean) as string[];
    let y = this.y;
    lines.forEach((l, i) => { this.text(l, M, y, { size: i ? 9 : 11, font: i ? this.reg : this.bold, color: i ? MUTED : INK }); y -= i ? 13 : 16; });
    let ry = this.y;
    for (const [k, v] of pairs) {
      this.text(k, Math.min(W - M - 150, W - M - this.bold.widthOfTextAtSize(safe(v), 9) - 14), ry, { size: 9, color: MUTED });
      this.text(v, W - M, ry, { size: 9, font: this.bold, align: 'right' });
      ry -= 15;
    }
    this.y = Math.min(y, ry) - 18;
  }

  party(label: string, p: Party) {
    this.text(label.toUpperCase(), M, this.y, { size: 8, font: this.bold, color: GOLD }); this.y -= 15;
    for (const [i, l] of [p.name, p.company, p.email, p.phone].filter(Boolean).entries()) {
      this.text(String(l), M, this.y, { size: i ? 9.5 : 11, font: i ? this.reg : this.bold }); this.y -= i ? 13 : 15;
    }
    this.y -= 14;
  }

  /** Table with column x positions; numeric columns (right: true) align right at their x. */
  table(cols: { label: string; x: number; right?: boolean; width?: number }[], rows: Row[], pageTitle: string) {
    const head = () => {
      this.page.drawRectangle({ x: M, y: this.y - 6, width: W - 2 * M, height: 20, color: CREAM });
      for (const c of cols) this.text(c.label, c.x, this.y, { size: 8.5, font: this.bold, color: MUTED, align: c.right ? 'right' : 'left' });
      this.y -= 22;
    };
    head();
    for (const r of rows) {
      if (this.y < 110) { this.footer(); this.newPage(pageTitle); head(); }
      r.cells.forEach((cell, i) => {
        const c = cols[i];
        let t = safe(cell);
        if (c.width && this.reg.widthOfTextAtSize(t, 9.5) > c.width) {
          while (t.length > 1 && this.reg.widthOfTextAtSize(t + '...', 9.5) > c.width) t = t.slice(0, -1);
          t += '...';
        }
        this.text(t, c.x, this.y, { size: 9.5, align: c.right ? 'right' : 'left' });
      });
      this.y -= 8;
      this.page.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness: 0.5, color: LINE });
      this.y -= 14;
    }
  }

  totals(lines: [string, string, boolean?][]) {
    this.y -= 4;
    for (const [k, v, strong] of lines) {
      this.text(k, W - M - 170, this.y, { size: strong ? 11 : 9.5, font: strong ? this.bold : this.reg, color: strong ? INK : MUTED });
      this.text(v, W - M, this.y, { size: strong ? 11 : 9.5, font: strong ? this.bold : this.reg, align: 'right' });
      this.y -= strong ? 18 : 15;
    }
  }

  note(s: string, o: { color?: ReturnType<typeof rgb>; bold?: boolean } = {}) {
    // Simple word wrap.
    const words = safe(s).split(' '); let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (this.reg.widthOfTextAtSize(next, 9.5) > W - 2 * M) { this.text(line, M, this.y, { size: 9.5, color: o.color ?? MUTED, font: o.bold ? this.bold : this.reg }); this.y -= 13; line = w; }
      else line = next;
    }
    if (line) { this.text(line, M, this.y, { size: 9.5, color: o.color ?? MUTED, font: o.bold ? this.bold : this.reg }); this.y -= 13; }
  }

  stamp(label: string) {
    this.page.drawRectangle({ x: W - M - 70, y: this.y - 4, width: 70, height: 20, borderColor: rgb(0.2, 0.55, 0.3), borderWidth: 1.2 });
    this.text(label, W - M - 35 + this.bold.widthOfTextAtSize(label, 10) / 2, this.y + 2, { size: 10, font: this.bold, color: rgb(0.2, 0.55, 0.3), align: 'right' });
    this.y -= 30;
  }

  footer() {
    this.page.drawLine({ start: { x: M, y: 60 }, end: { x: W - M, y: 60 }, thickness: 0.5, color: LINE });
    this.text(`${company.name} - ${company.website} - ${company.email}`, M, 46, { size: 8, color: MUTED });
    this.text(`Page ${this.pdf.getPageCount()}`, W - M, 46, { size: 8, color: MUTED, align: 'right' });
  }

  async bytes() { this.footer(); return await this.pdf.save(); }
}

export const VAT_RATE = 0.15;
/** Split a VAT-inclusive amount. */
export const vatSplit = (gross: number) => { const vat = Math.round((gross * VAT_RATE / (1 + VAT_RATE)) * 100) / 100; return { net: Math.round((gross - vat) * 100) / 100, vat }; };
