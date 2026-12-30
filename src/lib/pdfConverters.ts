import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import { destroyPdfDoc, extractTextByPage, loadPdfJsDoc } from './pdfEngine';
import { createPdfFromText } from './pdfTools';

export async function convertPdfToWord(bytes: Uint8Array, title: string): Promise<Blob> {
  const pages = await extractTextByPage(bytes);
  const children: Paragraph[] = [
    new Paragraph({
      text: title.replace(/\.pdf$/i, ''),
      heading: HeadingLevel.TITLE,
    }),
  ];

  for (const page of pages) {
    children.push(
      new Paragraph({
        text: `Page ${page.page}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 280, after: 120 },
      })
    );
    if (!page.lines.length) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: '(No selectable text on this page)', italics: true })],
        })
      );
      continue;
    }
    for (const line of page.lines) {
      children.push(new Paragraph({ text: line, spacing: { after: 80 } }));
    }
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBlob(doc);
}

export async function convertPdfToExcel(bytes: Uint8Array): Promise<Blob> {
  const pages = await extractTextByPage(bytes);
  const wb = XLSX.utils.book_new();

  pages.forEach((p) => {
    const rows: string[][] = p.lines.map((line) =>
      line.split(/\s{2,}|\t|\s*\|\s*/).map((cell) => cell.trim())
    );
    const data = rows.length ? rows : [['(No selectable text detected)']];
    const ws = XLSX.utils.aoa_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, `Page_${p.page}`.slice(0, 31));
  });

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function convertPdfToPpt(bytes: Uint8Array, title: string): Promise<Blob> {
  const pdfJs = await loadPdfJsDoc(bytes);
  const pptx = new PptxGenJS();
  pptx.title = title;
  pptx.layout = 'LAYOUT_16x9';

  try {
    const maxSlides = Math.min(pdfJs.numPages, 40);
    for (let i = 1; i <= maxSlides; i++) {
      const page = await pdfJs.getPage(i);
      const vp = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const imgData = canvas.toDataURL('image/jpeg', 0.86);

      const slide = pptx.addSlide();
      slide.background = { color: 'FFFFFF' };
      const ratio = vp.width / Math.max(vp.height, 1);
      const maxW = 9.4;
      const maxH = 5.2;
      let w = maxW;
      let h = w / ratio;
      if (h > maxH) {
        h = maxH;
        w = h * ratio;
      }
      slide.addImage({
        data: imgData,
        x: (10 - w) / 2,
        y: (5.625 - h) / 2,
        w,
        h,
      });
    }
    const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
    return blob;
  } finally {
    await destroyPdfDoc(pdfJs);
  }
}

export async function convertPdfToImages(
  bytes: Uint8Array,
  format: 'jpeg' | 'png' = 'png',
  scale = 2
): Promise<Array<{ name: string; bytes: Uint8Array; mime: string }>> {
  const pdfJs = await loadPdfJsDoc(bytes);
  const outputs: Array<{ name: string; bytes: Uint8Array; mime: string }> = [];
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpeg' ? 'jpg' : 'png';

  try {
    for (let i = 1; i <= pdfJs.numPages; i++) {
      const page = await pdfJs.getPage(i);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Image export failed'))),
          mime,
          format === 'jpeg' ? 0.92 : undefined
        );
      });
      outputs.push({
        name: `page_${i}.${ext}`,
        bytes: new Uint8Array(await blob.arrayBuffer()),
        mime,
      });
    }
    return outputs;
  } finally {
    await destroyPdfDoc(pdfJs);
  }
}

export async function convertWordToPdf(file: File): Promise<Uint8Array> {
  const ab = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: ab });
  const title = file.name.replace(/\.(docx|doc)$/i, '');
  return createPdfFromText(title, result.value || '(Empty Word document)', 11);
}

export async function convertExcelToPdf(file: File): Promise<Uint8Array> {
  const ab = await file.arrayBuffer();
  const wb = XLSX.read(ab, { type: 'array' });
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false });
    const pageW = 792;
    const pageH = 612;
    const margin = 40;
    let page = doc.addPage([pageW, pageH]);
    let y = pageH - margin;

    page.drawText(`${file.name.replace(/\.(xlsx|xls|csv)$/i, '')} — ${sheetName}`, {
      x: margin,
      y,
      size: 14,
      font: bold,
      color: rgb(0.08, 0.1, 0.16),
    });
    y -= 28;

    const colCount = Math.max(1, Math.min(12, Math.max(...rows.map((r) => (Array.isArray(r) ? r.length : 1)), 1)));
    const colW = (pageW - margin * 2) / colCount;

    rows.slice(0, 500).forEach((row, rIdx) => {
      if (y < margin + 18) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - margin;
      }
      const isHeader = rIdx === 0;
      if (isHeader) {
        page.drawRectangle({ x: margin, y: y - 4, width: pageW - margin * 2, height: 18, color: rgb(0.94, 0.95, 0.98) });
      }
      const cells = Array.isArray(row) ? row : [String(row ?? '')];
      for (let c = 0; c < colCount; c++) {
        const val = String(cells[c] ?? '').replace(/[^\x20-\x7E]/g, ' ').slice(0, 26);
        page.drawText(val, {
          x: margin + c * colW + 4,
          y,
          size: 8.5,
          font: isHeader ? bold : font,
          color: rgb(0.12, 0.15, 0.22),
        });
      }
      page.drawLine({
        start: { x: margin, y: y - 5 },
        end: { x: pageW - margin, y: y - 5 },
        thickness: 0.4,
        color: rgb(0.86, 0.89, 0.92),
      });
      y -= 19;
    });
  }

  return doc.save();
}

export async function convertPptToPdf(file: File): Promise<Uint8Array> {
  const ab = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(ab);
  const slideNames = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  if (!slideNames.length) {
    return createPdfFromText(file.name, 'No slide XML content detected in this PowerPoint file.');
  }

  for (let i = 0; i < slideNames.length; i++) {
    const xml = await zip.files[slideNames[i]].async('string');
    const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
      m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
    );
    const lines = matches.filter(Boolean);
    const page = doc.addPage([792, 446]); // 16:9 slide proportion
    page.drawText(`Slide ${i + 1}`, { x: 42, y: 404, size: 10, font: bold, color: rgb(0.11, 0.31, 0.85) });
    if (lines[0]) {
      page.drawText(lines[0].replace(/[^\x20-\x7E]/g, ' ').slice(0, 72), {
        x: 42,
        y: 364,
        size: 22,
        font: bold,
        color: rgb(0.08, 0.1, 0.16),
      });
    }
    let y = 318;
    for (const line of lines.slice(1, 20)) {
      if (y < 36) break;
      const clean = line.replace(/[^\x20-\x7E]/g, ' ').slice(0, 96);
      page.drawText(clean, { x: 48, y, size: 12, font, color: rgb(0.2, 0.24, 0.32) });
      y -= 24;
    }
    page.drawText(file.name.slice(0, 60), { x: 42, y: 20, size: 8, font, color: rgb(0.45, 0.5, 0.58) });
  }

  return doc.save();
}

export async function createZipBlob(
  files: Array<{ name: string; bytes: Uint8Array }>
): Promise<Blob> {
  const zip = new JSZip();
  files.forEach((f) => zip.file(f.name, f.bytes));
  return zip.generateAsync({ type: 'blob' });
}
