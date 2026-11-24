// Change detection between a move-in and a move-out photo of the same view.
//
// Pipeline (all pure functions on grayscale Float32Arrays so it can be unit-tested in Node):
//   1. resize both photos to the same working size
//   2. match brightness/contrast of the move-out photo to the move-in photo
//   3. find the best small shift (dx, dy) between them (handheld photos never line up exactly)
//   4. light blur to suppress sensor noise and JPEG artefacts
//   5. block-wise SSIM -> dissimilarity map
//   6. adaptive threshold + connected components -> candidate "changed" regions
//
// This is a screening aid, not a verdict: every flagged region is shown to a human to confirm.

export const WORK_W = 320;
const BLOCK = 16;
const STRIDE = 8;
const MAX_SHIFT = 16;

export function toGray(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  }
  return g;
}

function meanStd(a) {
  let s = 0;
  for (const v of a) s += v;
  const m = s / a.length;
  let q = 0;
  for (const v of a) q += (v - m) * (v - m);
  return [m, Math.sqrt(q / a.length) || 1];
}

/** Rescale b so its global mean/std match a (handles lighting differences between visits). */
export function matchPhotometry(a, b) {
  const [ma, sa] = meanStd(a);
  const [mb, sb] = meanStd(b);
  const out = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = (b[i] - mb) * (sa / sb) + ma;
  return out;
}

export function boxBlur(src, w, h) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          s += src[yy * w + xx];
          n++;
        }
      }
      out[y * w + x] = s / n;
    }
  }
  return out;
}

function shiftCost(a, b, w, h, dx, dy, step) {
  let s = 0;
  let n = 0;
  const m = MAX_SHIFT;
  for (let y = m; y < h - m; y += step) {
    for (let x = m; x < w - m; x += step) {
      s += Math.abs(a[y * w + x] - b[(y + dy) * w + (x + dx)]);
      n++;
    }
  }
  return s / n;
}

/** Coarse-to-fine search for the translation that best aligns b onto a. */
export function findShift(a, b, w, h) {
  let best = { dx: 0, dy: 0, cost: Infinity };
  for (let dy = -MAX_SHIFT; dy <= MAX_SHIFT; dy += 2) {
    for (let dx = -MAX_SHIFT; dx <= MAX_SHIFT; dx += 2) {
      const c = shiftCost(a, b, w, h, dx, dy, 3);
      if (c < best.cost) best = { dx, dy, cost: c };
    }
  }
  const coarse = best;
  best = { dx: 0, dy: 0, cost: Infinity };
  for (let dy = coarse.dy - 1; dy <= coarse.dy + 1; dy++) {
    for (let dx = coarse.dx - 1; dx <= coarse.dx + 1; dx++) {
      if (Math.abs(dx) > MAX_SHIFT || Math.abs(dy) > MAX_SHIFT) continue;
      const c = shiftCost(a, b, w, h, dx, dy, 1);
      if (c < best.cost) best = { dx, dy, cost: c };
    }
  }
  return best;
}

export function applyShift(b, w, h, dx, dy) {
  const out = new Float32Array(b.length);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(h - 1, Math.max(0, y + dy));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, x + dx));
      out[y * w + x] = b[sy * w + sx];
    }
  }
  return out;
}

const C1 = (0.01 * 255) ** 2;
const C2 = (0.03 * 255) ** 2;

function blockSSIM(a, b, w, x0, y0, size) {
  let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  const n = size * size;
  for (let y = y0; y < y0 + size; y++) {
    for (let x = x0; x < x0 + size; x++) {
      const va = a[y * w + x];
      const vb = b[y * w + x];
      sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb;
    }
  }
  const ma = sa / n, mb = sb / n;
  const va = saa / n - ma * ma, vb = sbb / n - mb * mb, cov = sab / n - ma * mb;
  return ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
}

/** Returns a grid of dissimilarity values in [0, 1] (0 = identical). */
export function dissimilarityMap(a, b, w, h, margin = 0) {
  const gw = Math.floor((w - BLOCK - 2 * margin) / STRIDE) + 1;
  const gh = Math.floor((h - BLOCK - 2 * margin) / STRIDE) + 1;
  const grid = new Float32Array(gw * gh);
  let ssimSum = 0;
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const s = blockSSIM(a, b, w, margin + gx * STRIDE, margin + gy * STRIDE, BLOCK);
      ssimSum += s;
      grid[gy * gw + gx] = Math.min(1, Math.max(0, (1 - s) / 2));
    }
  }
  return { grid, gw, gh, meanSSIM: ssimSum / grid.length };
}

function median(arr) {
  const s = Float32Array.from(arr).sort();
  return s[Math.floor(s.length / 2)];
}

/** Adaptive threshold, then 4-connected components over flagged cells. */
export function findRegions(grid, gw, gh, w, h, margin = 0) {
  const med = median(grid);
  const mad = median(grid.map((v) => Math.abs(v - med))) || 0.01;
  const threshold = Math.max(0.22, med + 6 * mad);
  const seen = new Uint8Array(grid.length);
  const regions = [];
  let flaggedCells = 0;
  for (const v of grid) if (v >= 0.22) flaggedCells++; // absolute, so a mostly-changed frame still counts
  const flaggedFraction = flaggedCells / grid.length;
  for (let i = 0; i < grid.length; i++) {
    if (seen[i] || grid[i] < threshold) continue;
    const stack = [i];
    seen[i] = 1;
    let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1, peak = 0, cells = 0;
    while (stack.length) {
      const k = stack.pop();
      const x = k % gw, y = (k / gw) | 0;
      cells++;
      peak = Math.max(peak, grid[k]);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nk = ny * gw + nx;
        if (!seen[nk] && grid[nk] >= threshold) { seen[nk] = 1; stack.push(nk); }
      }
    }
    const px0 = margin + minX * STRIDE, py0 = margin + minY * STRIDE;
    const px1 = margin + maxX * STRIDE + BLOCK, py1 = margin + maxY * STRIDE + BLOCK;
    regions.push({
      x: px0 / w, y: py0 / h, w: (px1 - px0) / w, h: (py1 - py0) / h,
      score: +peak.toFixed(3), cells,
    });
  }
  const sorted = regions.sort((p, q) => q.score * q.cells - p.score * p.cells).slice(0, 8);
  return { regions: sorted, flaggedFraction };
}

/** Full pipeline on two same-sized grayscale arrays. */
export function compareGray(grayIn, grayOut, w, h) {
  const a = boxBlur(grayIn, w, h);
  const bMatched = boxBlur(matchPhotometry(grayIn, grayOut), w, h);
  const shift = findShift(a, bMatched, w, h);
  const b = applyShift(bMatched, w, h, shift.dx, shift.dy);
  const margin = Math.max(Math.abs(shift.dx), Math.abs(shift.dy));
  const { grid, gw, gh, meanSSIM } = dissimilarityMap(a, b, w, h, margin);
  const { regions, flaggedFraction } = findRegions(grid, gw, gh, w, h, margin);
  // Too dark / blank, or most of the frame differs: that's a different view, not a scuff.
  const blank = meanStd(grayIn)[1] < 6 || meanStd(grayOut)[1] < 6;
  const misaligned = blank || meanSSIM < 0.3 || flaggedFraction > 0.35;
  return {
    similarity: +meanSSIM.toFixed(3),
    shift: { dx: shift.dx, dy: shift.dy },
    misaligned,
    reason: blank ? 'blank' : misaligned ? 'different-view' : null,
    flaggedFraction: +flaggedFraction.toFixed(3),
    regions: misaligned ? [] : regions,
    grid, gw, gh,
  };
}

// ---------- browser helpers ----------

function grayFromImage(img, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return toGray(ctx.getImageData(0, 0, w, h).data, w, h);
}

/** Compare two HTMLImageElements. Working size follows the move-in photo's aspect ratio. */
export function compareImages(imgIn, imgOut) {
  const w = WORK_W;
  const h = Math.round((imgIn.naturalHeight / imgIn.naturalWidth) * w);
  const result = compareGray(grayFromImage(imgIn, w, h), grayFromImage(imgOut, w, h), w, h);
  const outAspect = imgOut.naturalWidth / imgOut.naturalHeight;
  const inAspect = imgIn.naturalWidth / imgIn.naturalHeight;
  result.aspectMismatch = Math.abs(outAspect - inAspect) > 0.05;
  if (result.aspectMismatch) { result.misaligned = true; result.regions = []; }
  return result;
}

/** Draws the move-out image with numbered boxes around flagged regions. Returns a canvas. */
export function renderOverlay(imgOut, regions, maxW = 1000) {
  const scale = Math.min(1, maxW / imgOut.naturalWidth);
  const w = Math.round(imgOut.naturalWidth * scale);
  const h = Math.round(imgOut.naturalHeight * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(imgOut, 0, 0, w, h);
  const lw = Math.max(3, Math.round(w / 200));
  regions.forEach((r, i) => {
    const x = r.x * w, y = r.y * h, rw = r.w * w, rh = r.h * h;
    ctx.lineWidth = lw;
    ctx.strokeStyle = '#ff3b30';
    ctx.strokeRect(x, y, rw, rh);
    const label = String(i + 1);
    const fs = Math.max(16, Math.round(w / 32));
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + fs * 0.6;
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(x, Math.max(0, y - fs * 1.2), tw, fs * 1.2);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + fs * 0.3, Math.max(fs, y - fs * 0.25));
  });
  return c;
}
