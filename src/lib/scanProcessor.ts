/**
 * Pure client-side document scanner computer-vision pipeline:
 * - Automatic 4-corner document edge detection
 * - True 3x3 homography perspective warp (straighten skewed photos)
 * - Rotation (0/90/180/270)
 * - Local illumination / shadow removal
 * - Filter modes: original, enhance, magic, bw, grayscale
 * - Brightness & contrast fine-tuning
 */

export interface QuadPoint {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
}

export interface QuadCorners {
  tl: QuadPoint;
  tr: QuadPoint;
  br: QuadPoint;
  bl: QuadPoint;
}

export type ScanFilterMode = 'original' | 'enhance' | 'magic' | 'bw' | 'grayscale';

export function fullFrameCorners(): QuadCorners {
  return {
    tl: { x: 0, y: 0 },
    tr: { x: 1, y: 0 },
    br: { x: 1, y: 1 },
    bl: { x: 0, y: 1 },
  };
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load scan image.'));
    img.src = src;
  });
}

/**
 * Detects a rough quadrilateral representing the brightest paper sheet
 * against a darker background surface.
 */
export function detectQuadCorners(img: HTMLImageElement): QuadCorners {
  const sampleW = 180;
  const scale = sampleW / Math.max(img.naturalWidth, 1);
  const sampleH = Math.max(60, Math.round(img.naturalHeight * scale));

  const c = document.createElement('canvas');
  c.width = sampleW;
  c.height = sampleH;
  const ctx = c.getContext('2d');
  if (!ctx) return fullFrameCorners();

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  const lum = new Float32Array(sampleW * sampleH);
  let sum = 0;
  for (let i = 0; i < lum.length; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    lum[i] = g;
    sum += g;
  }
  const mean = sum / lum.length;
  const threshold = Math.max(102, mean * 1.04);

  // Collect candidate paper edge pixels and find extreme diagonal points
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;
  let tl = { x: sampleW * 0.03, y: sampleH * 0.03 };
  let tr = { x: sampleW * 0.97, y: sampleH * 0.03 };
  let br = { x: sampleW * 0.97, y: sampleH * 0.97 };
  let bl = { x: sampleW * 0.03, y: sampleH * 0.97 };

  let brightCount = 0;
  for (let y = 2; y < sampleH - 2; y++) {
    for (let x = 2; x < sampleW - 2; x++) {
      const idx = y * sampleW + x;
      if (lum[idx] < threshold) continue;
      // Verify small local support to reject isolated glare speckles
      const neighbors =
        (lum[idx - 1] > threshold ? 1 : 0) +
        (lum[idx + 1] > threshold ? 1 : 0) +
        (lum[idx - sampleW] > threshold ? 1 : 0) +
        (lum[idx + sampleW] > threshold ? 1 : 0);
      if (neighbors < 3) continue;
      brightCount++;
      const s = x + y;
      const d = x - y;
      if (s < minSum) {
        minSum = s;
        tl = { x, y };
      }
      if (s > maxSum) {
        maxSum = s;
        br = { x, y };
      }
      if (d > maxDiff) {
        maxDiff = d;
        tr = { x, y };
      }
      if (d < minDiff) {
        minDiff = d;
        bl = { x, y };
      }
    }
  }

  // If image is almost entirely bright/dark or detected box is tiny, keep clean full margins
  const coverage = brightCount / lum.length;
  if (coverage < 0.14 || coverage > 0.94) {
    return fullFrameCorners();
  }

  const area =
    Math.abs(
      (tl.x * tr.y - tr.x * tl.y) +
        (tr.x * br.y - br.x * tr.y) +
        (br.x * bl.y - bl.x * br.y) +
        (bl.x * tl.y - tl.x * bl.y)
    ) / 2;

  if (area / lum.length < 0.2) {
    return fullFrameCorners();
  }

  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return {
    tl: { x: clamp(tl.x / sampleW), y: clamp(tl.y / sampleH) },
    tr: { x: clamp(tr.x / sampleW), y: clamp(tr.y / sampleH) },
    br: { x: clamp(br.x / sampleW), y: clamp(br.y / sampleH) },
    bl: { x: clamp(bl.x / sampleW), y: clamp(bl.y / sampleH) },
  };
}

/** Solves an 8x8 linear system Ax = b via partial-pivoting Gaussian elimination */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) pivotRow = r;
    }
    if (Math.abs(M[pivotRow][col]) < 1e-10) return null;
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];

    const div = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Computes inverse homography matrix H mapping destination rectangle (u, v)
 * back to source quadrilateral pixel coordinates (x, y) for clean bilinear sampling.
 */
function computeHomography(
  src: [QuadPoint, QuadPoint, QuadPoint, QuadPoint],
  dstW: number,
  dstH: number
): number[] | null {
  const dst: [QuadPoint, QuadPoint, QuadPoint, QuadPoint] = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = dst[i].x;
    const v = dst[i].y;
    const x = src[i].x;
    const y = src[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const h = solveLinearSystem(A, b);
  return h ? [...h, 1] : null;
}

function isNearFullFrame(corners: QuadCorners): boolean {
  return (
    corners.tl.x < 0.015 &&
    corners.tl.y < 0.015 &&
    corners.tr.x > 0.985 &&
    corners.tr.y < 0.015 &&
    corners.br.x > 0.985 &&
    corners.br.y > 0.985 &&
    corners.bl.x < 0.015 &&
    corners.bl.y > 0.985
  );
}

/**
 * Perspective-corrects the selected quad onto a flat rectangular canvas,
 * then applies rotation (0/90/180/270).
 */
function warpAndRotate(
  img: HTMLImageElement,
  corners: QuadCorners,
  rotationDeg: number
): HTMLCanvasElement {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  const maxOut = 1500;
  let canvas: HTMLCanvasElement;

  if (isNearFullFrame(corners)) {
    const scale = Math.min(1, maxOut / Math.max(iw, ih));
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(iw * scale));
    canvas.height = Math.max(1, Math.round(ih * scale));
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
  } else {
    // Source canvas capped for crisp speed on mobile devices
    const srcScale = Math.min(1, 1800 / Math.max(iw, ih));
    const sw = Math.max(2, Math.round(iw * srcScale));
    const sh = Math.max(2, Math.round(ih * srcScale));
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = sw;
    srcCanvas.height = sh;
    const sctx = srcCanvas.getContext('2d')!;
    sctx.drawImage(img, 0, 0, sw, sh);
    const srcData = sctx.getImageData(0, 0, sw, sh).data;

    const pTL = { x: corners.tl.x * sw, y: corners.tl.y * sh };
    const pTR = { x: corners.tr.x * sw, y: corners.tr.y * sh };
    const pBR = { x: corners.br.x * sw, y: corners.br.y * sh };
    const pBL = { x: corners.bl.x * sw, y: corners.bl.y * sh };

    const dist = (a: QuadPoint, b: QuadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
    const rawW = Math.max(dist(pTL, pTR), dist(pBL, pBR));
    const rawH = Math.max(dist(pTL, pBL), dist(pTR, pBR));
    const outScale = Math.min(1, maxOut / Math.max(rawW, rawH, 1));
    const dstW = Math.max(40, Math.round(rawW * outScale));
    const dstH = Math.max(40, Math.round(rawH * outScale));

    canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const dctx = canvas.getContext('2d')!;
    const outImg = dctx.createImageData(dstW, dstH);
    const out = outImg.data;

    const H = computeHomography([pTL, pTR, pBR, pBL], dstW, dstH);
    if (!H) {
      dctx.drawImage(img, 0, 0, dstW, dstH);
    } else {
      const [h0, h1, h2, h3, h4, h5, h6, h7] = H;
      for (let v = 0; v < dstH; v++) {
        for (let u = 0; u < dstW; u++) {
          const denom = h6 * u + h7 * v + 1;
          const sx = (h0 * u + h1 * v + h2) / denom;
          const sy = (h3 * u + h4 * v + h5) / denom;
          const di = (v * dstW + u) * 4;

          if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) {
            out[di] = 255;
            out[di + 1] = 255;
            out[di + 2] = 255;
            out[di + 3] = 255;
            continue;
          }

          const x0 = Math.floor(sx);
          const y0 = Math.floor(sy);
          const dx = sx - x0;
          const dy = sy - y0;
          const i00 = (y0 * sw + x0) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + sw * 4;
          const i11 = i01 + 4;

          const w00 = (1 - dx) * (1 - dy);
          const w10 = dx * (1 - dy);
          const w01 = (1 - dx) * dy;
          const w11 = dx * dy;

          out[di] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
          out[di + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
          out[di + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
          out[di + 3] = 255;
        }
      }
      dctx.putImageData(outImg, 0, 0);
    }
  }

  const rot = ((rotationDeg % 360) + 360) % 360;
  if (rot === 0) return canvas;

  const rCanvas = document.createElement('canvas');
  const swap = rot === 90 || rot === 270;
  rCanvas.width = swap ? canvas.height : canvas.width;
  rCanvas.height = swap ? canvas.width : canvas.height;
  const rctx = rCanvas.getContext('2d')!;
  rctx.translate(rCanvas.width / 2, rCanvas.height / 2);
  rctx.rotate((rot * Math.PI) / 180);
  rctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return rCanvas;
}

/**
 * Estimates smooth background illumination via a heavily downsampled blurred canvas
 * so shadows and uneven desk lighting can be divided out cleanly!
 */
function buildShadowMap(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const bw = Math.max(20, Math.round(canvas.width / 24));
  const bh = Math.max(20, Math.round(canvas.height / 24));
  const small = document.createElement('canvas');
  small.width = bw;
  small.height = bh;
  const sctx = small.getContext('2d')!;
  sctx.filter = 'blur(5px)';
  sctx.drawImage(canvas, 0, 0, bw, bh);

  const up = document.createElement('canvas');
  up.width = canvas.width;
  up.height = canvas.height;
  const uctx = up.getContext('2d')!;
  uctx.imageSmoothingEnabled = true;
  uctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  return uctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

export async function processScanPage(
  originalUrl: string,
  corners: QuadCorners,
  rotationDeg: number,
  filter: ScanFilterMode,
  brightness = 0, // -50..50
  contrast = 0, // -50..50
  quality = 0.88
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadHtmlImage(originalUrl);
  const canvas = warpAndRotate(img, corners, rotationDeg);

  const needsPixelPass = filter !== 'original' || brightness !== 0 || contrast !== 0;
  if (needsPixelPass) {
    const ctx = canvas.getContext('2d')!;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;

    const useShadowRemoval = filter === 'enhance' || filter === 'magic' || filter === 'bw';
    const bg = useShadowRemoval ? buildShadowMap(canvas) : null;

    const brightShift = brightness * 1.9;
    const cFactor = (259 * (contrast * 2.2 + 255)) / (255 * (259 - contrast * 2.2));
    const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (bg) {
        const bgLum = Math.max(76, 0.299 * bg[i] + 0.587 * bg[i + 1] + 0.114 * bg[i + 2]);
        const targetPaper = filter === 'bw' ? 250 : 244;
        const gain = Math.min(2.6, targetPaper / bgLum);
        r = clampByte(r * gain);
        g = clampByte(g * gain);
        b = clampByte(b * gain);
      }

      if (filter === 'grayscale') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = clampByte((lum - 128) * 1.15 + 134);
        r = v;
        g = v;
        b = v;
      } else if (filter === 'bw') {
        // Use darkest channel slightly weighted so blue/red pen ink stays crisp against white paper
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const inkMin = Math.min(r, g, b);
        const combined = lum * 0.65 + inkMin * 0.35;
        // Pure white paper above 192, jet-black crisp ink below 138, smooth anti-aliased stroke edges in between
        let v: number;
        if (combined >= 192) {
          v = 255;
        } else if (combined <= 138) {
          v = 0;
        } else {
          const t = (combined - 138) / (192 - 138);
          // Slight S-curve keeps faint handwriting dark while suppressing light paper speckles
          const s = t * t * (3 - 2 * t);
          v = Math.round(s * 255);
        }
        r = v;
        g = v;
        b = v;
      } else if (filter === 'magic') {
        // Brighten paper background + gently boost ink saturation
        const avg = (r + g + b) / 3;
        r = clampByte((r - avg) * 1.25 + avg);
        g = clampByte((g - avg) * 1.25 + avg);
        b = clampByte((b - avg) * 1.25 + avg);
        r = clampByte((r - 128) * 1.28 + 142);
        g = clampByte((g - 128) * 1.28 + 142);
        b = clampByte((b - 128) * 1.28 + 142);
      } else if (filter === 'enhance') {
        r = clampByte((r - 128) * 1.16 + 138);
        g = clampByte((g - 128) * 1.16 + 138);
        b = clampByte((b - 128) * 1.16 + 138);
      }

      if (brightness !== 0 || contrast !== 0) {
        r = clampByte(cFactor * (r - 128) + 128 + brightShift);
        g = clampByte(cFactor * (g - 128) + 128 + brightShift);
        b = clampByte(cFactor * (b - 128) + 128 + brightShift);
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }

    ctx.putImageData(imageData, 0, 0);
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width: canvas.width,
    height: canvas.height,
  };
}
