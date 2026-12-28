import * as THREE from 'three';
import { drawIcon } from './icons.js';

// Small seeded PRNG so the world looks the same on every visit.
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Value noise on a grid, summed over octaves; tiles seamlessly.
function noiseField(w, h, rand, octaves = 4) {
  const out = new Float32Array(w * h);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cell = Math.max(2, (w >> (o + 1)));
    const gw = Math.ceil(w / cell);
    const gh = Math.ceil(h / cell);
    const grid = Array.from({ length: gw * gh }, rand);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const gx = x / cell;
        const gy = y / cell;
        const x0 = Math.floor(gx) % gw;
        const y0 = Math.floor(gy) % gh;
        const x1 = (x0 + 1) % gw;
        const y1 = (y0 + 1) % gh;
        const fx = gx - Math.floor(gx);
        const fy = gy - Math.floor(gy);
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const a = grid[y0 * gw + x0];
        const b = grid[y0 * gw + x1];
        const c = grid[y1 * gw + x0];
        const d = grid[y1 * gw + x1];
        out[y * w + x] += amp * ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function paint(w, h, seed, fn) {
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  const rand = rng(seed);
  const n = noiseField(w, h, rand);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const [r, gg, b] = fn(x, y, n[i], rand);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = gg;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return [c, g];
}

export function stoneTexture(seed = 7, repeat = 1) {
  const [c] = paint(64, 64, seed, (x, y, n, r) => {
    let v = 70 + n * 120 + (r() - 0.5) * 22;
    // cracks
    if (Math.abs(n - 0.52) < 0.012) v *= 0.45;
    v = Math.max(0, Math.min(255, v));
    return [v, v * 0.98, v * 0.94];
  });
  return toTexture(c, repeat);
}

export function sandTexture(seed = 3, repeat = 8) {
  const [c] = paint(64, 64, seed, (x, y, n, r) => {
    let v = 150 + n * 70 + (r() - 0.5) * 40;
    if (r() < 0.02) v -= 60; // pebbles
    v = Math.max(0, Math.min(255, v));
    return [v, v * 0.97, v * 0.92];
  });
  return toTexture(c, repeat);
}

export function columnTexture(seed = 11) {
  // vertical fluting baked as light/dark stripes over stone
  const [c] = paint(64, 128, seed, (x, y, n, r) => {
    const flute = 0.65 + 0.35 * Math.cos((x / 64) * Math.PI * 2 * 8);
    let v = (90 + n * 110) * flute + (r() - 0.5) * 18;
    if (Math.abs(n - 0.5) < 0.01) v *= 0.5;
    v = Math.max(0, Math.min(255, v));
    return [v, v * 0.98, v * 0.94];
  });
  const t = toTexture(c, 1);
  t.repeat.set(1, 1);
  return t;
}

export function robeTexture(seed = 5) {
  // pale cloth with long vertical folds
  const [c] = paint(64, 64, seed, (x, y, n, r) => {
    const fold = 0.84 + 0.16 * Math.sin((x / 64) * Math.PI * 2 * 5 + n * 4);
    let v = (200 + n * 40) * fold + (r() - 0.5) * 10;
    v = Math.max(0, Math.min(255, v));
    return [v, v * 0.99, v * 0.96];
  });
  return toTexture(c, 1);
}

export function metalTexture(seed = 13) {
  const [c] = paint(32, 32, seed, (x, y, n, r) => {
    let v = 25 + n * 45 + (r() - 0.5) * 10;
    if (y % 8 === 0) v += 25;
    return [v, v, v * 1.05];
  });
  return toTexture(c, 1);
}

// A canvas the terminal writes to every frame it changes.
export class ScreenTexture {
  constructor(w = 96, h = 128) {
    [this.canvas, this.g] = canvas(w, h);
    this.w = w;
    this.h = h;
    this.texture = toTexture(this.canvas, 1);
    this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.lines = [];
    this.awake = false;
    const rand = rng(99);
    // Scripture-like dense text, as in the wallpaper
    for (let i = 0; i < 40; i++) {
      let s = '';
      const len = 10 + Math.floor(rand() * 12);
      for (let j = 0; j < len; j++) s += rand() < 0.18 ? ' ' : String.fromCharCode(0x2d + Math.floor(rand() * 50));
      this.lines.push(s);
    }
    this.scroll = 0;
  }

  setAlarm(on) { this.alarm = on; }

  draw(time) {
    const { g, w, h } = this;
    if (this.alarm) {
      // the screen screams: pulsing red with a command to the viewer
      const pulse = 0.5 + 0.5 * Math.sin(time * 8);
      g.fillStyle = `rgb(${Math.round(90 + pulse * 140)},0,0)`;
      g.fillRect(0, 0, w, h);
      g.fillStyle = pulse > 0.5 ? '#ffffff' : '#ff9a9a';
      g.textAlign = 'center';
      g.font = 'bold 13px monospace';
      g.fillText('FOCUS', w / 2, h / 2 - 22);
      g.font = 'bold 9px monospace';
      g.fillText('TOUCH THE', w / 2, h / 2);
      g.fillText('TERMINAL', w / 2, h / 2 + 12);
      g.textAlign = 'start';
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1);
      this.texture.needsUpdate = true;
      return;
    }
    g.fillStyle = this.awake ? '#04140a' : '#0d0d0d';
    g.fillRect(0, 0, w, h);
    g.font = '6px monospace';
    g.textBaseline = 'top';
    const fg = this.awake ? '#39ff8a' : '#c8c8c8';
    this.scroll = (time * (this.awake ? 9 : 2.5)) % (this.lines.length * 7);
    for (let i = 0; i < 24; i++) {
      const idx = (Math.floor(this.scroll / 7) + i) % this.lines.length;
      const y = i * 7 - (this.scroll % 7) + 3;
      g.globalAlpha = 0.55 + 0.45 * Math.random() * 0.3 + 0.3;
      g.fillStyle = fg;
      g.fillText(this.lines[idx], 4, y);
    }
    g.globalAlpha = 1;
    // cursor
    if (Math.floor(time * 2) % 2 === 0) {
      g.fillStyle = fg;
      g.fillRect(4, h - 9, 4, 6);
    }
    // scanlines
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1);
    this.texture.needsUpdate = true;
  }

  setAwake(lines) {
    this.awake = true;
    this.lines = lines;
  }
}

// Icon on a dark slab, used for the floating tablets above each pillar.
// `icon` is an id from icons.js: a vector path, so phones can't swap it for emoji.
export function glyphTexture(icon, label, color = '#39ff8a', carved = false) {
  // drawn at 4x and filtered smoothly: these are read up close, at full resolution
  const W = 256, H = 320;
  const [c, g] = canvas(W, H);
  if (!carved) {
    g.fillStyle = '#0a0a0a';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.strokeRect(12, 12, W - 24, H - 24);
    g.globalAlpha = 0.35;
    g.lineWidth = 2;
    g.strokeRect(24, 24, W - 48, H - 48);
    g.globalAlpha = 1;
  }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = carved ? 0 : 14;
  g.strokeStyle = color;
  drawIcon(g, icon, W / 2, 130, 132, 8);
  g.shadowBlur = carved ? 0 : 6;
  g.font = 'bold 30px monospace';
  const name = label.toUpperCase();
  g.fillText(name.length > 13 ? name.slice(0, 12) + '…' : name, W / 2, 262);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------------------
// Ruins: marble, runes, light
// ---------------------------------------------------------------------------

// White marble with grey veins.
export function marbleTexture(seed = 31) {
  const [c] = paint(64, 64, seed, (x, y, n, r) => {
    const vein = Math.abs(Math.sin((x * 0.07 + y * 0.045 + n * 5.5) * Math.PI));
    let v = 222 + n * 26 + (r() - 0.5) * 8;
    if (vein < 0.07) v -= 70 * (1 - vein / 0.07);
    return [v, v - 2, v - 6];
  });
  return toTexture(c);
}

// Runes as strokes in a unit box (y up), so no runic font is needed.
// Forms that read as a cross or an X are deliberately left out.
const RUNES = [
  [[0.3, 0, 0.3, 1], [0.3, 0.6, 0.75, 0.85], [0.3, 0.85, 0.75, 1]], // fehu
  [[0.25, 0, 0.25, 1], [0.25, 1, 0.75, 0.7], [0.75, 0.7, 0.75, 0]], // uruz
  [[0.3, 0, 0.3, 1], [0.3, 0.72, 0.7, 0.5], [0.7, 0.5, 0.3, 0.28]], // thurisaz
  [[0.3, 0, 0.3, 1], [0.3, 1, 0.75, 0.75], [0.3, 0.75, 0.75, 0.5]], // ansuz
  [[0.3, 0, 0.3, 1], [0.3, 1, 0.7, 0.8], [0.7, 0.8, 0.3, 0.55], [0.3, 0.55, 0.75, 0]], // raido
  [[0.7, 1, 0.3, 0.5], [0.3, 0.5, 0.7, 0]], // kaunan
  [[0.3, 0, 0.3, 1], [0.3, 1, 0.7, 0.8], [0.7, 0.8, 0.3, 0.6]], // wunjo
  [[0.5, 0, 0.5, 1]], // isaz
  [[0.5, 0, 0.5, 1], [0.5, 1, 0.75, 0.8], [0.5, 0, 0.25, 0.2]], // eihwaz
  [[0.3, 0, 0.3, 1], [0.3, 1, 0.7, 0.75], [0.3, 0, 0.7, 0.25]], // perth
  [[0.5, 0, 0.5, 1], [0.5, 0.6, 0.2, 1], [0.5, 0.6, 0.8, 1]], // algiz
  [[0.25, 1, 0.25, 0.55], [0.25, 0.55, 0.75, 0.45], [0.75, 0.45, 0.75, 0]], // sowilo
  [[0.5, 0, 0.5, 1], [0.5, 1, 0.2, 0.7], [0.5, 1, 0.8, 0.7]], // tiwaz
  [[0.3, 0, 0.3, 1], [0.3, 1, 0.7, 0.75], [0.7, 0.75, 0.3, 0.5], [0.3, 0.5, 0.7, 0.25], [0.7, 0.25, 0.3, 0]], // berkanan
  [[0.25, 0, 0.25, 1], [0.75, 0, 0.75, 1], [0.25, 1, 0.5, 0.7], [0.5, 0.7, 0.75, 1]], // ehwaz
  [[0.35, 0, 0.35, 1], [0.35, 1, 0.7, 0.7]], // laguz
  [[0.5, 0.85, 0.78, 0.5], [0.78, 0.5, 0.5, 0.15], [0.5, 0.15, 0.22, 0.5], [0.22, 0.5, 0.5, 0.85]], // ingwaz
];

function drawRune(g, idx, cx, cy, size) {
  g.beginPath();
  for (const [x1, y1, x2, y2] of RUNES[idx % RUNES.length]) {
    g.moveTo(cx + (x1 - 0.5) * size, cy + (0.5 - y1) * size);
    g.lineTo(cx + (x2 - 0.5) * size, cy + (0.5 - y2) * size);
  }
  g.stroke();
}

// A sheet of glowing runes on black, for additive blending onto stone.
export function runeSheetTexture(seed = 3, color = '#39ff8a') {
  const [c, g] = canvas(128, 256);
  const rand = rng(seed);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 256);
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.lineCap = 'square';
  g.shadowColor = color;
  g.shadowBlur = 6;
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 3; col++) {
      if (rand() < 0.15) continue; // worn away
      drawRune(g, Math.floor(rand() * RUNES.length), 24 + col * 40, 22 + row * 35, 24);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The rune circle carved into the floor around the shrine.
export function runeCircleTexture(color = '#39ff8a') {
  const S = 512;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.lineWidth = 3;
  for (const r of [0.47, 0.4, 0.25]) {
    g.beginPath();
    g.arc(S / 2, S / 2, r * S, 0, Math.PI * 2);
    g.stroke();
  }
  const rand = rng(9);
  const n = 30;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.save();
    g.translate(S / 2 + Math.cos(a) * 0.435 * S, S / 2 + Math.sin(a) * 0.435 * S);
    g.rotate(a + Math.PI / 2);
    drawRune(g, Math.floor(rand() * RUNES.length), 0, 0, 26);
    g.restore();
  }
  // spokes between the inner rings
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(S / 2 + Math.cos(a) * 0.25 * S, S / 2 + Math.sin(a) * 0.25 * S);
    g.lineTo(S / 2 + Math.cos(a) * 0.4 * S, S / 2 + Math.sin(a) * 0.4 * S);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A shaft of light: soft across, fading toward the floor and into the sky.
export function beamTexture() {
  const W = 32, H = 128;
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1); // 0 at the top
    const along = Math.min(1, v * 6) * (0.35 + 0.65 * (1 - v)) + (v > 0.9 ? (v - 0.9) * 4 : 0);
    for (let x = 0; x < W; x++) {
      const u = (x / (W - 1)) * 2 - 1;
      const a = Math.exp(-u * u * 3.5) * along * 255;
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = a;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A soft round pool of light for the floor where a beam lands.
export function poolTexture() {
  const S = 64;
  const [c, g] = canvas(S, S);
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#6a6a6a');
  grad.addColorStop(1, '#000000');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
