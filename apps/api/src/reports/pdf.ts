import PDFDocument from 'pdfkit';

export interface PdfTable {
  title: string;
  columns: Array<{ header: string; width: number }>;
  rows: string[][];
}

export interface PdfReport {
  hospitalName: string;
  title: string;
  period: string;
  generatedAt: string;
  generatedBy: string;
  summary: Array<[label: string, value: string]>;
  tables: PdfTable[];
}

const BLUE = '#3f6ad8';
const MUTED = '#6c757d';
const LINE = '#dee2e6';

/** Renders a report in the MediCare-Hub style (A4, title band, summary, tables). */
export function renderReportPdf(r: PdfReport): Promise<Buffer> {
  // bufferPages: footers are written after the content, once the page count is known.
  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true, info: { Title: r.title, Author: r.hospitalName } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;

  // Title band
  doc.rect(0, 0, doc.page.width, 90).fill(BLUE);
  doc.fillColor('white').font('Helvetica-Bold').fontSize(20).text('MediCare-Hub', left, 24);
  doc.font('Helvetica').fontSize(10).text(r.hospitalName, left, 50);
  doc.font('Helvetica-Bold').fontSize(14).text(r.title, left, 28, { width, align: 'right' });
  doc.font('Helvetica').fontSize(9).text(r.period, left, 50, { width, align: 'right' });
  doc.y = 110;

  doc.fillColor(MUTED).fontSize(9).text(`Generated ${r.generatedAt} by ${r.generatedBy}`, left);
  doc.moveDown(1);

  // Summary tiles
  if (r.summary.length) {
    const cols = Math.min(4, r.summary.length);
    const tileW = (width - (cols - 1) * 10) / cols;
    let x = left;
    let y = doc.y;
    r.summary.forEach(([label, value], i) => {
      if (i > 0 && i % cols === 0) {
        x = left;
        y += 60;
      }
      doc.roundedRect(x, y, tileW, 50, 6).lineWidth(0.5).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(label, x + 10, y + 9, { width: tileW - 20 });
      doc.fillColor('#212529').font('Helvetica-Bold').fontSize(16).text(value, x + 10, y + 24, { width: tileW - 20 });
      x += tileW + 10;
    });
    doc.y = y + 70;
  }

  for (const table of r.tables) drawTable(doc, table, left, width);

  // Footer on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor(MUTED).font('Helvetica').fontSize(8)
      .text(`MediCare-Hub · ${r.title} · page ${i + 1} of ${range.count}`, left, doc.page.height - 30, { width, align: 'center', lineBreak: false });
  }
  doc.end();
  return done;
}

function drawTable(doc: PDFKit.PDFDocument, t: PdfTable, left: number, width: number) {
  const total = t.columns.reduce((s, c) => s + c.width, 0);
  const widths = t.columns.map((c) => (c.width / total) * width);
  const bottom = () => doc.page.height - doc.page.margins.bottom - 20;

  const header = () => {
    const y = doc.y;
    doc.rect(left, y, width, 20).fill('#f8f9fa');
    let x = left;
    doc.fillColor('#212529').font('Helvetica-Bold').fontSize(8.5);
    t.columns.forEach((c, i) => {
      doc.text(c.header, x + 5, y + 6, { width: widths[i]! - 10, lineBreak: false, ellipsis: true });
      x += widths[i]!;
    });
    doc.y = y + 22;
  };

  if (doc.y > bottom() - 60) doc.addPage();
  doc.fillColor('#212529').font('Helvetica-Bold').fontSize(12).text(t.title, left, doc.y);
  doc.moveDown(0.4);
  header();

  if (t.rows.length === 0) {
    doc.fillColor(MUTED).font('Helvetica-Oblique').fontSize(9).text('No records in this period.', left + 5, doc.y + 4);
    doc.moveDown(2);
    return;
  }

  doc.font('Helvetica').fontSize(8.5);
  for (const row of t.rows) {
    const h = Math.max(...row.map((cell, i) => doc.heightOfString(cell || '—', { width: widths[i]! - 10 }))) + 8;
    if (doc.y + h > bottom()) {
      doc.addPage();
      header();
      doc.font('Helvetica').fontSize(8.5);
    }
    const y = doc.y;
    let x = left;
    doc.fillColor('#212529');
    row.forEach((cell, i) => {
      doc.text(cell || '—', x + 5, y + 4, { width: widths[i]! - 10 });
      x += widths[i]!;
    });
    doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.y = y + h;
  }
  doc.moveDown(1.5);
}
