import * as THREE from 'three';
import { basic } from './ps1.js';
import { rng } from './textures.js';

// The vault over the sanctum: a low dome of dark rock, split by cracks that
// show daylight. Every shaft of light in the ruins falls through one of them,
// so the place reads as a temple whose roof gave way, not a cave.
//
// The dome is one mesh with one canvas texture, mapped from above (u, v come
// from world x, z), so a crack is drawn exactly where a beam meets the rock.
// It ignores fog: the rock is painted dark already, and the sky must stay
// bright however far away it is.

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
  const px = (x, z) => [((x - center.x) / R * 0.5 + 0.5) * S, (1 - ((z - center.z) / R * 0.5 + 0.5)) * S];
  const m2px = S / (2 * R);

  // ---- rock: near-black, blotched, falling away to nothing at the rim -------
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx = x / S - 0.5, ny = y / S - 0.5;
      const r = Math.hypot(nx, ny) * 2;
      const blotch = Math.sin(x * 0.031 + Math.sin(y * 0.017) * 3) * Math.cos(y * 0.027 + Math.sin(x * 0.013) * 2);
      let v = 20 + blotch * 7 + (rand() - 0.5) * 10;
      v *= 1 - THREE.MathUtils.smoothstep(r, 0.55, 0.95);
      const k = (y * S + x) * 4;
      img.data[k] = v * 1.05; img.data[k + 1] = v; img.data[k + 2] = v * 0.92; img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // a jagged polyline between two points
  const jag = (ax, ay, bx, by, step, amp) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / step));
    const pts = [[ax, ay]];
    const nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1;
    for (let i = 1; i < n; i++) {
      const t = i / n, o = (rand() - 0.5) * amp;
      pts.push([ax + (bx - ax) * t + (nx / nl) * o, ay + (by - ay) * t + (ny / nl) * o]);
    }
    pts.push([bx, by]);
    return pts;
  };
  const strokePts = (pts) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };

  // ---- hairline cracks linking the openings, with daylight leaking through --
  const centres = openings.map((o) => px(o.at.x, o.at.z));
  const links = [];
  centres.forEach((a, i) => {
    // each opening joins its two nearest neighbours
    const near = centres.map((b, j) => [j, Math.hypot(b[0] - a[0], b[1] - a[1])]).filter(([j]) => j !== i).sort((p, q) => p[1] - q[1]).slice(0, 2);
    for (const [j] of near) if (!links.some(([p, q]) => (p === j && q === i))) links.push([i, j]);
  });
  // and a few strays running off into the dark
  for (let k = 0; k < 14; k++) {
    const i = Math.floor(rand() * centres.length);
    const a = rand() * Math.PI * 2, d = 60 + rand() * 160;
    links.push([i, [centres[i][0] + Math.cos(a) * d, centres[i][1] + Math.sin(a) * d]]);
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [i, j] of links) {
    const a = centres[i];
    const b = Array.isArray(j) ? j : centres[j];
    const pts = jag(a[0], a[1], b[0], b[1], 9, 9);
    g.strokeStyle = 'rgba(0,0,0,0.9)'; // the broken edge
    g.lineWidth = 5;
    strokePts(pts);
    g.strokeStyle = 'rgba(150,180,205,0.55)'; // a thread of sky
    g.lineWidth = 1.4;
    strokePts(pts);
  }

  // ---- the openings themselves -------------------------------------------------
  openings.forEach((o, i) => {
    const [cx, cy] = centres[i];
    const base = Math.max(7, o.size * m2px);
    const ang = rand() * Math.PI;
    // a split in the stone: long and narrow, its edge broken at two scales
    const N = 30;
    const ph1 = rand() * 6, ph2 = rand() * 6;
    const shape = [];
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2;
      const rough = 0.75 + Math.sin(a * 3 + ph1) * 0.18 + Math.sin(a * 7 + ph2) * 0.1 + (rand() - 0.5) * 0.35;
      const ex = Math.cos(a) * base * 1.9 * rough, ey = Math.sin(a) * base * 0.55 * rough;
      shape.push([cx + ex * Math.cos(ang) - ey * Math.sin(ang), cy + ex * Math.sin(ang) + ey * Math.cos(ang)]);
    }
    const path = () => { g.beginPath(); shape.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    // a dark broken lip, then the lit inner edge, then the sky itself
    path();
    g.strokeStyle = '#000';
    g.lineWidth = 6;
    g.stroke();
    const sky = g.createRadialGradient(cx, cy, 0, cx, cy, base * 1.9);
    if (o.sun) {
      sky.addColorStop(0, '#ffffff');
      sky.addColorStop(0.3, '#fff6dc');
      sky.addColorStop(0.65, '#e6f1fb');
      sky.addColorStop(1, '#a9cdee');
    } else {
      const k = 0.8 + o.strength * 0.2;
      sky.addColorStop(0, `rgb(${250 * k | 0},${252 * k | 0},${255 * k | 0})`);
      sky.addColorStop(0.55, `rgb(${215 * k | 0},${232 * k | 0},${248 * k | 0})`);
      sky.addColorStop(1, `rgb(${150 * k | 0},${190 * k | 0},${230 * k | 0})`);
    }
    path();
    g.fillStyle = sky;
    g.fill();
    path();
    g.strokeStyle = 'rgba(214,190,150,0.8)'; // sunlit broken stone at the rim
    g.lineWidth = 2;
    g.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  // ---- the dome --------------------------------------------------------------
  const geo = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k) * R, z = p.getZ(k) * R;
    // lumpy rock, but never so lumpy that a crack moves off its beam
    const lump = (Math.sin(x * 0.7 + z * 0.3) * Math.cos(z * 0.55 - x * 0.2)) * 0.35;
    p.setXYZ(k, x, Math.max(0, p.getY(k) * PEAK + lump), z);
    uv.setXY(k, x / R * 0.5 + 0.5, z / R * 0.5 + 0.5);
  }
  geo.computeVertexNormals();
  const dome = new THREE.Mesh(geo, basic({ map: tex, side: THREE.BackSide, fog: false }));
  dome.position.set(center.x, 0, center.z);
  scene.add(dome);

  // a soft halo of daylight under each opening, so they glow through the dither
  const halo = haloTexture();
  const halos = openings.map((o) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, color: o.sun ? 0xfff0d0 : 0xcfe6ff, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, opacity: (o.sun ? 0.55 : 0.3) * (0.6 + o.strength * 0.4),
    }));
    sp.position.copy(o.at).y -= 0.4;
    sp.scale.setScalar(o.size * (o.sun ? 4.5 : 3.2));
    scene.add(sp);
    return sp;
  });

  const base = halos.map((h) => h.material.opacity);
  return {
    dome,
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
