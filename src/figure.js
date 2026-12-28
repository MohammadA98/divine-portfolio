import * as THREE from 'three';
import figUrl from './assets/figure.png';

// The figure is cut straight out of the wallpaper photograph and inflated
// into a relief: depth grows with distance from the silhouette's edge, so the
// cloth has real volume and a rounded outline. From the vantage the photo was
// taken (the home view) it looks like the photograph itself; from other angles
// it is a sculpted 3D shape wearing the photo's folds. It renders in its own
// full-resolution pass (layer FIGURE_LAYER), the one crisp thing in the world.
export const FIGURE_LAYER = 1;

const PX_W = 471, PX_H = 681; // the cutout's size in pixels
const HEIGHT = 1.5; // metres, hood to hem
const S = HEIGHT / PX_H;
const CX = 248; // the body's centre line in the cutout
const HAND = { x: 40, y: 268 }; // fingertips on the keys
const REACH = 0.26; // the arms reach this far away from the viewer, toward the keys
const THICK = 0.27; // half-thickness at the deepest point

// where the fingertips sit in the figure's local space (used to place it)
export const HAND_LOCAL = new THREE.Vector3((HAND.x - CX) * S, (PX_H - HAND.y) * S, -REACH);

function reachAt(px) {
  // the front of the body (the left of the photo) leans away toward the keys
  return -REACH * THREE.MathUtils.clamp((230 - px) / 190, 0, 1);
}

function buildRelief(img, mat) {
  const c = document.createElement('canvas');
  c.width = PX_W;
  c.height = PX_H;
  const g2 = c.getContext('2d');
  g2.drawImage(img, 0, 0);
  const data = g2.getImageData(0, 0, PX_W, PX_H).data;
  const GX = 96, GY = 140;
  const cols = GX + 1, rows = GY + 1;
  const inside = new Uint8Array(cols * rows);
  const lum = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const px = Math.min(PX_W - 1, Math.round((i / GX) * (PX_W - 1)));
      const py = Math.min(PX_H - 1, Math.round((j / GY) * (PX_H - 1)));
      const k = (py * PX_W + px) * 4;
      inside[j * cols + i] = data[k + 3] > 100 ? 1 : 0;
      lum[j * cols + i] = data[k] / 255;
    }
  }
  // chamfer distance to the outside of the silhouette
  const INF = 1e9;
  const d = new Float32Array(cols * rows).map((_, k) => (inside[k] ? INF : 0));
  const relax = (k, n, w) => { if (d[n] + w < d[k]) d[k] = d[n] + w; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    if (!d[k]) continue;
    if (i === 0 || j === 0 || i === GX || j === GY) d[k] = Math.min(d[k], 1);
    if (i > 0) relax(k, k - 1, 1);
    if (j > 0) relax(k, k - cols, 1);
    if (i > 0 && j > 0) relax(k, k - cols - 1, 1.414);
    if (i < GX && j > 0) relax(k, k - cols + 1, 1.414);
  }
  for (let j = rows - 1; j >= 0; j--) for (let i = cols - 1; i >= 0; i--) {
    const k = j * cols + i;
    if (!d[k]) continue;
    if (i < GX) relax(k, k + 1, 1);
    if (j < GY) relax(k, k + cols, 1);
    if (i < GX && j < GY) relax(k, k + cols + 1, 1.414);
    if (i > 0 && j < GY) relax(k, k + cols - 1, 1.414);
  }
  let dmax = 0;
  for (const v of d) dmax = Math.max(dmax, v);

  const pos = [], uv = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const px = (i / GX) * PX_W, py = (j / GY) * PX_H;
        const dn = Math.min(1, d[k] / dmax);
        // rounded profile, plus a little relief from the folds themselves
        let z = THICK * Math.sqrt(dn) + (inside[k] ? (lum[k] - 0.55) * 0.035 : 0);
        if (side < 0) z *= 0.85;
        pos.push((px - CX) * S, (PX_H - py) * S, side * z + reachAt(px));
        uv.push(px / PX_W, 1 - py / PX_H);
      }
    }
    for (let j = 0; j < GY; j++) {
      for (let i = 0; i < GX; i++) {
        const a = j * cols + i, b = a + 1, cc = a + cols, dd = cc + 1;
        if (!(inside[a] || inside[b] || inside[cc] || inside[dd])) continue;
        if (side > 0) idx.push(base + a, base + cc, base + b, base + b, base + cc, base + dd);
        else idx.push(base + a, base + b, base + cc, base + b, base + dd, base + cc);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // how squarely each vertex faces the camera the photo was taken from: the
  // photo only holds up there; on the flanks it would smear into streaks
  const n = geo.attributes.normal;
  const facing = new Float32Array(n.count);
  for (let k = 0; k < n.count; k++) facing[k] = Math.abs(n.getZ(k));
  geo.setAttribute('facing', new THREE.BufferAttribute(facing, 1));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.layers.set(FIGURE_LAYER);
  return mesh;
}

export function buildFigure() {
  const g = new THREE.Group();
  // the hood is kept as a pivot so the idle glance still has something to turn
  const hood = new THREE.Group();
  hood.position.set((300 - CX) * S, (PX_H - 120) * S, 0);
  g.add(hood);
  // an invisible proxy for clicks, ready before the image loads
  const hit = new THREE.Mesh(new THREE.BoxGeometry(PX_W * S, HEIGHT, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set((PX_W / 2 - CX) * S, HEIGHT / 2, 0);
  g.add(hit);

  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // mostly self-lit from the photograph, so it keeps the picture's light;
  // scene lights add a little on top (red during the alarm)
  const mat = new THREE.MeshLambertMaterial({
    map: tex, emissiveMap: tex, color: 0x4a4a4a, emissive: 0xffffff, emissiveIntensity: 0.95,
    alphaTest: 0.5, side: THREE.DoubleSide,
  });
  // On the flanks, fade the photograph into plain lit cloth of the same tone,
  // so seen from the side the figure is a shaded volume, not smeared pixels.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float facing;\nvarying float vFacing;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacing = facing;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFacing;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float photo = smoothstep(0.25, 0.75, vFacing);
        diffuseColor.rgb = mix(vec3(0.12, 0.118, 0.115), diffuseColor.rgb, photo);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= mix(0.18, 1.0, photo);`);
  };
  mat.customProgramCacheKey = () => 'figure-relief';
  let body = null;
  const img = new Image();
  img.onload = () => {
    tex.image = img;
    tex.needsUpdate = true;
    body = buildRelief(img, mat);
    g.add(body);
  };
  img.src = figUrl;

  g.traverse((o) => o.layers.set(FIGURE_LAYER));

  return {
    group: g,
    hood,
    material: mat,
    update(t) {
      // breathing
      if (body) body.scale.set(1 + Math.sin(t * 1.3) * 0.004, 1 + Math.sin(t * 1.3) * 0.006, 1);
    },
  };
}
