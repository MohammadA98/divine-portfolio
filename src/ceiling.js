import * as THREE from 'three';
import { basic, lambert } from './ps1.js';
import { rng } from './textures.js';

// The vault over the sanctum: a Roman dome of pale travertine, coffered in
// rings of recessed panels that shrink toward an oculus at the crown. Parts of
// it have fallen in. At each break the thin coffer floors went first, then the
// rough concrete core; through the holes is open sky, and every shaft of light
// in the ruins falls through one of them.
//
// The vault is one mesh with one canvas texture, mapped from above (u, v come
// from world x, z), so a hole is cut exactly where a beam meets the stone.
// Holes are transparent texels (alpha-tested); a bright sky dome sits behind.

const R = 30; // footprint radius
export const PEAK = 12.5; // height at the crown
const OCULUS = 1.8; // radius of the round opening at the crown, metres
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

// openings: [{ at: Vector3 on the dome, size: metres, strength: 0..1, sun?: bool, oculus?: bool }]
export function buildCeiling(scene, { center, openings, seed = 9 }) {
  const rand = rng(seed);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const m2px = S / (2 * R);
  const px = (x, z) => [((x - center.x) / R * 0.5 + 0.5) * S, (1 - ((z - center.z) / R * 0.5 + 0.5)) * S];

  // ---- the holes ---------------------------------------------------------------
  // Broken holes have a ragged outline at three scales; the oculus at the
  // crown is a clean circle, as built.
  const holes = openings.map((o) => {
    const [cx, cy] = px(o.at.x, o.at.z);
    return {
      cx, cy, sun: !!o.sun, oculus: !!o.oculus,
      r: o.oculus ? OCULUS * m2px : Math.max(10, o.size * m2px * 1.4),
      ph1: rand() * 6, ph2: rand() * 6, ph3: rand() * 6, stretch: 0.75 + rand() * 0.5, ang: rand() * Math.PI,
    };
  });
  // how far out from a hole's centre a point is, in units of its edge: < 1 is open sky
  const holeDepth = (h, x, y) => {
    const dx = x - h.cx, dy = y - h.cy;
    if (h.oculus) return Math.hypot(dx, dy) / h.r;
    const lx = (dx * Math.cos(h.ang) + dy * Math.sin(h.ang)) / h.stretch;
    const ly = -dx * Math.sin(h.ang) + dy * Math.cos(h.ang);
    const a = Math.atan2(ly, lx);
    const edge = h.r * (0.8 + Math.sin(a * 3 + h.ph1) * 0.15 + Math.sin(a * 7 + h.ph2) * 0.08 + Math.sin(a * 17 + h.ph3) * 0.04);
    return Math.hypot(lx, ly) / edge;
  };
  const nearestHole = (x, y) => {
    let best = 9, bh = null;
    for (const h of holes) {
      // cheap reject: nothing about a hole reaches past 3 r
      const dx = x - h.cx, dy = y - h.cy;
      if (dx * dx + dy * dy > h.r * h.r * 9) continue;
      const d = holeDepth(h, x, y);
      if (d < best) { best = d; bh = h; }
    }
    return [best, bh];
  };

  // ---- coffers, as in a Roman dome ------------------------------------------------
  // Rings of recessed square panels between ribs. Every ring has the same
  // number of coffers, so they shrink toward the crown. Ring edges are spaced
  // by distance along the curved surface, so the coffers come out square.
  const N = 28;
  const arc = (r) => { // distance along the dome from the crown to planar radius r
    let len = 0, prevY = PEAK, prevR = 0;
    for (let k = 1; k <= 40; k++) {
      const rr = (r * k) / 40, y = PEAK * Math.sqrt(Math.max(0, 1 - (rr / R) ** 2));
      len += Math.hypot(rr - prevR, y - prevY); prevR = rr; prevY = y;
    }
    return len;
  };
  const rings = [OCULUS + 0.9];
  while (rings[rings.length - 1] < R * 0.92) {
    const r0 = rings[rings.length - 1];
    const want = (2 * Math.PI * r0) / N * 1.05; // a coffer's width at this ring
    let r1 = r0 + 0.1;
    while (r1 < R && arc(r1) - arc(r0) < want) r1 += 0.05;
    rings.push(r1);
  }
  const RIB = 0.13; // rib width, as a fraction of a cell

  const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
  const img = g.createImageData(S, S);
  const d = img.data;
  const open = new Uint8Array(S * S);
  const half = S / 2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const rm = Math.hypot(x - half, y - half) / m2px; // metres from the crown, in plan
      const [dh, hole] = nearestHole(x, y);
      if (dh < 1) { open[y * S + x] = 1; d[k + 3] = 0; continue; }
      // travertine, stained by centuries of water
      const stain = Math.sin(x * 0.021 + Math.sin(y * 0.013) * 2.5) * Math.cos(y * 0.017 - x * 0.006);
      let v = 182 + stain * 14 + (hash(x, y) - 0.5) * 20;
      let warm = 1;
      let face = 'rib';
      if (rm < OCULUS + 0.9) {
        // the bronze-edged ring around the oculus
        const t = (rm - OCULUS) / 0.9;
        v *= t < 0.15 ? 0.55 : t < 0.35 ? 1.12 : t < 0.5 ? 0.8 : t < 0.8 ? 1.05 : 0.85;
        if (t < 0.15) warm = 1.15;
      } else {
        let ri = 0;
        while (ri < rings.length - 1 && rings[ri + 1] < rm) ri++;
        if (ri < rings.length - 1) {
          const fr = (rm - rings[ri]) / (rings[ri + 1] - rings[ri]);
          const th = (Math.atan2(y - half, x - half) / (Math.PI * 2) + 1) * N;
          const fa = th - Math.floor(th);
          const inR = Math.min(fr, 1 - fr), inA = Math.min(fa, 1 - fa);
          if (inR > RIB / 2 && inA > RIB / 2) {
            // inside a coffer: three stepped frames down to the floor
            const e = Math.min(inR, inA) - RIB / 2;
            const step = e < 0.07 ? 0 : e < 0.14 ? 1 : 2;
            const radial = inR < inA; // nearest edge runs around the ring
            if (step === 2) { v *= 0.72; face = 'floor'; }
            else if (radial) v *= fr < 0.5 ? 1.08 - step * 0.1 : 0.62 - step * 0.06; // crown side lit, rim side shadowed
            else v *= 0.85 - step * 0.08;
            if (face !== 'floor') face = 'step';
          }
        }
      }
      // broken edges: the thin coffer floors fell first, then the rough concrete
      // core of the vault shows in a band around each break
      if (hole && !hole.oculus) {
        if (face === 'floor' && dh < 1.3) { open[y * S + x] = 1; d[k + 3] = 0; continue; }
        if (dh < 1.16) {
          const pebble = hash(x * 3, y * 7);
          v = pebble > 0.86 ? 150 : 92 + pebble * 40;
          warm = 0.92;
        }
      }
      // daylight spilling onto the stone around each opening
      if (hole) v *= 1 + 0.8 * Math.max(0, 1 - (dh - 1) / 1.5) * (hole.sun ? 1.3 : 1);
      // the far reaches of the vault fall into darkness
      v *= 1 - THREE.MathUtils.smoothstep(rm / R, 0.62, 0.97);
      d[k] = Math.min(255, v * 1.02 * warm); d[k + 1] = Math.min(255, v * 0.97); d[k + 2] = Math.min(255, v * 0.88 / warm); d[k + 3] = 255;
    }
  }
  // a dark lip on every break: the thickness of the vault, in shadow
  for (const h of holes) {
    const x0 = Math.max(2, Math.floor(h.cx - h.r * 2)), x1 = Math.min(S - 3, Math.ceil(h.cx + h.r * 2));
    const y0 = Math.max(2, Math.floor(h.cy - h.r * 2)), y1 = Math.min(S - 3, Math.ceil(h.cy + h.r * 2));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * S + x;
      if (open[i]) continue;
      let near = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (open[i + dy * S + dx]) near = Math.max(near, 3 - Math.max(Math.abs(dx), Math.abs(dy)));
      if (!near) continue;
      const f = near === 2 ? 0.35 : near === 1 ? 0.6 : 0.2;
      d[i * 4] *= f; d[i * 4 + 1] *= f; d[i * 4 + 2] *= f;
    }
  }
  g.putImageData(img, 0, 0);

  // ---- cracks running out from the breaks ------------------------------------------
  g.globalCompositeOperation = 'source-atop'; // never paint into the holes
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(40,34,28,0.8)';
  for (const h of holes) {
    if (h.oculus) continue;
    const n = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      let a = rand() * Math.PI * 2;
      let x = h.cx + Math.cos(a) * h.r, y = h.cy + Math.sin(a) * h.r;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(x, y);
      const len = 4 + Math.floor(rand() * 7);
      for (let j = 0; j < len; j++) {
        a += (rand() - 0.5) * 0.9;
        x += Math.cos(a) * 6; y += Math.sin(a) * 6;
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
