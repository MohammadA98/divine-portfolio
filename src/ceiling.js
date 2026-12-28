import * as THREE from 'three';
import { basic, lambert } from './ps1.js';
import { rng } from './textures.js';

// The vault over the sanctum: a low dome laid in courses of the same grey
// stone as the shrine and the pillars. Where the roof gave way, whole blocks
// have fallen out and their neighbours are broken off along jagged lines;
// through the holes is open sky. Every shaft of light in the ruins falls
// through one of them.
//
// The vault is one mesh with one canvas texture, mapped from above (u, v come
// from world x, z), so a hole is cut exactly where a beam meets the stone.
// Holes are transparent texels (alpha-tested); a bright sky dome sits behind.

const R = 30; // footprint radius
const PEAK = 12.5; // height at the centre
const S = 1024; // texture size

export function domeHeight(x, z, center) {
  const r = Math.hypot(x - center.x, z - center.z) / R;
  return r >= 1 ? 0 : PEAK * Math.sqrt(1 - r * r);
}

// Walk up a ray until it pierces the dome; returns the distance along it.
export function hitDome(from, dir, center) {
  let lo = 0, hi = 60;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    const p = from.clone().addScaledVector(dir, mid);
    if (p.y < domeHeight(p.x, p.z, center)) lo = mid; else hi = mid;
  }
  return hi;
}

// openings: [{ at: Vector3 on the dome, size: metres, strength: 0..1, sun?: bool }]
export function buildCeiling(scene, { center, openings, seed = 9 }) {
  const rand = rng(seed);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const m2px = S / (2 * R);
  const px = (x, z) => [((x - center.x) / R * 0.5 + 0.5) * S, (1 - ((z - center.z) / R * 0.5 + 0.5)) * S];

  // ---- the holes: an irregular outline around each opening, in pixels --------
  const holes = openings.map((o) => {
    const [cx, cy] = px(o.at.x, o.at.z);
    return { cx, cy, sun: !!o.sun, r: Math.max(9, o.size * m2px * 1.15), ph1: rand() * 6, ph2: rand() * 6, stretch: 0.75 + rand() * 0.5, ang: rand() * Math.PI };
  });
  // how far inside a hole's outline a point is: < 1 means inside
  const holeDepth = (h, x, y) => {
    const dx = x - h.cx, dy = y - h.cy;
    const lx = (dx * Math.cos(h.ang) + dy * Math.sin(h.ang)) / h.stretch;
    const ly = -dx * Math.sin(h.ang) + dy * Math.cos(h.ang);
    const a = Math.atan2(ly, lx);
    const edge = h.r * (0.82 + Math.sin(a * 3 + h.ph1) * 0.16 + Math.sin(a * 7 + h.ph2) * 0.08);
    return Math.hypot(lx, ly) / edge;
  };
  const nearestHole = (x, y) => {
    let best = 9, bh = null;
    for (const h of holes) {
      // cheap reject: holes are at most ~1.3 r across, and the light spill
      // reaches 2.4 r, so anything further is simply stone
      const dx = x - h.cx, dy = y - h.cy;
      if (dx * dx + dy * dy > h.r * h.r * 9) continue;
      const d = holeDepth(h, x, y);
      if (d < best) { best = d; bh = h; }
    }
    return [best, bh];
  };

  // ---- courses of ashlar, the same stone as the sanctum ---------------------------
  const BH = 8; // course height in px (about half a metre)
  const BW = 17; // block length
  const rowShift = Array.from({ length: Math.ceil(S / BH) + 1 }, () => Math.floor(rand() * BW));
  const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
  const img = g.createImageData(S, S);
  const d = img.data;
  const open = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) {
    const row = Math.floor(y / BH);
    const yIn = y - row * BH;
    for (let x = 0; x < S; x++) {
      const xs = x + rowShift[row];
      const col = Math.floor(xs / BW);
      const xIn = xs - col * BW;
      // a block falls out whole if its centre is inside a hole; the blocks
      // around it break off where the outline cuts through them
      const bcx = col * BW + BW / 2 - rowShift[row], bcy = row * BH + BH / 2;
      const [dBlock] = nearestHole(bcx, bcy);
      const [dPix, hole] = nearestHole(x, y);
      const k = (y * S + x) * 4;
      if (dBlock < 1 || dPix < 0.78) { open[y * S + x] = 1; d[k + 3] = 0; continue; }
      const id = hash(col, row);
      let v = 112 + id * 70 + (hash(x, y) - 0.5) * 26;
      // mortar, with a lit upper lip and a shadowed lower edge on each course
      if (xIn === 0 || yIn === 0) v = 40;
      else if (yIn === 1) v *= 1.12;
      else if (yIn === BH - 1) v *= 0.72;
      // daylight spills onto the stone around each hole
      if (hole) v *= 1 + 0.9 * Math.max(0, 1 - (dPix - 0.78) / 1.6) * (hole.sun ? 1.3 : 1);
      // the far edges of the vault fall into darkness
      const rr = Math.hypot(x / S - 0.5, y / S - 0.5) * 2;
      v *= 1 - THREE.MathUtils.smoothstep(rr, 0.6, 0.97);
      d[k] = Math.min(255, v); d[k + 1] = Math.min(255, v * 0.98); d[k + 2] = Math.min(255, v * 0.93); d[k + 3] = 255;
    }
  }
  // a dark broken edge around every hole: the thickness of the vault in shadow
  for (const h of holes) {
    const x0 = Math.max(1, Math.floor(h.cx - h.r * 2.2)), x1 = Math.min(S - 2, Math.ceil(h.cx + h.r * 2.2));
    const y0 = Math.max(1, Math.floor(h.cy - h.r * 2.2)), y1 = Math.min(S - 2, Math.ceil(h.cy + h.r * 2.2));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * S + x;
      if (open[i]) continue;
      let near = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (open[i + dy * S + dx]) near = Math.max(near, 3 - Math.max(Math.abs(dx), Math.abs(dy)));
      if (!near) continue;
      const f = near === 2 ? 0.35 : near === 1 ? 0.65 : 0.2;
      d[i * 4] *= f; d[i * 4 + 1] *= f; d[i * 4 + 2] *= f;
    }
  }
  g.putImageData(img, 0, 0);

  // ---- cracks running out from the holes through the stone ------------------------
  g.globalCompositeOperation = 'source-atop'; // never paint into the holes
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(20,18,16,0.85)';
  for (const h of holes) {
    const n = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      let a = rand() * Math.PI * 2;
      let x = h.cx + Math.cos(a) * h.r * 0.8, y = h.cy + Math.sin(a) * h.r * 0.8;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x, y);
      const len = 4 + Math.floor(rand() * 6);
      for (let j = 0; j < len; j++) {
        a += (rand() - 0.5) * 0.9;
        x += Math.cos(a) * 7; y += Math.sin(a) * 7;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  g.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  // ---- the vault ------------------------------------------------------------------
  const geo = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k) * R, z = p.getZ(k) * R;
    // a gently uneven vault, never so uneven that a hole moves off its beam
    const sag = Math.sin(x * 0.7 + z * 0.3) * Math.cos(z * 0.55 - x * 0.2) * 0.15;
    p.setXYZ(k, x, Math.max(0, p.getY(k) * PEAK + sag), z);
    uv.setXY(k, x / R * 0.5 + 0.5, z / R * 0.5 + 0.5);
  }
  geo.computeVertexNormals();
  // lit faintly by the scene, mostly by the daylight baked around the holes;
  // fog darkens the far reaches so it still feels enclosed
  const vault = new THREE.Mesh(geo, lambert({
    map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42,
    alphaTest: 0.5, side: THREE.BackSide,
  }));
  vault.position.set(center.x, 0, center.z);
  scene.add(vault);

  // ---- the sky beyond: pale blue, white toward the sun ------------------------------
  const sunDir = openings.find((o) => o.sun)?.at.clone().sub(new THREE.Vector3(center.x, 0, center.z)).normalize() || new THREE.Vector3(0, 1, 0);
  const skyGeo = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const sp = skyGeo.attributes.position;
  const col = new Float32Array(sp.count * 3);
  const dir = new THREE.Vector3();
  const blue = new THREE.Color(0x9cc6ec), white = new THREE.Color(0xfffbef), cc = new THREE.Color();
  for (let k = 0; k < sp.count; k++) {
    dir.set(sp.getX(k), sp.getY(k), sp.getZ(k)).normalize();
    cc.copy(blue).lerp(white, THREE.MathUtils.smoothstep(dir.dot(sunDir), 0.55, 0.97) * 0.9 + 0.1);
    col.set([cc.r, cc.g, cc.b], k * 3);
    sp.setXYZ(k, sp.getX(k) * R * 1.12, sp.getY(k) * (PEAK + 6), sp.getZ(k) * R * 1.12);
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sky = new THREE.Mesh(skyGeo, basic({ vertexColors: true, side: THREE.BackSide, fog: false }));
  sky.position.copy(vault.position);
  scene.add(sky);

  // a soft halo of daylight under each hole, so they glow through the dither
  const halo = haloTexture();
  const halos = openings.map((o) => {
    const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, color: o.sun ? 0xfff0d0 : 0xdcecff, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, opacity: (o.sun ? 0.4 : 0.22) * (0.6 + o.strength * 0.4),
    }));
    sp2.position.copy(o.at).y -= 0.6;
    sp2.scale.setScalar(o.size * (o.sun ? 4 : 3));
    scene.add(sp2);
    return sp2;
  });

  const base = halos.map((h) => h.material.opacity);
  return {
    vault,
    update(t) {
      // drifting cloud over the sky beyond, in step with the beams' flicker
      halos.forEach((h, i) => (h.material.opacity = base[i] * (1 + Math.sin(t * 0.7 + i * 1.7) * 0.15)));
    },
  };
}

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
