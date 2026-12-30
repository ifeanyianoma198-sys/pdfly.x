/**
 * Pro-grade client-side document scanner computer-vision pipeline:
 * - Multi-cue 4-corner document detection (Otsu luminance + border desk color distance + largest connected component + convex hull quad)
 * - Shared live camera canvas detector
 * - High-resolution 3x3 homography perspective warp (up to 2200px)
 * - Rotation (0/90/180/270)
 * - Separable morphological local-max illumination map (removes harsh shadows & yellow tints with zero halos & zero extra full-res canvas)
 * - Subtle 3x3 unsharp mask sharpening for laser-crisp text & handwriting
 * - Adaptive ink-weighted Black & White (pure white paper, dark crisp blue/red/pencil strokes, anti-aliased edges)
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

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Otsu optimal threshold on a 0..255 grayscale array */
function computeOtsuThreshold(lum: Float32Array): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < lum.length; i++) {
    hist[clampByte(Math.round(lum[i]))]++;
  }
  const total = lum.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }
  return threshold;
}

function medianOf(arr: number[]): number {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Monotone chain convex hull (returns CCW points) */
function convexHull(points: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  if (points.length <= 3) return points;
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Array<{ x: number; y: number }> = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Array<{ x: number; y: number }> = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Picks 4 dominant corners from a convex hull, maximizing inscribed quad area */
function hullToQuad(hull: Array<{ x: number; y: number }>): [QuadPoint, QuadPoint, QuadPoint, QuadPoint] | null {
  if (hull.length < 4) return null;

  // Initial extreme diagonal points
  let tl = hull[0];
  let tr = hull[0];
  let br = hull[0];
  let bl = hull[0];
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;

  for (const p of hull) {
    const s = p.x + p.y;
    const d = p.x - p.y;
    if (s < minSum) {
      minSum = s;
      tl = p;
    }
    if (s > maxSum) {
      maxSum = s;
      br = p;
    }
    if (d > maxDiff) {
      maxDiff = d;
      tr = p;
    }
    if (d < minDiff) {
      minDiff = d;
      bl = p;
    }
  }

  // Refine by finding the hull vertex furthest from each opposite edge pair (handles rotated pages cleanly!)
  const quad: [QuadPoint, QuadPoint, QuadPoint, QuadPoint] = [tl, tr, br, bl];
  const triArea = (a: QuadPoint, b: QuadPoint, c: QuadPoint) =>
    Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y));

  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 4; k++) {
      const prev = quad[(k + 3) % 4];
      const next = quad[(k + 1) % 4];
      let best = quad[k];
      let bestScore = triArea(prev, best, next);
      for (const p of hull) {
        const sc = triArea(prev, p, next);
        if (sc > bestScore) {
          bestScore = sc;
          best = p;
        }
      }
      quad[k] = best;
    }
  }

  // Re-order strictly clockwise as tl, tr, br, bl relative to centroid
  const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
  const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
  const byAngle = [...quad].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  );
  // Rotate so top-left (smallest x+y) is index 0
  let tlIdx = 0;
  let bestSum = Infinity;
  for (let i = 0; i < 4; i++) {
    const s = byAngle[i].x + byAngle[i].y;
    if (s < bestSum) {
      bestSum = s;
      tlIdx = i;
    }
  }
  return [
    byAngle[tlIdx],
    byAngle[(tlIdx + 1) % 4],
    byAngle[(tlIdx + 2) % 4],
    byAngle[(tlIdx + 3) % 4],
  ];
}

function isValidQuad(quad: [QuadPoint, QuadPoint, QuadPoint, QuadPoint], w: number, h: number): boolean {
  const [tl, tr, br, bl] = quad;
  const area =
    Math.abs(
      tl.x * tr.y - tr.x * tl.y +
      tr.x * br.y - br.x * tr.y +
      br.x * bl.y - bl.x * br.y +
      bl.x * tl.y - tl.x * bl.y
    ) / 2;
  const areaRatio = area / Math.max(1, w * h);
  if (areaRatio < 0.16 || areaRatio > 0.98) return false;

  // Reject collapsed/extreme skewed corners
  const pts = [tl, tr, br, bl];
  for (let i = 0; i < 4; i++) {
    const p0 = pts[(i + 3) % 4];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % 4];
    const v1x = p0.x - p1.x;
    const v1y = p0.y - p1.y;
    const v2x = p2.x - p1.x;
    const v2y = p2.y - p1.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < Math.min(w, h) * 0.18 || l2 < Math.min(w, h) * 0.18) return false;
    const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
    const deg = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    if (deg < 38 || deg > 152) return false;
  }
  return true;
}

/**
 * Detects the best document quadrilateral from an offscreen canvas.
 * Combines border desk-color separation, Otsu adaptive brightness,
 * largest connected component filtering (kills lamps/windows/clutter),
 * and convex hull quad fitting.
 */
export function detectQuadCornersFromCanvas(canvas: HTMLCanvasElement): {
  corners: QuadCorners;
  confident: boolean;
} {
  const sampleW = 220;
  const scale = sampleW / Math.max(canvas.width, 1);
  const sampleH = Math.max(80, Math.round(canvas.height * scale));

  const c = document.createElement('canvas');
  c.width = sampleW;
  c.height = sampleH;
  const ctx = c.getContext('2d');
  if (!ctx) return { corners: fullFrameCorners(), confident: false };

  ctx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const total = sampleW * sampleH;

  const lum = new Float32Array(total);
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  const borderLum: number[] = [];

  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      const i = y * sampleW + x;
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[i] = l;
      if (x < 4 || x >= sampleW - 4 || y < 4 || y >= sampleH - 4) {
        if ((x + y) % 2 === 0) {
          borderR.push(r);
          borderG.push(g);
          borderB.push(b);
          borderLum.push(l);
        }
      }
    }
  }

  const bgR = medianOf(borderR);
  const bgG = medianOf(borderG);
  const bgB = medianOf(borderB);
  const bgL = medianOf(borderLum);
  const otsu = computeOtsuThreshold(lum);

  // Measure whether border looks like a real desk/background darker or distinctly colored vs center
  let centerLumSum = 0;
  let centerCount = 0;
  const cx0 = Math.floor(sampleW * 0.28);
  const cx1 = Math.floor(sampleW * 0.72);
  const cy0 = Math.floor(sampleH * 0.28);
  const cy1 = Math.floor(sampleH * 0.72);
  for (let y = cy0; y < cy1; y += 2) {
    for (let x = cx0; x < cx1; x += 2) {
      centerLumSum += lum[y * sampleW + x];
      centerCount++;
    }
  }
  const centerMean = centerCount ? centerLumSum / centerCount : 180;
  const strongBrightnessContrast = centerMean - bgL > 18;

  const mask = new Uint8Array(total);
  const lumThresh = strongBrightnessContrast
    ? Math.max(otsu - 6, bgL + (centerMean - bgL) * 0.36)
    : Math.max(108, otsu + 2);

  for (let i = 0; i < total; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const l = lum[i];

    // Paper typically has lower color saturation & brighter or distinct tone from desk border
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    const distBg = Math.hypot(r - bgR, g - bgG, b - bgB);

    const looksBrightPaper = l >= lumThresh && sat < 0.42;
    const looksDistinctSheet = distBg > 36 && l >= bgL - 12 && sat < 0.32;

    if (looksBrightPaper || (strongBrightnessContrast === false && looksDistinctSheet)) {
      mask[i] = 1;
    }
  }

  // Light morphological closing (fill small text gaps so dark paragraphs don't split the page!)
  const closed = new Uint8Array(total);
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const i = y * sampleW + x;
      if (mask[i]) {
        closed[i] = 1;
        continue;
      }
      const n = mask[i - 1] + mask[i + 1] + mask[i - sampleW] + mask[i + sampleW];
      if (n >= 2) closed[i] = 1;
    }
  }

  // Largest 4-connected component (ignore tiny speckles & side clutter)
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let bestSize = 0;
  let bestLabelPixels: number[] = [];

  for (let i = 0; i < total; i++) {
    if (!closed[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;

    while (head < tail) {
      const cur = queue[head++];
      const y = Math.floor(cur / sampleW);
      const x = cur - y * sampleW;

      if (x > 0 && closed[cur - 1] && !visited[cur - 1]) {
        visited[cur - 1] = 1;
        queue[tail++] = cur - 1;
      }
      if (x < sampleW - 1 && closed[cur + 1] && !visited[cur + 1]) {
        visited[cur + 1] = 1;
        queue[tail++] = cur + 1;
      }
      if (y > 0 && closed[cur - sampleW] && !visited[cur - sampleW]) {
        visited[cur - sampleW] = 1;
        queue[tail++] = cur - sampleW;
      }
      if (y < sampleH - 1 && closed[cur + sampleW] && !visited[cur + sampleW]) {
        visited[cur + sampleW] = 1;
        queue[tail++] = cur + sampleW;
      }
    }

    if (tail > bestSize) {
      bestSize = tail;
      bestLabelPixels = Array.from(queue.subarray(0, tail));
    }
  }

  const coverage = bestSize / total;
  if (coverage < 0.16 || coverage > 0.96) {
    return { corners: fullFrameCorners(), confident: false };
  }

  // Collect boundary points of the largest component for fast convex hull
  const inBest = new Uint8Array(total);
  for (let k = 0; k < bestLabelPixels.length; k++) inBest[bestLabelPixels[k]] = 1;

  const boundary: Array<{ x: number; y: number }> = [];
  for (let k = 0; k < bestLabelPixels.length; k++) {
    const idx = bestLabelPixels[k];
    const y = Math.floor(idx / sampleW);
    const x = idx - y * sampleW;
    if (
      x === 0 ||
      x === sampleW - 1 ||
      y === 0 ||
      y === sampleH - 1 ||
      !inBest[idx - 1] ||
      !inBest[idx + 1] ||
      !inBest[idx - sampleW] ||
      !inBest[idx + sampleW]
    ) {
      boundary.push({ x, y });
    }
  }

  const hull = convexHull(boundary);
  const quad = hullToQuad(hull);
  if (!quad || !isValidQuad(quad, sampleW, sampleH)) {
    return { corners: fullFrameCorners(), confident: false };
  }

  // Slight outward breathing room (0.6%) so edge text/borders are never clipped
  const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
  const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
  const expand = (p: QuadPoint): QuadPoint => ({
    x: clamp01((p.x + (p.x - cx) * 0.012) / sampleW),
    y: clamp01((p.y + (p.y - cy) * 0.012) / sampleH),
  });

  return {
    corners: {
      tl: expand(quad[0]),
      tr: expand(quad[1]),
      br: expand(quad[2]),
      bl: expand(quad[3]),
    },
    confident: true,
  };
}

/**
 * Detects a crisp quadrilateral representing the document page in an HTMLImageElement.
 */
export function detectQuadCorners(img: HTMLImageElement): QuadCorners {
  const c = document.createElement('canvas');
  const w = Math.min(480, Math.max(1, img.naturalWidth));
  const h = Math.max(1, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return fullFrameCorners();
  ctx.drawImage(img, 0, 0, w, h);
  return detectQuadCornersFromCanvas(c).corners;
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
  rotationDeg: number,
  maxOut: number
): HTMLCanvasElement {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  let canvas: HTMLCanvasElement;

  if (isNearFullFrame(corners)) {
    const scale = Math.min(1, maxOut / Math.max(iw, ih));
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(iw * scale));
    canvas.height = Math.max(1, Math.round(ih * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
  } else {
    const srcScale = Math.min(1, Math.max(maxOut + 300, 2400) / Math.max(iw, ih));
    const sw = Math.max(2, Math.round(iw * srcScale));
    const sh = Math.max(2, Math.round(ih * srcScale));
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = sw;
    srcCanvas.height = sh;
    const sctx = srcCanvas.getContext('2d')!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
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

          const x0 = sx | 0;
          const y0 = sy | 0;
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

interface IlluminationGrid {
  gw: number;
  gh: number;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
}

/**
 * Separable 1D local maximum (morphological dilation) — completely ignores dark text/lines
 * so we capture the TRUE paper brightness & lighting tint even under heavy shadows or dense paragraphs!
 */
function dilateSeparable(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = x - radius < 0 ? 0 : x - radius;
      const x1 = x + radius >= w ? w - 1 : x + radius;
      let m = 0;
      for (let kx = x0; kx <= x1; kx++) {
        const v = src[row + kx];
        if (v > m) m = v;
      }
      tmp[row + x] = m;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const y0 = y - radius < 0 ? 0 : y - radius;
      const y1 = y + radius >= h ? h - 1 : y + radius;
      let m = 0;
      for (let ky = y0; ky <= y1; ky++) {
        const v = tmp[ky * w + x];
        if (v > m) m = v;
      }
      dst[y * w + x] = m;
    }
  }
  return dst;
}

/** Smooth separable box blur */
function boxBlurSeparable(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = x - radius < 0 ? 0 : x - radius;
      const x1 = x + radius >= w ? w - 1 : x + radius;
      let sum = 0;
      for (let kx = x0; kx <= x1; kx++) sum += src[row + kx];
      tmp[row + x] = sum / (x1 - x0 + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const y0 = y - radius < 0 ? 0 : y - radius;
      const y1 = y + radius >= h ? h - 1 : y + radius;
      let sum = 0;
      for (let ky = y0; ky <= y1; ky++) sum += tmp[ky * w + x];
      dst[y * w + x] = sum / (y1 - y0 + 1);
    }
  }
  return dst;
}

/**
 * Estimates per-channel RGB paper illumination using morphological closing + smoothing.
 * Uses only a tiny ~110px grid — ultra-fast and eliminates full-size canvas memory spikes on mobile!
 */
function buildIlluminationGrid(canvas: HTMLCanvasElement): IlluminationGrid {
  const gw = Math.max(48, Math.min(120, Math.round(canvas.width / 16)));
  const gh = Math.max(48, Math.min(160, Math.round((canvas.height / Math.max(1, canvas.width)) * gw)));
  const small = document.createElement('canvas');
  small.width = gw;
  small.height = gh;
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.drawImage(canvas, 0, 0, gw, gh);
  const sd = sctx.getImageData(0, 0, gw, gh).data;

  const r = new Float32Array(gw * gh);
  const g = new Float32Array(gw * gh);
  const b = new Float32Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    r[i] = sd[i * 4];
    g[i] = sd[i * 4 + 1];
    b[i] = sd[i * 4 + 2];
  }

  // Radius ~6% of page width erases dense paragraphs while tracking phone shadows accurately
  const dilateR = Math.max(4, Math.min(8, Math.round(Math.min(gw, gh) * 0.06)));
  const rBg = boxBlurSeparable(boxBlurSeparable(dilateSeparable(r, gw, gh, dilateR), gw, gh, 3), gw, gh, 2);
  const gBg = boxBlurSeparable(boxBlurSeparable(dilateSeparable(g, gw, gh, dilateR), gw, gh, 3), gw, gh, 2);
  const bBg = boxBlurSeparable(boxBlurSeparable(dilateSeparable(b, gw, gh, dilateR), gw, gh, 3), gw, gh, 2);

  return { gw, gh, r: rBg, g: gBg, b: bBg };
}

/** Fast in-place 3x3 unsharp mask on pixel luminance delta for razor-sharp text edges */
function applyUnsharpMask(d: Uint8ClampedArray, w: number, h: number, amount: number): void {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) {
    lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  }
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      // 3x3 soft Gaussian kernel approximation
      const blur =
        (lum[idx] * 4 +
          lum[idx - 1] * 2 +
          lum[idx + 1] * 2 +
          lum[idx - w] * 2 +
          lum[idx + w] * 2 +
          lum[idx - w - 1] +
          lum[idx - w + 1] +
          lum[idx + w - 1] +
          lum[idx + w + 1]) *
        0.0625;
      const diff = lum[idx] - blur;
      // Small deadband suppresses camera sensor grain on flat paper while sharpening letter strokes!
      if (diff > -3 && diff < 3) continue;
      const boost = diff * amount;
      const p = idx * 4;
      d[p] = clampByte(d[p] + boost);
      d[p + 1] = clampByte(d[p + 1] + boost);
      d[p + 2] = clampByte(d[p + 2] + boost);
    }
  }
}

export interface ProcessScanOptions {
  maxOut?: number;
  outputFormat?: 'jpeg' | 'png';
}

export async function processScanPage(
  originalUrl: string,
  corners: QuadCorners,
  rotationDeg: number,
  filter: ScanFilterMode,
  brightness = 0, // -50..50
  contrast = 0, // -50..50
  quality = 0.93,
  options?: ProcessScanOptions
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadHtmlImage(originalUrl);
  const maxOut = options?.maxOut ?? 2200;
  const canvas = warpAndRotate(img, corners, rotationDeg, maxOut);
  const w = canvas.width;
  const h = canvas.height;

  const needsPixelPass = filter !== 'original' || brightness !== 0 || contrast !== 0;
  if (needsPixelPass) {
    const ctx = canvas.getContext('2d')!;
    const imageData = ctx.getImageData(0, 0, w, h);
    const d = imageData.data;

    const useShadowRemoval =
      filter === 'enhance' || filter === 'magic' || filter === 'bw' || filter === 'grayscale';
    const grid = useShadowRemoval ? buildIlluminationGrid(canvas) : null;

    // Step 1: White-balanced per-channel illumination normalization (removes shadows & yellow bulb cast!)
    if (grid) {
      const { gw, gh, r: bgR, g: bgG, b: bgB } = grid;
      const targetPaper = filter === 'bw' ? 255 : filter === 'magic' ? 250 : 246;
      const maxGain = filter === 'bw' ? 3.2 : 2.65;
      const scaleX = (gw - 1) / Math.max(1, w - 1);
      const scaleY = (gh - 1) / Math.max(1, h - 1);

      for (let y = 0; y < h; y++) {
        const gy = y * scaleY;
        const y0 = gy | 0;
        const y1 = y0 + 1 < gh ? y0 + 1 : y0;
        const fy = gy - y0;
        const row0 = y0 * gw;
        const row1 = y1 * gw;

        for (let x = 0; x < w; x++) {
          const gx = x * scaleX;
          const x0 = gx | 0;
          const x1 = x0 + 1 < gw ? x0 + 1 : x0;
          const fx = gx - x0;

          const i00 = row0 + x0;
          const i10 = row0 + x1;
          const i01 = row1 + x0;
          const i11 = row1 + x1;

          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;

          const lr = Math.max(68, bgR[i00] * w00 + bgR[i10] * w10 + bgR[i01] * w01 + bgR[i11] * w11);
          const lg = Math.max(68, bgG[i00] * w00 + bgG[i10] * w10 + bgG[i01] * w01 + bgG[i11] * w11);
          const lb = Math.max(68, bgB[i00] * w00 + bgB[i10] * w10 + bgB[i01] * w01 + bgB[i11] * w11);

          // Blend white-balance slightly on enhance/grayscale so colored photos keep realistic hue
          const p = (y * w + x) * 4;
          if (filter === 'bw' || filter === 'magic') {
            d[p] = clampByte(d[p] * Math.min(maxGain, targetPaper / lr));
            d[p + 1] = clampByte(d[p + 1] * Math.min(maxGain, targetPaper / lg));
            d[p + 2] = clampByte(d[p + 2] * Math.min(maxGain, targetPaper / lb));
          } else {
            const lumBg = Math.max(68, 0.299 * lr + 0.587 * lg + 0.114 * lb);
            const gLum = Math.min(maxGain, targetPaper / lumBg);
            const gr = gLum * 0.55 + Math.min(maxGain, targetPaper / lr) * 0.45;
            const gg = gLum * 0.55 + Math.min(maxGain, targetPaper / lg) * 0.45;
            const gb = gLum * 0.55 + Math.min(maxGain, targetPaper / lb) * 0.45;
            d[p] = clampByte(d[p] * gr);
            d[p + 1] = clampByte(d[p + 1] * gg);
            d[p + 2] = clampByte(d[p + 2] * gb);
          }
        }
      }
    }

    // Step 2: Strong unsharp mask makes blurry handwriting & small print snap sharply into focus
    if (filter === 'bw') {
      applyUnsharpMask(d, w, h, 0.72);
    } else if (filter === 'magic' || filter === 'enhance' || filter === 'grayscale') {
      applyUnsharpMask(d, w, h, 0.48);
    }

    // Step 3: Tone curve / ink preservation / brightness & contrast
    const brightShift = brightness * 1.9;
    const cFactor = (259 * (contrast * 2.2 + 255)) / (255 * (259 - contrast * 2.2));

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (filter === 'grayscale') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = lum >= 228 ? 255 : clampByte((lum - 128) * 1.28 + 128);
        r = v;
        g = v;
        b = v;
      } else if (filter === 'bw') {
        // Heavily weight darkest RGB channel so faint pencil, blue, and red pen strokes read bold & dark
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const inkMin = Math.min(r, g, b);
        const combined = lum * 0.52 + inkMin * 0.48;
        // Pure spotless white above 220, rich jet-black ink below 168, bold gamma curve in between
        let v: number;
        if (combined >= 220) {
          v = 255;
        } else if (combined <= 168) {
          v = 0;
        } else {
          const t = (combined - 168) / (220 - 168);
          v = Math.round(Math.pow(t, 1.9) * 255);
        }
        r = v;
        g = v;
        b = v;
      } else if (filter === 'magic') {
        // Crisp white paper + lively ink/stamp/highlighter colors
        const avg = (r + g + b) / 3;
        const satBoost = avg > 224 ? 1.0 : 1.32;
        r = clampByte((r - avg) * satBoost + avg);
        g = clampByte((g - avg) * satBoost + avg);
        b = clampByte((b - avg) * satBoost + avg);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 220) {
          const lift = (lum - 220) / 35;
          r = clampByte(r + (255 - r) * lift * 0.92);
          g = clampByte(g + (255 - g) * lift * 0.92);
          b = clampByte(b + (255 - b) * lift * 0.92);
        } else {
          r = clampByte((r - 128) * 1.28 + 130);
          g = clampByte((g - 128) * 1.28 + 130);
          b = clampByte((b - 128) * 1.28 + 130);
        }
      } else if (filter === 'enhance') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 226) {
          const lift = (lum - 226) / 29;
          r = clampByte(r + (255 - r) * lift * 0.85);
          g = clampByte(g + (255 - g) * lift * 0.85);
          b = clampByte(b + (255 - b) * lift * 0.85);
        } else {
          r = clampByte((r - 128) * 1.2 + 130);
          g = clampByte((g - 128) * 1.2 + 130);
          b = clampByte((b - 128) * 1.2 + 130);
        }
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

    // Step 4: Clean isolated paper dust speckles & gently solidify thin handwriting strokes in B&W mode
    if (filter === 'bw' && w > 4 && h > 4) {
      const snap = new Uint8Array(w * h);
      for (let i = 0; i < snap.length; i++) snap[i] = d[i * 4];

      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          const v = snap[idx];
          const n0 = snap[idx - w - 1];
          const n1 = snap[idx - w];
          const n2 = snap[idx - w + 1];
          const n3 = snap[idx - 1];
          const n4 = snap[idx + 1];
          const n5 = snap[idx + w - 1];
          const n6 = snap[idx + w];
          const n7 = snap[idx + w + 1];

          // Kill isolated single-pixel speckles surrounded by pure white paper
          if (v < 210) {
            const whiteNeighbors =
              (n0 > 235 ? 1 : 0) +
              (n1 > 235 ? 1 : 0) +
              (n2 > 235 ? 1 : 0) +
              (n3 > 235 ? 1 : 0) +
              (n4 > 235 ? 1 : 0) +
              (n5 > 235 ? 1 : 0) +
              (n6 > 235 ? 1 : 0) +
              (n7 > 235 ? 1 : 0);
            if (whiteNeighbors >= 7) {
              const p = idx * 4;
              d[p] = 255;
              d[p + 1] = 255;
              d[p + 2] = 255;
              continue;
            }
          }

          // Gently bolden faint gray edges touching real black ink strokes so handwriting reads solidly
          if (v > 0 && v < 215) {
            const darkNeighbors =
              (n1 < 40 ? 1 : 0) + (n3 < 40 ? 1 : 0) + (n4 < 40 ? 1 : 0) + (n6 < 40 ? 1 : 0);
            if (darkNeighbors >= 2) {
              const darker = Math.max(0, Math.round(v * 0.45));
              const p = idx * 4;
              d[p] = darker;
              d[p + 1] = darker;
              d[p + 2] = darker;
            }
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  const fmt = options?.outputFormat ?? 'jpeg';
  return {
    dataUrl: fmt === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality),
    width: w,
    height: h,
  };
}
