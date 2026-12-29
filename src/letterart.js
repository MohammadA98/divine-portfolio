// ---------------------------------------------------------------------------
// The letter tablet, painted like the rest of the sanctum: at low resolution,
// in a handful of stone colours with a 4x4 Bayer dither, then scaled up with
// hard pixels. A stepped arch, a one-texel bevel, a green inlaid line, and a
// pixel Mem sigil. The seal stone is painted the same way.
// ---------------------------------------------------------------------------
import { rng } from './textures.js';
import { drawIcon } from './icons.js';

export const TEXEL = 3; // css px per texel

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const STONE = [[14, 15, 14], [22, 24, 22], [31, 34, 31], [42, 45, 41], [55, 58, 53]];
const GREEN = [57, 255, 138];
const GREEN_DIM = [31, 138, 76];
const EDGE = [6, 7, 6];

// value noise, smooth enough to read as stone once quantized
function noiseField(w, h, seed) {
  const rand = rng(seed);
  const layers = [[8, 0.55], [4, 0.3], [2, 0.15]].map(([cell, amp]) => {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
    const g = Float32Array.from({ length: gw * gh }, () => rand());
    return { cell, amp, gw, g };
  });
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (const { cell, amp, gw, g } of layers) {
      const fx = x / cell, fy = y / cell, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
      const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
      v += amp * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty);
    }
    out[y * w + x] = v;
  }
  return out;
}

// dither a 0..1 value onto the stone ramp
function stoneAt(v, x, y) {
  const s = Math.max(0, Math.min(STONE.length - 1.001, v * (STONE.length - 1)));
  const i = s | 0;
  return STONE[Math.min(STONE.length - 1, i + (s - i > BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0))];
}

// the Mem sigil as hard pixels: drawn as a vector, then thresholded
function sigilMask(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = '#fff';
  drawIcon(g, 'mem', size / 2, size / 2, size, 11);
  const d = g.getImageData(0, 0, size, size).data;
  const m = new Uint8Array(size * size);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  return m;
}

// Paint the tablet for a box of css size w x h into `canvas`.
export function paintTablet(canvas, cssW, cssH) {
  const w = Math.max(8, Math.round(cssW / TEXEL)), h = Math.max(8, Math.round(cssH / TEXEL));
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const img = g.createImageData(w, h);
  const px = img.data;
  const n = noiseField(w, h, 91);
  // stepped arch: the head is a half-ellipse, rounded to whole texels
  const archH = Math.min(h * 0.3, w * 0.26);
  const inside = (x, y) => {
    if (y >= archH) return true;
    const u = (x + 0.5 - w / 2) / (w / 2), v = (archH - y - 0.5) / archH;
    return u * u + v * v <= 1;
  };
  const sig = sigilMask(15);
  const sx = Math.round(w / 2 - 7.5), sy = 5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (!inside(x, y)) { px[o + 3] = 0; continue; }
    // distance to the silhouette, in texels, for the bevel and inlay
    let edge = 9;
    for (let k = 1; k <= 4 && edge === 9; k++) {
      if (!inside(x - k, y) || !inside(x + k, y) || !inside(x, y - k) || x + k >= w || x - k < 0 || y - k < 0 || y + k >= h) edge = k;
    }
    let col;
    // darker toward the foot, lighter under the arch
    const v = n[y * w + x] * 0.85 + (1 - y / h) * 0.25 - 0.1;
    col = stoneAt(v, x, y);
    if (edge === 1) col = EDGE;
    else if (edge === 2) {
      // bevel: lit from the top left
      const lit = !inside(x, y - 2) || x - 2 < 0 ? STONE[4] : y + 2 >= h || x + 2 >= w ? STONE[0] : STONE[3];
      col = lit;
    } else if (edge === 4) col = (x + y) & 1 ? GREEN_DIM : STONE[1]; // the inlaid line, dithered half-lit
    // the sigil
    const lx = x - sx, ly = y - sy;
    if (lx >= 0 && ly >= 0 && lx < 15 && ly < 15 && sig[ly * 15 + lx]) col = GREEN;
    px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// The seal stone: an octagonal pixel disc with Mem cut into it. `lit` paints it glowing.
export function sealImage(lit) {
  const S = 24;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const px = img.data;
  const n = noiseField(S, S, lit ? 5 : 5);
  const sig = sigilMask(14);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4;
    const dx = x + 0.5 - S / 2, dy = y + 0.5 - S / 2;
    const r = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) * 0.72);
    if (r > 11.5) continue;
    let col;
    if (r > 10.5) col = lit ? GREEN : GREEN_DIM;
    else if (r > 9.5) col = EDGE;
    else {
      col = stoneAt(n[y * S + x] * 0.7 + (dy < 0 ? 0.25 : 0.05) - (dx > 3 && dy > 3 ? 0.15 : 0), x, y);
      const lx = x - 5, ly = y - 5;
      if (lx >= 0 && ly >= 0 && lx < 14 && ly < 14 && sig[ly * 14 + lx]) col = lit ? GREEN : GREEN_DIM;
    }
    px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}
