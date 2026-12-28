import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lambert, basic } from './ps1.js';
import { buildJunk } from './junk.js';
import { buildCeiling, hitDome, PEAK } from './ceiling.js';
import { rng, marbleTexture, runeSheetTexture, runeCircleTexture, beamTexture, poolTexture } from './textures.js';

// The ancient place around the sanctum: a cracked marble floor half-swallowed
// by sand, a rune circle carved around the shrine, a ring of broken arches,
// fluted columns standing and fallen, quartz growing out of the floor,
// rune-carved monoliths, and shafts of light through the dark.
// Everything static is merged by material, so the whole ruin is a handful of
// draw calls.

const C = new THREE.Vector3(0, 0, -1.5);
const UP = new THREE.Vector3(-4, 8, 7).normalize(); // toward the key light
const at = (deg, r) => {
  const a = THREE.MathUtils.degToRad(deg);
  return new THREE.Vector3(Math.sin(a) * r, 0, C.z - Math.cos(a) * r);
};

// same dunes as the floor in world.js, so things sit on the sand
export function floorHeight(x, z) {
  const d = Math.hypot(x, z + 1.5);
  const dune = Math.sin(x * 0.4) * Math.cos(z * 0.33) * 0.12 + Math.sin(x * 1.3 + z) * 0.03;
  return d < 3 ? dune * 0.2 : dune;
}

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// Chip and weather a geometry. Displacement is a function of position, so
// vertices shared between faces move together and no cracks open.
function chip(geo, amt, seed = 0, topOnly = 0) {
  const p = geo.attributes.position;
  let maxY = -Infinity;
  for (let i = 0; i < p.count; i++) maxY = Math.max(maxY, p.getY(i));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const kx = Math.round(x * 1000), ky = Math.round(y * 1000), kz = Math.round(z * 1000);
    let a = amt;
    if (topOnly) a = y > maxY - topOnly ? amt : amt * 0.15;
    p.setXYZ(i,
      x + (hash3(kx + seed, ky, kz) - 0.5) * a,
      y + (hash3(kx, ky + seed, kz) - 0.5) * a * (topOnly && y > maxY - topOnly ? 3 : 1),
      z + (hash3(kx, ky, kz + seed) - 0.5) * a);
  }
  geo.computeVertexNormals();
  return geo;
}

// Normalise for merging: non-indexed, position/normal/uv only, transformed.
function prep(geo, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

function fluted(rTop, rBot, h, flutes = 16, rad = 40, hs = 3) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, rad, hs);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const th = Math.atan2(x, z);
    const k = 1 - 0.07 * (0.5 + 0.5 * Math.cos(th * flutes));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

const M = (pos, rot, scale) => new THREE.Matrix4().compose(
  pos, new THREE.Quaternion().setFromEuler(rot || new THREE.Euler()), scale || new THREE.Vector3(1, 1, 1));

export function buildRuins(scene, { avoid = [], lanes = [] }) {
  const rand = rng(2024);
  const marble = lambert({ map: marbleTexture(31), color: 0xf4f1ea, flatShading: true });
  const marbleDark = lambert({ map: marbleTexture(47), color: 0xb8b4ac, flatShading: true });
  const geos = { marble: [], dark: [], crystal: [], runes: [] };
  const anchors = { tops: [], feet: [] };
  const updaters = [];

  // keep clear of pillars, relics, the arm, and the lanes the camera flies along
  const segDist = (p, a, b) => {
    const ab = new THREE.Vector2(b.x - a.x, b.z - a.z);
    const ap = new THREE.Vector2(p.x - a.x, p.z - a.z);
    const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
    return ap.sub(ab.multiplyScalar(t)).length();
  };
  const clear = (p, r) =>
    avoid.every((a) => Math.hypot(p.x - a.x, p.z - a.z) > a.r + r) &&
    lanes.every(([a, b, w]) => segDist(p, a, b) > w + r);
  const place = (rMin, rMax, size, tries = 30, degMin = -180, degMax = 180) => {
    for (let k = 0; k < tries; k++) {
      const p = at(degMin + rand() * (degMax - degMin), rMin + rand() * (rMax - rMin));
      if (clear(p, size)) {
        avoid.push({ x: p.x, z: p.z, r: size });
        return p;
      }
    }
    return null;
  };

  // ---- marble floor, cracked and half buried ----------------------------------
  const tile = new THREE.BoxGeometry(1, 0.08, 1);
  for (let gx = -6; gx <= 6; gx++) {
    for (let gz = -6; gz <= 6; gz++) {
      const d = Math.hypot(gx, gz);
      if (d > 6.4 || rand() < 0.22 + d * 0.06) continue;
      const x = gx * 1.0 + (rand() - 0.5) * 0.05;
      const z = C.z + gz * 1.0 + (rand() - 0.5) * 0.05;
      if (x > -1.3 && x < 0.8 && z > -2.7 && z < -1.3) continue; // under the shrine
      const y = floorHeight(x, z) - 0.035 + rand() * 0.03;
      const s = 0.9 + rand() * 0.06;
      const rot = new THREE.Euler((rand() - 0.5) * 0.07, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.07);
      if (rand() < 0.2) {
        // cracked in two
        geos.marble.push(prep(tile, M(new THREE.Vector3(x - 0.24, y, z), rot, new THREE.Vector3(s * 0.48, 1, s))));
        geos.marble.push(prep(tile, M(new THREE.Vector3(x + 0.25, y - 0.02, z + 0.02), new THREE.Euler(rot.x, rot.y + 0.1, rot.z + 0.05), new THREE.Vector3(s * 0.46, 1, s * 0.96))));
      } else {
        geos.marble.push(prep(tile, M(new THREE.Vector3(x, y, z), rot, new THREE.Vector3(s, 1, s))));
      }
    }
  }

  // ---- rune circle carved around the shrine -------------------------------------
  const circleMat = basic({ map: runeCircleTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const circle = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), circleMat);
  circle.rotation.x = -Math.PI / 2;
  circle.position.set(C.x, 0.075, C.z);
  scene.add(circle);
  updaters.push((t) => {
    circleMat.opacity = 0.38 + Math.sin(t * 0.8) * 0.12;
    circle.rotation.z = t * 0.01;
  });

  // ---- a ring of broken arches -------------------------------------------------
  for (let deg = -150; deg <= 150; deg += 20) {
    if (rand() < 0.15) continue;
    const a = THREE.MathUtils.degToRad(deg);
    const r = 15.5 + (rand() - 0.5) * 1.2;
    const p = at(deg, r);
    const yaw = new THREE.Euler(0, -a, 0);
    const tan = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const H = 3.6 + rand() * 1.8;
    const span = 1.3;
    const collapsed = rand() < 0.3;
    const pier = chip(new THREE.BoxGeometry(0.8, H, 0.8, 1, 3, 1), 0.12, deg, collapsed ? 0.6 : 0);
    const pierL = p.clone().addScaledVector(tan, -span).setY(H / 2);
    geos.marble.push(prep(pier, M(pierL, yaw)));
    anchors.feet.push(pierL.clone().setY(0));
    if (collapsed) {
      // the other pier lies where it fell
      const fallen = p.clone().addScaledVector(tan, span + 0.4).add(new THREE.Vector3(0, 0.4, 0));
      geos.marble.push(prep(chip(new THREE.BoxGeometry(0.8, H * 0.6, 0.8, 1, 2, 1), 0.15, deg + 7), M(fallen, new THREE.Euler(Math.PI / 2 - 0.1, -a + 0.4, 0))));
      anchors.tops.push(pierL.clone().setY(H * 0.9));
      continue;
    }
    const pierR = p.clone().addScaledVector(tan, span).setY(H / 2);
    geos.marble.push(prep(pier, M(pierR, yaw)));
    anchors.feet.push(pierR.clone().setY(0));
    const arch = chip(new THREE.TorusGeometry(span, 0.34, 4, 10, Math.PI), 0.06, deg + 3);
    geos.marble.push(prep(arch, M(p.clone().setY(H), yaw)));
    if (rand() < 0.6) {
      const ent = chip(new THREE.BoxGeometry(span * 2 + 1.2, 0.45, 0.95, 3, 1, 1), 0.1, deg + 11);
      geos.dark.push(prep(ent, M(p.clone().setY(H + span + 0.35), yaw)));
      anchors.tops.push(p.clone().setY(H + span + 0.6));
    } else {
      anchors.tops.push(p.clone().setY(H + span));
    }
  }

  // ---- fluted columns, some whole, some snapped ----------------------------------
  for (let i = 0; i < 11; i++) {
    const p = place(11.5, 13.8, 1.0);
    if (!p) continue;
    const broken = rand() < 0.45;
    const H = broken ? 1.4 + rand() * 2.2 : 4.5 + rand() * 2.5;
    const y0 = floorHeight(p.x, p.z);
    geos.dark.push(prep(chip(new THREE.BoxGeometry(1.15, 0.3, 1.15), 0.06, i), M(p.clone().setY(y0 + 0.15))));
    const shaft = fluted(0.42, 0.47, H);
    if (broken) chip(shaft, 0.12, i + 50, 0.25);
    geos.marble.push(prep(shaft, M(p.clone().setY(y0 + 0.3 + H / 2))));
    anchors.feet.push(p.clone());
    if (!broken) {
      geos.marble.push(prep(new THREE.CylinderGeometry(0.62, 0.46, 0.28, 16), M(p.clone().setY(y0 + 0.3 + H + 0.14))));
      geos.dark.push(prep(chip(new THREE.BoxGeometry(1.35, 0.26, 1.35), 0.05, i + 9), M(p.clone().setY(y0 + 0.3 + H + 0.41))));
      anchors.tops.push(p.clone().setY(y0 + H + 0.6));
    } else {
      anchors.tops.push(p.clone().setY(y0 + H));
      // the drums that broke off, lying beside it
      const dir = rand() * Math.PI * 2;
      for (let k = 0; k < 2; k++) {
        const q = p.clone().add(new THREE.Vector3(Math.cos(dir) * (1.0 + k * 0.95), 0, Math.sin(dir) * (1.0 + k * 0.95)));
        geos.marble.push(prep(chip(fluted(0.42, 0.42, 0.85, 16, 24, 1), 0.05, i * 3 + k), M(q.setY(floorHeight(q.x, q.z) + 0.38), new THREE.Euler(0, -dir + (rand() - 0.5) * 0.3, Math.PI / 2))));
      }
    }
  }

  // ---- toppled columns: a line of drums across the sand ------------------------
  for (let i = 0; i < 6; i++) {
    const p = place(8.5, 12.5, 1.6);
    if (!p) continue;
    const dir = rand() * Math.PI * 2;
    const n = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k++) {
      const q = p.clone().add(new THREE.Vector3(Math.cos(dir) * (k - n / 2) * 0.92, 0, Math.sin(dir) * (k - n / 2) * 0.92));
      q.x += (rand() - 0.5) * 0.15;
      q.z += (rand() - 0.5) * 0.15;
      geos.marble.push(prep(chip(fluted(0.4, 0.4, 0.86, 16, 24, 1), 0.06, 300 + i * 9 + k), M(q.setY(floorHeight(q.x, q.z) + 0.34), new THREE.Euler(0, -dir + (rand() - 0.5) * 0.25, Math.PI / 2))));
    }
  }

  // ---- quartz growing out of the floor ---------------------------------------------
  const crystal = (() => {
    const body = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
    body.translate(0, 0.5, 0);
    const tip = new THREE.ConeGeometry(1, 1.7, 6, 1);
    tip.translate(0, 1.85, 0);
    return mergeGeometries([prep(body), prep(tip)]);
  })();
  const glowTex = poolTexture();
  for (let i = 0; i < 16; i++) {
    const far = i >= 6;
    const p = far ? place(8.5, 13.5, 0.9) : place(3.6, 6.4, 0.55);
    if (!p) continue;
    const n = 4 + Math.floor(rand() * 6);
    const big = far ? 0.7 + rand() * 0.9 : 0.25 + rand() * 0.3;
    const y0 = floorHeight(p.x, p.z) - 0.05;
    for (let k = 0; k < n; k++) {
      const h = big * (0.4 + rand() * 0.9) * (k === 0 ? 1.5 : 1);
      const w = h * (0.12 + rand() * 0.05);
      const off = k === 0 ? 0 : 0.1 + rand() * big * 0.35;
      const ang = rand() * Math.PI * 2;
      const pos = new THREE.Vector3(p.x + Math.cos(ang) * off, y0, p.z + Math.sin(ang) * off);
      const tilt = k === 0 ? 0.05 : 0.25 + rand() * 0.5;
      const e = new THREE.Euler(Math.sin(ang) * tilt, rand() * 3, -Math.cos(ang) * tilt);
      geos.crystal.push(prep(crystal, M(pos, e, new THREE.Vector3(w, h / 2.7, w))));
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xbfe0ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.set(p.x, y0 + big * 0.7, p.z);
    glow.scale.setScalar(big * 3.2);
    scene.add(glow);
    const ph = rand() * 6;
    updaters.push((t) => (glow.material.opacity = 0.25 + Math.sin(t * 0.9 + ph) * 0.1));
    anchors.feet.push(p.clone());
  }

  // ---- rune-carved monoliths ------------------------------------------------------
  const runeMats = [runeSheetTexture(3), runeSheetTexture(8)].map((map) =>
    basic({ map, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const runeGeos = [[], []];
  for (let i = 0; i < 9; i++) {
    const p = place(8.8, 12.8, 0.9);
    if (!p) continue;
    const H = 2.2 + rand() * 1.4;
    const W = 0.85 + rand() * 0.2;
    const y0 = floorHeight(p.x, p.z);
    const yaw = Math.atan2(C.x - p.x, C.z - p.z) + (rand() - 0.5) * 0.3;
    const lean = new THREE.Euler((rand() - 0.5) * 0.12, yaw, (rand() - 0.5) * 0.12);
    const m = M(p.clone().setY(y0 + H / 2 - 0.1), lean);
    geos.dark.push(prep(chip(new THREE.BoxGeometry(W, H, 0.42, 2, 4, 1), 0.09, 500 + i, 0.4), m));
    const face = new THREE.PlaneGeometry(W * 0.7, H * 0.78);
    face.translate(0, -H * 0.04, 0.222);
    runeGeos[i % 2].push(prep(face, m));
    anchors.tops.push(p.clone().setY(y0 + H - 0.2));
    anchors.feet.push(p.clone());
  }
  const runeMeshes = runeGeos.map((g, k) => {
    if (!g.length) return null;
    const mesh = new THREE.Mesh(mergeGeometries(g), runeMats[k]);
    scene.add(mesh);
    return mesh;
  });
  updaters.push((t) => runeMats.forEach((m, k) => (m.opacity = 0.55 + Math.sin(t * 1.1 + k * 2) * 0.25)));

  // ---- heaps of dead technology, still glowing -----------------------------------
  const junk = buildJunk(scene, { place, rand, floorHeight, anchors });
  updaters.push((t, dt) => junk.update(t, dt));

  // ---- merge and add the stone ----------------------------------------------------
  const solid = [];
  const add = (list, mat) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    scene.add(mesh);
    solid.push(mesh);
  };
  add(geos.marble, marble);
  add(geos.dark, marbleDark);
  add(geos.crystal, lambert({ color: 0xf2f6ff, emissive: 0x7a8696, flatShading: true }));

  // ---- shafts of light from the upper left, through cracks in the vault -----------
  const beamTex = beamTexture();
  const beams = [
    // [target on the floor, width, strength]
    [new THREE.Vector3(0.1, 0, -0.5), 2.0, 1.0], // onto the figure, as in the photograph
    [new THREE.Vector3(-0.9, 0, -2.4), 1.1, 0.6], // the shrine
    [new THREE.Vector3(-6.5, 0, -8.5), 2.4, 0.7],
    [new THREE.Vector3(5.5, 0, -10), 1.8, 0.6],
    [new THREE.Vector3(0.5, 0, -13), 3.0, 0.5],
    [new THREE.Vector3(-10, 0, -2), 2.2, 0.55],
    [new THREE.Vector3(9, 0, -4), 1.6, 0.5],
    [new THREE.Vector3(-5, 0, 6), 1.8, 0.45],
    // through the oculus at the crown of the dome
    [new THREE.Vector3(C.x, 0, C.z).addScaledVector(UP, -PEAK / UP.y).setY(0), 2.4, 0.6],
  ];
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), UP);
  const beamYaw = Math.atan2(UP.x, UP.z);
  // each beam runs from the floor up to where it pierces the dome; that is where
  // its crack is drawn
  const openings = [];
  beams.forEach(([target, w, s], i) => {
    const L = hitDome(target, UP, C) + 0.6;
    openings.push({ at: target.clone().addScaledVector(UP, L - 0.6), size: w * 0.7, strength: s, sun: i === 0, oculus: i === beams.length - 1 });
    const mat = basic({ map: beamTex, color: 0xfff1dc, transparent: true, opacity: 0.34 * s, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.Group();
    for (const r of [0, Math.PI / 2]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, L), mat);
      pl.rotation.y = r;
      g.add(pl);
    }
    g.quaternion.copy(q);
    g.position.copy(target).addScaledVector(UP, L / 2);
    scene.add(g);
    // a pool of light where it lands
    const poolMat = basic({ map: glowTex, color: 0xfff4e4, transparent: true, opacity: 0.5 * s, blending: THREE.AdditiveBlending, depthWrite: false });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), poolMat);
    pool.rotation.set(-Math.PI / 2, 0, beamYaw);
    pool.scale.set(w * 1.5, w * 2.3, 1);
    pool.position.set(target.x, floorHeight(target.x, target.z) + 0.09, target.z);
    scene.add(pool);
    updaters.push((t) => {
      const f = 1 + Math.sin(t * 0.7 + i * 1.7) * 0.18 + Math.sin(t * 2.3 + i) * 0.05;
      mat.opacity = 0.34 * s * f;
      poolMat.opacity = 0.5 * s * f;
    });
  });

  const ceiling = buildCeiling(scene, { center: C, openings });
  updaters.push((t) => ceiling.update(t));

  // a real light inside the main shaft, so the figure is lit as in the picture
  const sun = new THREE.SpotLight(0xfff2e0, 1.6, 0, 0.2, 0.6, 0);
  sun.position.copy(beams[0][0]).addScaledVector(UP, 16);
  sun.target.position.copy(beams[0][0]).setY(0.8);
  sun.layers.enableAll();
  scene.add(sun, sun.target);

  return {
    anchors,
    solid,
    update(t, dt) {
      for (const u of updaters) u(t, dt);
    },
  };
}
