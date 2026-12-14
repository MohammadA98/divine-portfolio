import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lambert } from './ps1.js';
import { FIGURE_LAYER } from './figure.js';
import memUrl from './assets/mem.png';

// Dead technology heaped among the ruins: CRT televisions, monitors, beige
// computers and oscilloscopes, many still glowing. Their screens share six
// "channels", small canvases redrawn a dozen times a second: traces, shapes,
// test bars, a scrolling terminal and static. Now and then a channel shows the
// owner's sign, 𐤌, before going back to its program.

const GREEN = '#39ff8a';
const AMBER = '#ffb347';
const PALE = '#d8ecff';
const CW = 96, CH = 72;

const memImg = new Image();
memImg.src = memUrl;

function makeChannel(kind, seed) {
  const c = document.createElement('canvas');
  c.width = CW;
  c.height = CH;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  let nextMem = 4 + seed * 2.3;
  let memUntil = -1;
  const lines = [];
  const words = ['ok', 'sync', 'boot', 'mount /dev/sda1', 'ping 10.0.0.1', 'tx 145.500', 'rx 433.920', 'G28 home', 'M104 S210', 'servo 3 -> 512', 'focus++', 'git push', 'make -j16', 'ssh pi@homepi', 'yolo: 0.91', 'loss 0.043'];

  const draw = (t) => {
    if (t > nextMem && memUntil < 0) {
      memUntil = t + 1.4 + (seed % 3) * 0.4;
    }
    g.fillStyle = '#020604';
    g.fillRect(0, 0, CW, CH);
    if (memUntil > 0) {
      // the sign, flickering in phosphor green
      if (t > memUntil) {
        memUntil = -1;
        nextMem = t + 8 + ((seed * 7.3 + t) % 9);
      } else if (memImg.complete && Math.sin(t * 40) > -0.7) {
        g.globalCompositeOperation = 'lighter';
        g.filter = 'none';
        g.drawImage(memImg, CW / 2 - 34, CH / 2 - 34, 68, 68);
        g.fillStyle = 'rgba(57,255,138,0.55)';
        g.globalCompositeOperation = 'source-atop';
        g.fillRect(0, 0, CW, CH);
        g.globalCompositeOperation = 'source-over';
      }
    } else if (kind === 'scope') {
      // oscilloscope: graticule and a moving trace
      g.strokeStyle = 'rgba(57,255,138,0.18)';
      g.lineWidth = 1;
      for (let x = 0; x <= CW; x += 12) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, CH); g.stroke(); }
      for (let y = 0; y <= CH; y += 12) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(CW, y + 0.5); g.stroke(); }
      g.strokeStyle = GREEN;
      g.lineWidth = 2;
      g.shadowColor = GREEN;
      g.shadowBlur = 4;
      g.beginPath();
      const mode = Math.floor(t / 6 + seed) % 3;
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        let x, y;
        if (mode === 0) { x = u * CW; y = CH / 2 + Math.sin(u * 12 + t * 5) * 20 * Math.sin(t * 0.7 + seed); }
        else if (mode === 1) { const a = u * Math.PI * 2; x = CW / 2 + Math.sin(a * 3 + t) * 34; y = CH / 2 + Math.sin(a * 2) * 26; }
        else { x = u * CW; y = CH / 2 + (Math.sin(u * 14 + t * 4) > 0 ? -16 : 16); }
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      g.shadowBlur = 0;
    } else if (kind === 'shape') {
      // a wireframe solid turning, as on an old demo disc
      g.strokeStyle = PALE;
      g.lineWidth = 1.5;
      const verts = [];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) verts.push([x, y, z]);
      const a = t * 0.9 + seed, b = t * 0.6;
      const P = verts.map(([x, y, z]) => {
        let x1 = x * Math.cos(a) - z * Math.sin(a), z1 = x * Math.sin(a) + z * Math.cos(a);
        let y1 = y * Math.cos(b) - z1 * Math.sin(b), z2 = y * Math.sin(b) + z1 * Math.cos(b);
        const k = 26 / (3.2 + z2);
        return [CW / 2 + x1 * k * 1.1, CH / 2 + y1 * k];
      });
      g.beginPath();
      for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
        const d = (i ^ j);
        if (d === 1 || d === 2 || d === 4) { g.moveTo(...P[i]); g.lineTo(...P[j]); }
      }
      g.stroke();
      g.beginPath();
      g.arc(CW / 2, CH / 2, 30 + Math.sin(t * 2) * 3, 0, Math.PI * 2);
      g.globalAlpha = 0.35;
      g.stroke();
      g.globalAlpha = 1;
    } else if (kind === 'bars') {
      // test pattern, greyscale, with a rolling bar
      const shades = ['#f0f0f0', '#c8c8c8', '#a0a0a0', '#787878', '#505050', '#282828'];
      shades.forEach((s, i) => { g.fillStyle = s; g.fillRect((i * CW) / 6, 0, CW / 6 + 1, CH * 0.7); });
      g.fillStyle = '#101010';
      g.fillRect(0, CH * 0.7, CW, CH * 0.3);
      g.strokeStyle = '#e8e8e8';
      g.beginPath();
      g.arc(CW / 2, CH * 0.42, 18, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, ((t * 30) % (CH + 20)) - 20, CW, 14);
    } else if (kind === 'term') {
      // a terminal still scrolling for nobody
      if (!lines.length || Math.random() < 0.15) {
        lines.push('> ' + words[Math.floor(Math.random() * words.length)]);
        if (lines.length > 7) lines.shift();
      }
      g.fillStyle = AMBER;
      g.font = '9px monospace';
      lines.forEach((l, i) => g.fillText(l, 4, 11 + i * 9.5));
      if (Math.sin(t * 6) > 0) g.fillRect(4 + (lines.at(-1)?.length || 0) * 5.4, CH - 10, 5, 8);
    } else {
      // static, with a ghost of a picture underneath
      const img = g.getImageData(0, 0, CW, CH);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 200;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }
    // scanlines
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (let y = 0; y < CH; y += 2) g.fillRect(0, y, CW, 1);
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

// ---- device models (base on the floor, screen facing +z) ----------------------
function box(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

const DEVICES = {
  tv: () => ({
    body: [box(0.56, 0.46, 0.4, 0, 0.23, 0), box(0.36, 0.3, 0.24, 0, 0.23, -0.3)],
    trim: [box(0.08, 0.05, 0.03, 0.2, 0.05, 0.205)],
    screen: { w: 0.42, h: 0.31, x: -0.03, y: 0.25, z: 0.203 },
  }),
  monitor: () => ({
    body: [box(0.44, 0.36, 0.36, 0, 0.26, 0), box(0.2, 0.08, 0.2, 0, 0.04, 0)],
    trim: [],
    screen: { w: 0.33, h: 0.25, x: 0, y: 0.27, z: 0.183 },
  }),
  scope: () => ({
    body: [box(0.52, 0.26, 0.42, 0, 0.13, 0), box(0.5, 0.03, 0.04, 0, 0.29, -0.12)],
    trim: [0, 1, 2, 3].map((k) => {
      const c = new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8);
      c.rotateX(Math.PI / 2);
      c.translate(0.1 + (k % 2) * 0.08, 0.17 - Math.floor(k / 2) * 0.08, 0.215);
      return c;
    }),
    screen: { w: 0.22, h: 0.17, x: -0.11, y: 0.14, z: 0.212 },
  }),
  tower: () => ({
    body: [box(0.46, 0.14, 0.42, 0, 0.07, 0)],
    trim: [box(0.18, 0.025, 0.01, -0.08, 0.09, 0.212), box(0.03, 0.02, 0.01, 0.17, 0.06, 0.212)],
    screen: null,
  }),
  keyboard: () => ({
    body: [box(0.46, 0.035, 0.16, 0, 0.018, 0)],
    trim: [],
    screen: null,
  }),
};
const HEIGHTS = { tv: 0.46, monitor: 0.44, scope: 0.3, tower: 0.14, keyboard: 0.035 };
const FOOT = { tv: 0.36, monitor: 0.3, scope: 0.3, tower: 0.3, keyboard: 0.25 };

const toPlain = (g, m) => {
  const n = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  n.applyMatrix4(m);
  return n;
};

export function buildJunk(scene, { place, rand, floorHeight, anchors }) {
  const KINDS = ['scope', 'shape', 'bars', 'term', 'static', 'scope'];
  const channels = KINDS.map((k, i) => makeChannel(k, i));
  const bodies = { beige: [], grey: [], black: [] };
  const trims = [];
  const screens = channels.map(() => []);
  const dead = [];
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(1, '#000000');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(c);
    return t;
  })();

  const piles = [
    ...Array.from({ length: 3 }, () => ({ p: place(4.2, 6.4, 0.75), n: 4 + Math.floor(rand() * 2), R: 0.45 })),
    ...Array.from({ length: 7 }, () => ({ p: place(8, 13, 1.2), n: 8 + Math.floor(rand() * 7), R: 0.85 })),
  ].filter((pl) => pl.p);

  const C = new THREE.Vector3(0, 0, -1.5);
  piles.forEach(({ p, n, R }, pi) => {
    const placed = [];
    const toward = Math.atan2(C.x - p.x, C.z - p.z);
    const y0 = floorHeight(p.x, p.z);
    for (let k = 0; k < n; k++) {
      const kinds = ['tv', 'tv', 'monitor', 'monitor', 'scope', 'scope', 'tower', 'keyboard'];
      const kind = kinds[Math.floor(rand() * kinds.length)];
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * R;
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      // stack on whatever is already beneath
      let y = y0;
      for (const q of placed) if (Math.hypot(q.x - x, q.z - z) < (q.foot + FOOT[kind]) * 0.7) y = Math.max(y, q.top);
      const fallen = rand() < 0.25;
      const yaw = toward + (rand() - 0.5) * 1.8;
      const rot = fallen
        ? new THREE.Euler(-Math.PI / 2 + (rand() - 0.5) * 0.3, yaw, (rand() - 0.5) * 0.3, 'YXZ') // lying on its back
        : new THREE.Euler((rand() - 0.5) * 0.35, yaw, (rand() - 0.5) * 0.35, 'YXZ');
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1));
      const dev = DEVICES[kind]();
      const shell = kind === 'scope' ? 'grey' : kind === 'keyboard' || kind === 'tower' || rand() < 0.6 ? 'beige' : rand() < 0.5 ? 'grey' : 'black';
      dev.body.forEach((g) => bodies[shell].push(toPlain(g, m)));
      dev.trim.forEach((g) => trims.push(toPlain(g, m)));
      if (dev.screen) {
        const s = dev.screen;
        const pl = new THREE.PlaneGeometry(s.w, s.h);
        pl.translate(s.x, s.y, s.z);
        const on = rand() < 0.75;
        if (on) {
          const ch = kind === 'scope' ? (rand() < 0.5 ? 0 : 5) : 1 + Math.floor(rand() * 4);
          screens[ch].push(toPlain(pl, m));
        } else dead.push(toPlain(pl, m));
      }
      placed.push({ x, z, foot: FOOT[kind], top: y + (fallen ? 0.36 : HEIGHTS[kind]) });
    }
    // a faint glow over the heap
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x39ff8a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.set(p.x, y0 + 0.5, p.z);
    glow.scale.setScalar(R * 3.2);
    scene.add(glow);
    anchors.feet.push(p.clone());
    anchors.feet.push(p.clone().add(new THREE.Vector3(0.3, 0, -0.2)));
    if (pi % 2 === 0) anchors.feet.push(p.clone().add(new THREE.Vector3(-0.3, 0, 0.25)));
  });

  const solids = [];
  const add = (list, mat, layer) => {
    if (!list.length) return null;
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    if (layer !== undefined) mesh.layers.set(layer);
    scene.add(mesh);
    if (layer === undefined) solids.push(mesh);
    return mesh;
  };
  add(bodies.beige, lambert({ color: 0xcfc4a8, flatShading: true }));
  add(bodies.grey, lambert({ color: 0x6a6a6c, flatShading: true }));
  add(bodies.black, lambert({ color: 0x232323, flatShading: true }));
  add(trims, lambert({ color: 0x151515, flatShading: true }));
  add(dead, lambert({ color: 0x1a201c, emissive: 0x050806 }));
  // live screens draw in the full-resolution pass, so the shapes and the sign read clearly
  channels.forEach((ch, i) => add(screens[i], new THREE.MeshBasicMaterial({ map: ch.tex }), FIGURE_LAYER));

  let acc = 0;
  return {
    solids,
    update(t, dt) {
      acc += dt;
      if (acc < 1 / 12) return;
      acc = 0;
      channels.forEach((ch) => ch.draw(t));
    },
  };
}
