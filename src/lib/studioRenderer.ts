import { PDFDocument } from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import {
  makeId,
  STUDIO_DEFAULT_FILTERS,
  type StudioLayer,
  type StudioPage,
  type StudioProject,
  type StudioShapeKind,
} from '../types/studio';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function buildMaskPath(
  ctx: CanvasRenderingContext2D,
  mask: StudioLayer['mask'],
  w: number,
  h: number,
  radius: number
) {
  const hw = w / 2;
  const hh = h / 2;
  if (mask === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }
  if (mask === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(0, hh);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    return;
  }
  if (mask === 'hexagon') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = Math.cos(a) * hw;
      const py = Math.sin(a) * hh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    return;
  }
  if (mask === 'arch') {
    ctx.beginPath();
    ctx.moveTo(-hw, hh);
    ctx.lineTo(-hw, -hh + hw);
    ctx.arc(0, -hh + hw, hw, Math.PI, 0, false);
    ctx.lineTo(hw, hh);
    ctx.closePath();
    return;
  }
  const r = mask === 'rounded' ? Math.max(radius, Math.min(w, h) * 0.14) : radius;
  safeRoundRect(ctx, -hw, -hh, w, h, r);
}

function traceShape(
  ctx: CanvasRenderingContext2D,
  shape: StudioShapeKind,
  w: number,
  h: number,
  cornerRadius = 0
) {
  const hw = w / 2;
  const hh = h / 2;
  ctx.beginPath();
  switch (shape) {
    case 'circle':
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      break;
    case 'rounded-rect':
      safeRoundRect(ctx, -hw, -hh, w, h, cornerRadius || 24);
      break;
    case 'triangle':
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      break;
    case 'pentagon':
    case 'hexagon': {
      const sides = shape === 'pentagon' ? 5 : 6;
      for (let i = 0; i < sides; i++) {
        const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
        const px = Math.cos(a) * hw;
        const py = Math.sin(a) * hh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'star': {
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const radX = i % 2 === 0 ? hw : hw * 0.44;
        const radY = i % 2 === 0 ? hh : hh * 0.44;
        const a = (Math.PI * i) / spikes - Math.PI / 2;
        const px = Math.cos(a) * radX;
        const py = Math.sin(a) * radY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      ctx.moveTo(0, hh * 0.78);
      ctx.bezierCurveTo(-hw * 1.1, hh * 0.1, -hw * 1.05, -hh * 0.9, 0, -hh * 0.3);
      ctx.bezierCurveTo(hw * 1.05, -hh * 0.9, hw * 1.1, hh * 0.1, 0, hh * 0.78);
      ctx.closePath();
      break;
    }
    case 'arrow-right': {
      const shaft = hh * 0.45;
      ctx.moveTo(-hw, -shaft);
      ctx.lineTo(hw * 0.25, -shaft);
      ctx.lineTo(hw * 0.25, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(hw * 0.25, hh);
      ctx.lineTo(hw * 0.25, shaft);
      ctx.lineTo(-hw, shaft);
      ctx.closePath();
      break;
    }
    case 'badge': {
      const notches = 12;
      for (let i = 0; i < notches * 2; i++) {
        const r = i % 2 === 0 ? 1 : 0.86;
        const a = (Math.PI * i) / notches;
        const px = Math.cos(a) * hw * r;
        const py = Math.sin(a) * hh * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'line':
    case 'frame':
    case 'rect':
    default:
      safeRoundRect(ctx, -hw, -hh, w, h, cornerRadius || 0);
      break;
  }
}

function makeLinearGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  angleDeg: number,
  start: string,
  end: string
) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const len = Math.max(w, h) * 0.65;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len
  );
  grad.addColorStop(0, start);
  grad.addColorStop(1, end);
  return grad;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timeout = window.setTimeout(() => reject(new Error('Image loading timed out. The image format may not be supported on this device.')), 15_000);
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error('Could not load image layer. Try JPG or PNG instead.'));
    };
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export async function renderPageToCanvas(
  page: StudioPage,
  width: number,
  height: number,
  scale = 1,
  options?: { transparentBg?: boolean }
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Background
  if (!options?.transparentBg && page.background.type !== 'transparent') {
    const bg = page.background;
    if (bg.type === 'gradient' && bg.gradient) {
      ctx.fillStyle = makeLinearGradient(ctx, width, height, bg.gradient.angle, bg.gradient.start, bg.gradient.end);
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = bg.color || '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    if (bg.type === 'image' && bg.imageUrl) {
      try {
        const bgImg = await loadImage(bg.imageUrl);
        ctx.save();
        ctx.globalAlpha = bg.imageOpacity ?? 1;
        if (bg.imageBlur && bg.imageBlur > 0) {
          ctx.filter = `blur(${bg.imageBlur}px)`;
        }
        // cover
        const imgRatio = bgImg.width / bgImg.height;
        const canRatio = width / height;
        let dw = width;
        let dh = height;
        let dx = 0;
        let dy = 0;
        if (imgRatio > canRatio) {
          dw = height * imgRatio;
          dx = (width - dw) / 2;
        } else {
          dh = width / imgRatio;
          dy = (height - dh) / 2;
        }
        ctx.drawImage(bgImg, dx, dy, dw, dh);
        ctx.restore();
      } catch {
        // ignore missing bg image
      }
    }
  }

  // Layers
  for (const layer of page.layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    ctx.translate(cx, cy);
    if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);

    if (layer.shadow?.enabled) {
      ctx.shadowColor = layer.shadow.color;
      ctx.shadowBlur = layer.shadow.blur;
      ctx.shadowOffsetX = layer.shadow.offsetX;
      ctx.shadowOffsetY = layer.shadow.offsetY;
    }

    if (layer.type === 'shape' && layer.shape) {
      traceShape(ctx, layer.shape, layer.width, layer.height, layer.cornerRadius);
      if (layer.fillGradient) {
        ctx.fillStyle = makeLinearGradient(
          ctx,
          layer.width,
          layer.height,
          layer.fillGradient.angle,
          layer.fillGradient.start,
          layer.fillGradient.end
        );
        ctx.translate(-layer.width / 2, -layer.height / 2);
        ctx.fill();
        ctx.translate(layer.width / 2, layer.height / 2);
      } else if (layer.fill && layer.fill !== 'transparent') {
        ctx.fillStyle = layer.fill;
        ctx.fill();
      }
      if (layer.strokeWidth && layer.strokeWidth > 0 && layer.strokeColor && layer.strokeColor !== 'transparent') {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = layer.strokeColor;
        ctx.lineWidth = layer.strokeWidth;
        ctx.stroke();
      }
    } else if (layer.type === 'image' && layer.src) {
      try {
        const img = await loadImage(layer.src);
        // Draw drop shadow behind mask before clipping so shadows are never clipped off
        if (layer.shadow?.enabled) {
          ctx.save();
          ctx.shadowColor = layer.shadow.color;
          ctx.shadowBlur = layer.shadow.blur;
          ctx.shadowOffsetX = layer.shadow.offsetX;
          ctx.shadowOffsetY = layer.shadow.offsetY;
          ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
          buildMaskPath(ctx, layer.mask || 'none', layer.width, layer.height, layer.borderRadius || 0);
          ctx.fillStyle = 'rgba(0,0,0,1)';
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        buildMaskPath(ctx, layer.mask || 'none', layer.width, layer.height, layer.borderRadius || 0);
        ctx.clip();

        // Apply crop pan, zoom, and flip inside the clipped frame (matching live CSS preview)
        const cropZoom = Math.max(1, Math.min(3, layer.cropZoom ?? 1));
        const cropShiftX = ((layer.cropX ?? 0) / 100) * layer.width;
        const cropShiftY = ((layer.cropY ?? 0) / 100) * layer.height;
        ctx.translate(cropShiftX, cropShiftY);
        ctx.scale(cropZoom * (layer.flipX ? -1 : 1), cropZoom * (layer.flipY ? -1 : 1));

        const f = layer.filters || STUDIO_DEFAULT_FILTERS;
        ctx.filter = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%) blur(${f.blur}px) grayscale(${f.grayscale}%) sepia(${f.sepia}%)`;
        const fitMode = layer.fit || 'cover';
        const ir = img.width / Math.max(1, img.height);
        const br = layer.width / Math.max(1, layer.height);
        let dw = layer.width;
        let dh = layer.height;
        if (fitMode === 'contain') {
          if (ir > br) {
            dw = layer.width;
            dh = layer.width / ir;
          } else {
            dh = layer.height;
            dw = layer.height * ir;
          }
        } else if (fitMode === 'cover') {
          if (ir > br) {
            dw = layer.height * ir;
            dh = layer.height;
          } else {
            dw = layer.width;
            dh = layer.width / ir;
          }
        }
        // 'fill' stretches to fill layer.width x layer.height
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();

        if (layer.borderWidth && layer.borderWidth > 0 && layer.borderColor) {
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'transparent';
          buildMaskPath(ctx, layer.mask || 'none', layer.width, layer.height, layer.borderRadius || 0);
          ctx.strokeStyle = layer.borderColor;
          ctx.lineWidth = layer.borderWidth;
          ctx.stroke();
        }
      } catch {
        // skip broken image
      }
    } else if (layer.type === 'text' && layer.textStyle) {
      const ts = layer.textStyle;
      const content = ts.uppercase ? (layer.text || '').toUpperCase() : layer.text || '';
      if (ts.bgColor && ts.bgColor !== 'transparent') {
        safeRoundRect(
          ctx,
          -layer.width / 2,
          -layer.height / 2,
          layer.width,
          layer.height,
          ts.bgRadius ?? 12
        );
        ctx.fillStyle = ts.bgColor;
        ctx.fill();
      }
      ctx.font = `${ts.italic ? 'italic ' : ''}${ts.fontWeight || 600} ${ts.fontSize}px ${ts.fontFamily}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = ts.color || '#111827';
      if ('letterSpacing' in ctx && ts.letterSpacing) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${ts.letterSpacing}px`;
      }
      const pad = ts.bgPadding ?? 4;
      const availW = Math.max(20, layer.width - pad * 2);

      if (ts.curve && Math.abs(ts.curve) > 4) {
        const text = content.replace(/\n/g, ' ');
        const totalW = ctx.measureText(text).width;
        const radius = Math.max(120, (availW * 2.2) / (Math.abs(ts.curve) / 45));
        const sign = ts.curve > 0 ? 1 : -1;
        const arcLen = totalW / radius;
        let angle = -arcLen / 2;
        for (const ch of text) {
          const cw = ctx.measureText(ch).width;
          const step = cw / radius;
          ctx.save();
          ctx.translate(0, sign * radius);
          ctx.rotate(sign * (angle + step / 2));
          ctx.translate(0, -sign * radius);
          if (ts.outlineWidth && ts.outlineWidth > 0 && ts.outlineColor) {
            ctx.strokeStyle = ts.outlineColor;
            ctx.lineWidth = ts.outlineWidth * 2;
            ctx.strokeText(ch, -cw / 2, -ts.fontSize / 2);
          }
          ctx.fillText(ch, -cw / 2, -ts.fontSize / 2);
          ctx.restore();
          angle += step;
        }
      } else {
        const lines = wrapTextLines(ctx, content, availW);
        const lh = ts.fontSize * (ts.lineHeight || 1.2);
        const blockH = lines.length * lh;
        let y = -blockH / 2;
        ctx.textAlign = ts.align || 'left';
        const anchorX =
          ts.align === 'center' ? 0 : ts.align === 'right' ? layer.width / 2 - pad : -layer.width / 2 + pad;

        for (const line of lines) {
          if (ts.outlineWidth && ts.outlineWidth > 0 && ts.outlineColor) {
            ctx.strokeStyle = ts.outlineColor;
            ctx.lineWidth = ts.outlineWidth * 2;
            ctx.strokeText(line, anchorX, y);
          }
          ctx.fillText(line, anchorX, y);
          if (ts.underline && line.trim()) {
            const lw = ctx.measureText(line).width;
            const ux =
              ts.align === 'center' ? -lw / 2 : ts.align === 'right' ? anchorX - lw : anchorX;
            ctx.fillRect(ux, y + ts.fontSize * 1.02, lw, Math.max(2, ts.fontSize * 0.06));
          }
          y += lh;
        }
      }
    }

    ctx.restore();
  }

  return canvas;
}

export async function removeBackgroundDataUrl(src: string, tolerance = 42): Promise<string> {
  const img = await loadImage(src);
  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample average edge color from all four corners
  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const idx of corners) {
    rSum += d[idx];
    gSum += d[idx + 1];
    bSum += d[idx + 2];
  }
  const bgR = rSum / corners.length;
  const bgG = gSum / corners.length;
  const bgB = bSum / corners.length;
  const thr = tolerance * 1.65;

  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - bgR, d[i + 1] - bgG, d[i + 2] - bgB);
    if (dist < thr) {
      const feather = dist > thr * 0.72 ? (dist - thr * 0.72) / (thr * 0.28) : 0;
      d[i + 3] = Math.round(d[i + 3] * feather);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function exportProjectToPdfBytes(
  project: StudioProject,
  scale = 2,
  targetPageSize?: { widthPt: number; heightPt: number }
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const page of project.pages) {
    const canvas = await renderPageToCanvas(page, project.width, project.height, scale);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const bin = atob(dataUrl.split(',')[1]);
    const jpgBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpgBytes[i] = bin.charCodeAt(i);
    const img = await pdf.embedJpg(jpgBytes);

    const pw = targetPageSize?.widthPt ?? Math.round((project.width / 96) * 72);
    const ph = targetPageSize?.heightPt ?? Math.round((project.height / 96) * 72);
    const pdfPage = pdf.addPage([pw, ph]);
    pdfPage.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
  }
  return pdf.save();
}

export async function importPdfToStudioProject(file: File): Promise<StudioProject> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const maxPages = Math.min(doc.numPages, 6);
  const pages: StudioPage[] = [];
  let baseW = 1080;
  let baseH = 1350;

  for (let p = 1; p <= maxPages; p++) {
    const pdfPage = await doc.getPage(p);
    const rawVp = pdfPage.getViewport({ scale: 1 });
    const targetScale = 1080 / rawVp.width;
    const vp = pdfPage.getViewport({ scale: targetScale });
    if (p === 1) {
      baseW = Math.round(vp.width);
      baseH = Math.round(vp.height);
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    await pdfPage.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    const bgDataUrl = canvas.toDataURL('image/jpeg', 0.88);

    const layers: StudioLayer[] = [];
    try {
      const tc = await pdfPage.getTextContent();
      const items = tc.items as Array<{
        str?: string;
        transform?: number[];
        width?: number;
        height?: number;
      }>;
      let added = 0;
      for (const item of items) {
        if (!item.str || !item.str.trim() || !item.transform || added >= 40) continue;
        const tx = item.transform[4] * targetScale;
        const ty = vp.height - item.transform[5] * targetScale;
        const fSize = Math.max(14, Math.min(120, Math.round(Math.abs(item.transform[3] || 14) * targetScale)));
        const lw = Math.max(60, Math.round((item.width || item.str.length * 8) * targetScale) + 20);
        layers.push({
          id: makeId('txt'),
          name: item.str.trim().slice(0, 22),
          type: 'text',
          x: Math.max(0, Math.round(tx)),
          y: Math.max(0, Math.round(ty - fSize)),
          width: Math.min(baseW - 10, lw),
          height: Math.round(fSize * 1.45),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: item.str.trim(),
          textStyle: {
            fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
            fontSize: fSize,
            fontWeight: 600,
            italic: false,
            underline: false,
            color: '#0F172A',
            align: 'left',
            letterSpacing: 0,
            lineHeight: 1.15,
            bgColor: 'rgba(255,255,255,0.88)',
            bgPadding: 4,
            bgRadius: 4,
          },
        });
        added++;
      }
    } catch {
      // keep background image even if text extraction fails
    }

    pages.push({
      id: makeId('page'),
      name: `Page ${p}`,
      background: { type: 'image', color: '#FFFFFF', imageUrl: bgDataUrl, imageOpacity: 1 },
      layers,
    });
  }

  const now = Date.now();
  return {
    id: makeId('proj'),
    title: file.name.replace(/\.pdf$/i, '') || 'Imported PDF',
    width: baseW,
    height: baseH,
    pages,
    activePageId: pages[0].id,
    createdAt: now,
    updatedAt: now,
  };
}

export async function importImageToStudioProject(file: File): Promise<StudioProject> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => (typeof r.result === 'string' ? resolve(r.result) : reject(new Error('Read failed')));
    r.onerror = () => reject(new Error('Could not read image.'));
    r.readAsDataURL(file);
  });
  const img = await loadImage(dataUrl);
  const maxW = 1280;
  const ratio = img.width / Math.max(1, img.height);
  const w = Math.round(Math.min(maxW, Math.max(640, img.width)));
  const h = Math.round(w / ratio);

  const pageId = makeId('page');
  const now = Date.now();
  return {
    id: makeId('proj'),
    title: file.name.replace(/\.[^.]+$/, '') || 'Imported Poster',
    width: w,
    height: h,
    pages: [
      {
        id: pageId,
        name: 'Page 1',
        background: { type: 'image', color: '#FFFFFF', imageUrl: dataUrl, imageOpacity: 1 },
        layers: [],
      },
    ],
    activePageId: pageId,
    createdAt: now,
    updatedAt: now,
  };
}
