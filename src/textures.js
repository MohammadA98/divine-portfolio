import * as THREE from 'three';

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

// Glyph on a dark slab, used for the floating tablets above each pillar.
export function glyphTexture(glyph, label, color = '#39ff8a', carved = false) {
  const [c, g] = canvas(64, 80);
  if (!carved) {
    g.fillStyle = '#0a0a0a';
    g.fillRect(0, 0, 64, 80);
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.strokeRect(3, 3, 58, 74);
  }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '30px serif';
  g.fillText(glyph, 32, 32);
  g.font = 'bold 9px monospace';
  g.fillText(label.toUpperCase().slice(0, 11), 32, 66);
  const t = toTexture(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
