import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ps1ify } from './ps1.js';

// The relics: the owner's obsessions, each a small model sitting on a stone
// plinth in the dark. They render in the low-res world pass with snapped
// vertices like everything else, so they belong to the same PS1 world; the
// detail is in the shapes, which still read through the pixels. Static parts
// are merged per material, so a relic costs a handful of draw calls.
//
// Deliberately no cross shapes anywhere: the controller's face buttons are
// plain coloured dots and its d-pad is four separate wedges.

const GREEN = 0x39ff8a;

// ---- helpers --------------------------------------------------------------------
const L = (color, glow = 0.2, extra = {}) =>
  new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(glow), ...extra });
const B = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

function plain(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
  return g;
}

// collects transformed geometry per material, then merges
function kit() {
  const buckets = new Map();
  const tmp = new THREE.Object3D();
  return {
    add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
      tmp.position.set(x, y, z);
      tmp.rotation.set(rx, ry, rz);
      tmp.scale.setScalar(s);
      tmp.updateMatrix();
      const g = plain(geo);
      g.applyMatrix4(tmp.matrix);
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(g);
    },
    build(parent) {
      buckets.forEach((geos, mat) => {
        const m = new THREE.Mesh(mergeGeometries(geos), mat);
        parent.add(m);
      });
    },
  };
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// rounded box: w (x) by h (y) by d (z), centred, with bevelled edges
function rbox(w, h, d, r = Math.min(w, h, d) * 0.2) {
  const bev = Math.min(r, d * 0.45);
  const geo = new THREE.ExtrudeGeometry(roundedRect(w - bev * 2, h - bev * 2, Math.max(0.001, r - bev)), {
    depth: Math.max(0.001, d - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6,
  });
  geo.translate(0, 0, -(d - bev * 2) / 2);
  return geo;
}

function extrudeShape(shape, depth, bev = 0.008) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 14 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function gearGeometry(r, teeth, thick, hole = r * 0.25) {
  const s = new THREE.Shape();
  const root = r * 0.82;
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const pts = [[root, a0], [r, a0 + step * 0.18], [r, a0 + step * 0.45], [root, a0 + step * 0.62]];
    pts.forEach(([rr, a], k) => {
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0 && k === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    });
  }
  s.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(h);
  return extrudeShape(s, thick, thick * 0.2);
}

function screenCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return { c, g, tex };
}

const cyl = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
const tor = (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---- the relics ------------------------------------------------------------------
// Each returns { model, onTake, animate } with the model's origin on the plinth top.

function controllerAndDeck() {
  const model = new THREE.Group();
  const k = kit();
  const shell = L(0x1f2026, 0.35);
  const grey = L(0x3a3b42, 0.3);
  const stickMat = L(0x2a2b30, 0.3);

  // a gamepad, lying on the stone, grips toward the viewer
  const pad = new THREE.Group();
  pad.position.set(-0.2, 0.0, 0.08);
  pad.rotation.y = 0.25;
  const outline = new THREE.Shape();
  outline.moveTo(-0.09, 0.065);
  outline.lineTo(0.09, 0.065);
  outline.bezierCurveTo(0.15, 0.065, 0.17, 0.04, 0.175, 0.0);
  outline.bezierCurveTo(0.185, -0.06, 0.18, -0.11, 0.145, -0.12);
  outline.bezierCurveTo(0.115, -0.128, 0.095, -0.09, 0.075, -0.045);
  outline.lineTo(-0.075, -0.045);
  outline.bezierCurveTo(-0.095, -0.09, -0.115, -0.128, -0.145, -0.12);
  outline.bezierCurveTo(-0.18, -0.11, -0.185, -0.06, -0.175, 0.0);
  outline.bezierCurveTo(-0.17, 0.04, -0.15, 0.065, -0.09, 0.065);
  const pk = kit();
  pk.add(shell, extrudeShape(outline, 0.03, 0.01), 0, 0.025, 0, -Math.PI / 2);
  const top = 0.052;
  for (const sx of [-1, 1]) {
    pk.add(stickMat, cyl(0.02, 0.022, 0.012), sx * 0.045, top + 0.006, 0.035);
    pk.add(grey, cyl(0.016, 0.016, 0.01), sx * 0.045, top + 0.016, 0.035);
    pk.add(shell, rbox(0.05, 0.016, 0.022, 0.006), sx * 0.12, 0.035, -0.06, 0, 0, 0); // shoulders
  }
  // d-pad: four separate wedges
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    pk.add(grey, new THREE.ConeGeometry(0.011, 0.02, 3), -0.11 + Math.cos(a) * 0.019, top + 0.004, -0.015 - Math.sin(a) * 0.019, Math.PI / 2, 0, -a - Math.PI / 2);
  }
  // face buttons: plain coloured dots in a diamond
  const faceCols = [0x3fbf8a, 0xd8504a, 0x4a7ad8, 0xd87ab4];
  faceCols.forEach((c, i) => {
    const a = (i * Math.PI) / 2 + Math.PI / 2;
    pk.add(L(c, 0.35), cyl(0.009, 0.009, 0.008), 0.11 + Math.cos(a) * 0.02, top + 0.003, -0.015 - Math.sin(a) * 0.02);
  });
  pk.add(L(0x111114, 0.2), rbox(0.09, 0.05, 0.006, 0.01), 0, top - 0.001, -0.025, -Math.PI / 2); // touchpad
  const bar = new THREE.Mesh(box(0.08, 0.006, 0.01), B(0x2a6fd6));
  bar.position.set(0, 0.04, -0.067);
  pk.build(pad);
  pad.add(bar);
  model.add(pad);

  // a handheld PC, propped up on its back so the screen faces you
  const deck = new THREE.Group();
  deck.position.set(0.2, 0.1, -0.06);
  deck.rotation.set(-0.55, -0.2, 0);
  const dk = kit();
  const dshell = L(0x26272b, 0.35);
  dk.add(dshell, rbox(0.36, 0.14, 0.03, 0.035), 0, 0, 0);
  // grips bulge behind
  for (const sx of [-1, 1]) dk.add(dshell, rbox(0.07, 0.13, 0.04, 0.03), sx * 0.15, -0.005, -0.018);
  dk.add(L(0x0c0c0e, 0.1), rbox(0.17, 0.11, 0.004, 0.008), 0, 0.003, 0.016); // bezel
  for (const sx of [-1, 1]) {
    dk.add(L(0x18181b, 0.25), rbox(0.04, 0.04, 0.004, 0.006), sx * 0.135, -0.035, 0.016); // trackpads
    dk.add(stickMat, cyl(0.014, 0.016, 0.012), sx * 0.115, 0.012, 0.02, Math.PI / 2);
    dk.add(grey, cyl(0.012, 0.012, 0.008), sx * 0.115, 0.012, 0.029, Math.PI / 2);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    dk.add(grey, new THREE.ConeGeometry(0.007, 0.012, 3), -0.15 + Math.cos(a) * 0.012, 0.042 + Math.sin(a) * 0.012, 0.018, 0, 0, a - Math.PI / 2);
    dk.add(L(0x44454c, 0.3), cyl(0.0065, 0.0065, 0.006), 0.15 + Math.cos(a) * 0.012, 0.042 + Math.sin(a) * 0.012, 0.018, Math.PI / 2);
  }
  dk.build(deck);
  const scr = screenCanvas(128, 80);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.095), new THREE.MeshBasicMaterial({ map: scr.tex }));
  screen.position.set(0, 0.003, 0.0185);
  deck.add(screen);
  model.add(deck);

  let on = false;
  let last = 0;
  const drawScreen = (t) => {
    const g = scr.g;
    g.fillStyle = on ? '#061a10' : '#04100a';
    g.fillRect(0, 0, 128, 80);
    if (!on) {
      // idle: a dim title screen waiting for someone to pick it up
      g.fillStyle = '#1f8a4c';
      g.font = 'bold 12px monospace';
      g.fillText('PRESS ANY', 32, 38);
      if (Math.sin(t * 3) > 0) g.fillText('BUTTON', 42, 54);
      return;
    }
    // a wireframe landscape scrolling past, under a low sun
    g.strokeStyle = '#39ff8a';
    g.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const y = 44 + Math.pow(((i + (t * 1.5) % 1) / 8), 2) * 36;
      g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke();
    }
    for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(64 + i * 4, 44); g.lineTo(64 + i * 18, 80); g.stroke(); }
    g.fillStyle = '#ff6a3a';
    g.beginPath(); g.arc(64, 44, 14, Math.PI, 0); g.fill();
    g.fillStyle = '#061a10';
    for (let y = 32; y < 44; y += 3) g.fillRect(48, y, 32, 1);
  };
  drawScreen(0);
  scr.tex.needsUpdate = true;
  model.scale.setScalar(1.45);
  return {
    model,
    onTake: () => { on = true; bar.material.color.setHex(GREEN); },
    animate: (t) => {
      if (t - last < 0.08) return;
      last = t;
      drawScreen(t);
      scr.tex.needsUpdate = true;
    },
  };
}

function server() {
  const model = new THREE.Group();
  const k = kit();
  const frame = L(0x2a2a2e, 0.3);
  // four posts and caps
  for (const x of [-0.27, 0.27]) for (const z of [-0.22, 0.22]) k.add(frame, box(0.035, 0.95, 0.035), x, 0.475, z);
  k.add(frame, box(0.6, 0.03, 0.48), 0, 0.96, 0);
  k.add(frame, box(0.6, 0.03, 0.48), 0, 0.015, 0);
  // the units: a front-panel texture with drive bays and vents
  const face = screenCanvas(128, 24);
  {
    const g = face.g;
    g.fillStyle = '#1c1c20'; g.fillRect(0, 0, 128, 24);
    for (let i = 0; i < 8; i++) { g.fillStyle = '#0c0c0e'; g.fillRect(6 + i * 11, 4, 9, 16); g.fillStyle = '#3a3a40'; g.fillRect(7 + i * 11, 17, 7, 2); }
    for (let x = 98; x < 122; x += 3) { g.fillStyle = '#08080a'; g.fillRect(x, 5, 2, 14); }
    face.tex.needsUpdate = true;
  }
  const unitMat = L(0x4a4a50, 0.3);
  const faceMat = new THREE.MeshLambertMaterial({ map: face.tex, emissive: 0x555555, emissiveMap: face.tex });
  const units = [0.15, 0.32, 0.49, 0.66, 0.83];
  units.forEach((y, i) => {
    k.add(unitMat, rbox(0.5, 0.13, 0.42, 0.01), 0, y, 0, 0, 0, 0);
    k.add(faceMat, new THREE.PlaneGeometry(0.48, 0.11), 0, y, 0.211);
    // handles
    for (const sx of [-1, 1]) k.add(frame, box(0.012, 0.08, 0.02), sx * 0.255, y, 0.22);
  });
  // cables out of the back
  for (let i = 0; i < 6; i++) {
    const y = 0.15 + i * 0.13;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.15 + i * 0.05, y, -0.21), new THREE.Vector3(-0.1 + i * 0.05, y - 0.1, -0.35), new THREE.Vector3(-0.2 + i * 0.08, 0.02, -0.45)]);
    k.add(L([0x2f62c9, 0xd9a400, 0xb8322a, 0x2a9a52][i % 4], 0.3), new THREE.TubeGeometry(curve, 12, 0.01, 6));
  }
  k.build(model);
  const leds = [];
  units.forEach((y) => {
    for (let j = 0; j < 4; j++) {
      const led = new THREE.Mesh(box(0.014, 0.01, 0.006), B(0x0f2f1d));
      led.position.set(0.12 + j * 0.022, y + 0.035, 0.216);
      model.add(led);
      leds.push(led);
    }
  });
  let on = false;
  return {
    model,
    onTake: () => (on = true),
    animate: (t) => leds.forEach((l, i) => l.material.color.setHex(on ? (Math.sin(t * (6 + (i % 5)) + i * 1.7) > 0.2 ? GREEN : 0x0f2f1d) : (i % 4 === 0 ? 0x1f8a4c : 0x0b1a10))),
  };
}

function gears() {
  // automation: brass gears that mesh, driving a lamp that lights itself
  const model = new THREE.Group();
  const k = kit();
  const brass = L(0xb08a3a, 0.3);
  const dark = L(0x2a2620, 0.3);
  k.add(dark, rbox(0.62, 0.62, 0.04, 0.03), 0, 0.45, -0.06);
  for (const [x, y] of [[-0.27, 0.72], [0.27, 0.72], [-0.27, 0.18], [0.27, 0.18]]) k.add(brass, cyl(0.016, 0.016, 0.02, 10), x, y, -0.035, Math.PI / 2);
  k.add(dark, box(0.06, 0.2, 0.06), 0, 0.1, -0.06);
  k.build(model);
  const specs = [
    { r: 0.16, n: 18, x: -0.09, y: 0.5 },
    { r: 0.1, n: 11, x: 0.153, y: 0.55 },
    { r: 0.07, n: 8, x: 0.12, y: 0.31 },
  ];
  const gearsM = specs.map((s, i) => {
    const m = new THREE.Mesh(gearGeometry(s.r, s.n, 0.03), brass);
    m.position.set(s.x, s.y, 0);
    const hub = new THREE.Mesh(cyl(s.r * 0.3, s.r * 0.3, 0.045, 14), dark);
    hub.rotation.x = Math.PI / 2;
    m.add(hub);
    model.add(m);
    return m;
  });
  // the lamp the machine turns on for you
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x2a2a24, transparent: true, opacity: 0.9 });
  const bulb = new THREE.Mesh(sph(0.05, 16, 12), bulbMat);
  bulb.position.set(-0.22, 0.2, 0.04);
  const socket = new THREE.Mesh(cyl(0.025, 0.03, 0.05, 12), brass);
  socket.position.set(-0.22, 0.13, 0.04);
  model.add(bulb, socket);
  let lit = false;
  return {
    model,
    onTake: () => (lit = true),
    animate: (t) => {
      const w = t * (lit ? 1.6 : 0.25);
      gearsM[0].rotation.z = w;
      gearsM[1].rotation.z = -w * (specs[0].n / specs[1].n) + 0.12;
      gearsM[2].rotation.z = -w * (specs[0].n / specs[2].n) * 0 + w * (specs[0].n / specs[2].n) * 0.98;
      bulbMat.color.setHex(lit ? (Math.sin(t * 30) > -0.9 ? 0xfff2c0 : 0xd8c890) : 0x2a2a24);
    },
  };
}

function vrSuite(stone) {
  // a headset on a stone bust, two tracked controllers on the plinth
  const model = new THREE.Group();
  const k = kit();
  k.add(stone, cyl(0.09, 0.15, 0.28, 18), 0, 0.14, 0);
  k.add(stone, sph(0.17, 24, 18), 0, 0.46, 0, 0, 0, 0, 1);
  k.build(model);
  const head = new THREE.Group();
  head.position.y = 0.48;
  const hk = kit();
  const white = L(0xe4e4e6, 0.3);
  const black = L(0x151517, 0.2);
  hk.add(white, rbox(0.23, 0.12, 0.1, 0.035), 0, 0.0, 0.16);
  hk.add(black, rbox(0.21, 0.1, 0.03, 0.02), 0, -0.005, 0.1); // face foam
  hk.add(black, tor(0.17, 0.012, 8, 40), 0, 0.0, 0.0, Math.PI / 2, 0, 0); // side strap
  hk.add(black, tor(0.16, 0.012, 8, 32, Math.PI), 0, 0.02, 0.0, 0, Math.PI / 2, 0); // top strap
  hk.add(white, rbox(0.1, 0.08, 0.04, 0.015), 0, 0.0, -0.17); // rear battery
  for (const [x, y] of [[-0.09, 0.04], [0.09, 0.04], [-0.09, -0.04], [0.09, -0.04]]) hk.add(black, cyl(0.009, 0.009, 0.01, 10), x, y, 0.212, Math.PI / 2);
  hk.build(head);
  const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.018), B(0x1a1a1a));
  visor.position.set(0, 0.0, 0.211);
  head.add(visor);
  model.add(head);
  for (const sx of [-1, 1]) {
    const c = new THREE.Group();
    c.position.set(sx * 0.24, 0.07, 0.14);
    c.rotation.set(0.9, sx * 0.4, sx * 0.2);
    const ck = kit();
    ck.add(white, tor(0.055, 0.01, 8, 32), 0, 0.03, 0, Math.PI / 2 - 0.5, 0, 0);
    ck.add(white, new THREE.CapsuleGeometry(0.022, 0.08, 6, 12), 0, -0.04, -0.02, 0.35);
    ck.add(black, box(0.02, 0.03, 0.02), 0, -0.01, 0.02);
    ck.add(black, cyl(0.009, 0.009, 0.01, 10), 0, 0.012, -0.02);
    ck.build(c);
    model.add(c);
  }
  let on = false;
  return {
    model,
    onTake: () => { on = true; visor.material.color.setHex(GREEN); },
    animate: (t) => (head.rotation.y = Math.sin(t * 0.7) * (on ? 0.8 : 0.12)),
  };
}

function flipper() {
  // a white-and-orange multi-tool, standing on its edge, antenna module plugged in
  const model = new THREE.Group();
  const dev = new THREE.Group();
  dev.position.set(0, 0.13, 0);
  dev.rotation.x = -0.25;
  const k = kit();
  const white = L(0xefefef, 0.35);
  const orange = L(0xff8a1e, 0.35);
  const black = L(0x151515, 0.2);
  k.add(white, rbox(0.21, 0.09, 0.03, 0.03), 0, 0, 0);
  k.add(orange, rbox(0.085, 0.075, 0.006, 0.02), -0.05, 0, 0.016);
  k.add(black, rbox(0.075, 0.045, 0.004, 0.006), -0.045, 0.006, 0.019);
  k.add(black, tor(0.018, 0.005, 8, 24), 0.055, 0.0, 0.018);
  k.add(white, cyl(0.011, 0.011, 0.008, 16), 0.055, 0.0, 0.018, Math.PI / 2);
  k.add(black, cyl(0.007, 0.007, 0.006, 12), 0.09, -0.025, 0.017, Math.PI / 2);
  k.add(black, box(0.07, 0.012, 0.012), 0.02, 0.048, 0); // GPIO header
  // antenna board plugged into the header, with a long whip
  k.add(L(0x1a3a22, 0.3), box(0.06, 0.05, 0.006), 0.02, 0.078, 0.006);
  k.build(dev);
  const whip = new THREE.Group();
  whip.position.set(0.045, 0.1, 0.006);
  const wk = kit();
  wk.add(black, cyl(0.004, 0.007, 0.9, 8), 0, 0.45, 0);
  for (let i = 0; i < 5; i++) wk.add(black, tor(0.008, 0.003, 6, 12), 0, 0.05 + i * 0.012, 0, Math.PI / 2);
  wk.build(whip);
  dev.add(whip);
  const tip = new THREE.Mesh(sph(0.014, 10, 8), B(0x1a1a1a));
  tip.position.set(0, 0.91, 0);
  whip.add(tip);
  const lcd = screenCanvas(64, 32);
  const lcdMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.036), new THREE.MeshBasicMaterial({ map: lcd.tex }));
  lcdMesh.position.set(-0.045, 0.006, 0.0215);
  dev.add(lcdMesh);
  model.add(dev);
  // a small stone wedge holding it upright
  const wedge = new THREE.Mesh(box(0.25, 0.08, 0.1), L(0x8a8478, 0.3));
  wedge.position.set(0, 0.04, -0.04);
  model.add(wedge);
  let on = false;
  let last = 0;
  const draw = (t) => {
    const g = lcd.g;
    g.fillStyle = '#ff9a3a';
    g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#2a1200';
    g.font = 'bold 9px monospace';
    g.fillText(on ? '433.92 MHz' : 'Sub-GHz', 3, 10);
    g.beginPath();
    for (let x = 0; x < 64; x++) {
      const y = 22 + (on ? Math.sin(x * 0.5 + t * 8) * (4 + Math.sin(t * 3) * 3) : 0);
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = '#2a1200';
    g.stroke();
    lcd.tex.needsUpdate = true;
  };
  draw(0);
  return {
    model,
    onTake: () => (on = true),
    animate: (t) => {
      tip.material.color.setHex(on && Math.sin(t * 12) > 0.3 ? GREEN : 0x1a1a1a);
      whip.rotation.z = Math.sin(t * 1.1) * 0.03;
      if (t - last > 0.08) { last = t; draw(t); }
    },
  };
}

function printer(stone) {
  // a printer that is printing an amphora, layer by layer
  const model = new THREE.Group();
  const k = kit();
  const frame = L(0x2a2a2e, 0.3);
  const rod = L(0xb8b8be, 0.4);
  const orange = L(0xe06a1a, 0.35);
  // base and bed
  k.add(frame, rbox(0.6, 0.55, 0.06, 0.015), 0, 0.03, 0, Math.PI / 2, 0, 0);
  k.add(L(0x111111, 0.2), box(0.44, 0.012, 0.44), 0, 0.075, 0.02);
  // upright frame and rods
  k.add(frame, box(0.6, 0.06, 0.04), 0, 1.05, -0.2);
  for (const sx of [-1, 1]) {
    k.add(frame, box(0.04, 1.02, 0.04), sx * 0.3, 0.54, -0.2);
    k.add(rod, cyl(0.008, 0.008, 0.98, 10), sx * 0.25, 0.55, -0.2);
  }
  // spool on top
  const spool = new THREE.LatheGeometry([[0.03, -0.04], [0.12, -0.04], [0.12, -0.035], [0.1, -0.03], [0.1, 0.03], [0.12, 0.035], [0.12, 0.04], [0.03, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
  k.add(frame, spool, 0, 1.17, -0.2, 0, 0, Math.PI / 2);
  k.add(L(0xeae4d8, 0.35), cyl(0.1, 0.1, 0.06, 24), 0, 1.17, -0.2, 0, 0, Math.PI / 2);
  k.build(model);
  // the moving gantry and the printhead
  const gantry = new THREE.Group();
  const gk = kit();
  gk.add(frame, box(0.6, 0.04, 0.04), 0, 0, -0.2);
  gk.add(rod, cyl(0.007, 0.007, 0.56, 8), 0, -0.03, -0.17, 0, 0, Math.PI / 2);
  gk.build(gantry);
  const head = new THREE.Group();
  const hk = kit();
  hk.add(orange, rbox(0.08, 0.1, 0.08, 0.012), 0, 0, -0.13);
  hk.add(L(0x151515, 0.2), cyl(0.03, 0.03, 0.01, 18), 0, 0, -0.087, Math.PI / 2);
  hk.add(L(0xb0b0b0, 0.4), box(0.03, 0.02, 0.03), 0, -0.06, -0.13);
  hk.add(L(0xc89a3a, 0.4), new THREE.ConeGeometry(0.01, 0.02, 10), 0, -0.08, -0.13, Math.PI, 0, 0);
  hk.build(head);
  gantry.add(head);
  model.add(gantry);
  // the amphora: smooth lathe with two handles, grown by scaling
  const prof = [[0.0, 0], [0.07, 0.005], [0.12, 0.06], [0.14, 0.14], [0.12, 0.22], [0.07, 0.28], [0.055, 0.32], [0.06, 0.36], [0.075, 0.38]].map(([r, y]) => new THREE.Vector2(r, y));
  const amphora = new THREE.Group();
  amphora.position.set(0, 0.081, -0.13);
  const ak = kit();
  ak.add(stone, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 32));
  for (const sx of [-1, 1]) ak.add(stone, tor(0.05, 0.008, 6, 16, Math.PI), sx * 0.09, 0.29, 0, 0, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
  ak.build(amphora);
  model.add(amphora);
  let layers = 0.5;
  amphora.scale.y = layers;
  return {
    model,
    onTake: () => (layers = 1),
    animate: (t) => {
      amphora.scale.y += (layers - amphora.scale.y) * 0.02;
      gantry.position.y = 0.081 + 0.38 * amphora.scale.y + 0.1;
      head.position.x = Math.sin(t * 3) * 0.12;
    },
  };
}

function circuit() {
  // a breadboard full of parts, and a little scope reading it
  const model = new THREE.Group();
  const k = kit();
  const bb = screenCanvas(128, 48);
  {
    const g = bb.g;
    g.fillStyle = '#eeeae0'; g.fillRect(0, 0, 128, 48);
    g.fillStyle = '#8a8478';
    for (let x = 4; x < 124; x += 4) for (let y = 4; y < 46; y += 4) if (y !== 24) g.fillRect(x, y, 1.5, 1.5);
    g.fillStyle = '#c84a3a'; g.fillRect(2, 1, 124, 1);
    g.fillStyle = '#3a5ac8'; g.fillRect(2, 46, 124, 1);
    bb.tex.needsUpdate = true;
  }
  const bbMat = new THREE.MeshLambertMaterial({ map: bb.tex, emissive: 0x606060, emissiveMap: bb.tex });
  k.add(L(0xeeeae0, 0.35), rbox(0.48, 0.18, 0.03, 0.006), 0, 0.015, 0.05, Math.PI / 2, 0, 0);
  k.add(bbMat, new THREE.PlaneGeometry(0.46, 0.17), 0, 0.031, 0.05, -Math.PI / 2);
  // an IC with its legs
  k.add(L(0x151515, 0.2), box(0.08, 0.015, 0.035), -0.1, 0.04, 0.05);
  for (let i = 0; i < 6; i++) for (const sz of [-1, 1]) k.add(L(0xb0b0b0, 0.4), box(0.004, 0.012, 0.006), -0.13 + i * 0.012, 0.036, 0.05 + sz * 0.02);
  // resistors with colour bands, legs bent into the board
  for (let i = 0; i < 3; i++) {
    const x = 0.03 + i * 0.05, z = 0.01 + (i % 2) * 0.06;
    k.add(L(0xd8c49a, 0.35), new THREE.CapsuleGeometry(0.006, 0.02, 4, 10), x, 0.05, z, 0, 0, Math.PI / 2);
    [0xb8322a, 0x7d3aa0, 0xd9a400].forEach((c, b) => k.add(L(c, 0.35), cyl(0.0068, 0.0068, 0.003, 10), x - 0.007 + b * 0.007, 0.05, z, 0, 0, Math.PI / 2));
    for (const sx of [-1, 1]) k.add(L(0xb0b0b0, 0.4), cyl(0.0012, 0.0012, 0.03, 4), x + sx * 0.02, 0.04, z);
  }
  // electrolytic capacitor
  k.add(L(0x2a4ab8, 0.35), cyl(0.012, 0.012, 0.035, 16), 0.19, 0.05, 0.1);
  // jumper wires arching over the board
  [[-0.2, 0.0, -0.05, 0.11, 0xd9a400], [-0.04, 0.11, 0.14, 0.0, 0x2a9a52], [-0.18, 0.12, 0.2, 0.02, 0xb8322a]].forEach(([x1, z1, x2, z2, c]) => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x1, 0.035, z1), new THREE.Vector3((x1 + x2) / 2, 0.09, (z1 + z2) / 2), new THREE.Vector3(x2, 0.035, z2)]);
    k.add(L(c, 0.35), new THREE.TubeGeometry(curve, 16, 0.0035, 6));
  });
  // the scope behind it
  k.add(L(0x5a5a5e, 0.3), rbox(0.3, 0.2, 0.16, 0.02), 0, 0.15, -0.12);
  for (let i = 0; i < 4; i++) k.add(L(0x151515, 0.2), cyl(0.012, 0.012, 0.02, 12), 0.08 + (i % 2) * 0.04, 0.19 - Math.floor(i / 2) * 0.05, -0.04, Math.PI / 2);
  k.build(model);
  const ledMats = [B(0x3a0a0a), B(0x0a2a14)];
  ledMats.forEach((m, i) => {
    const led = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.01, 4, 10), m);
    led.position.set(-0.02 + i * 0.03, 0.05, 0.12);
    model.add(led);
  });
  const sc = screenCanvas(96, 64);
  const scope = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.095), new THREE.MeshBasicMaterial({ map: sc.tex }));
  scope.position.set(-0.05, 0.155, -0.039);
  model.add(scope);
  let wave = 0;
  let last = 0;
  const draw = (t) => {
    const g = sc.g;
    g.fillStyle = '#041008'; g.fillRect(0, 0, 96, 64);
    g.strokeStyle = 'rgba(57,255,138,0.2)';
    for (let x = 0; x <= 96; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
    for (let y = 0; y <= 64; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(96, y); g.stroke(); }
    g.strokeStyle = wave ? '#39ff8a' : '#1f8a4c';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x < 96; x++) {
      const ph = x / 12 + t * 4;
      let y = Math.sin(ph);
      if (wave === 2) y = Math.sign(y);
      if (wave === 3) y = ((ph / Math.PI) % 2) - 1;
      x ? g.lineTo(x, 32 - y * 20) : g.moveTo(x, 32 - y * 20);
    }
    g.stroke();
    g.lineWidth = 1;
    sc.tex.needsUpdate = true;
  };
  draw(0);
  return {
    model,
    onTake: () => (wave = 1),
    animate: (t) => {
      if (wave) wave = 1 + (Math.floor(t / 2) % 3);
      ledMats[0].color.setHex(wave && Math.sin(t * 5) > 0 ? 0xff3b3b : 0x3a0a0a);
      ledMats[1].color.setHex(wave && Math.sin(t * 5) <= 0 ? GREEN : 0x0a2a14);
      if (t - last > 0.08) { last = t; draw(t); }
    },
  };
}

function hotas() {
  // a flight stick and throttle half-buried in sand
  const model = new THREE.Group();
  const k = kit();
  const black = L(0x1c1c1e, 0.3);
  const rubber = L(0x101012, 0.2);
  k.add(L(0x9a9488, 0.15), new THREE.SphereGeometry(0.5, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, -0.02, 0, 0, 0, 0, 1);
  k.build(model);
  model.children[0].scale.y = 0.35;
  const stick = new THREE.Group();
  stick.position.set(0.05, 0.14, 0.02);
  stick.rotation.z = 0.18;
  const sk = kit();
  sk.add(black, rbox(0.22, 0.22, 0.06, 0.03), 0, 0, 0, Math.PI / 2, 0, 0);
  for (let i = 0; i < 5; i++) sk.add(rubber, tor(0.05 - i * 0.006, 0.012, 8, 20), 0, 0.04 + i * 0.022, 0, Math.PI / 2);
  sk.add(L(0x8a8a90, 0.4), cyl(0.014, 0.016, 0.3, 12), 0, 0.2, 0);
  // the grip: an ergonomic lathe, tilted forward
  const gp = [[0.0, 0], [0.035, 0.0], [0.042, 0.04], [0.038, 0.1], [0.044, 0.15], [0.04, 0.19], [0.0, 0.21]].map(([r, y]) => new THREE.Vector2(r, y));
  sk.add(black, new THREE.LatheGeometry(new THREE.SplineCurve(gp).getPoints(24), 20), 0, 0.33, 0, 0.12);
  sk.add(L(0xb8322a, 0.4), cyl(0.012, 0.012, 0.012, 12), 0.0, 0.545, 0.02);
  sk.add(L(0x4a4a50, 0.3), new THREE.ConeGeometry(0.008, 0.014, 8), 0.018, 0.535, 0.03);
  sk.add(L(0x4a4a50, 0.3), box(0.018, 0.04, 0.012), 0, 0.43, 0.05, 0.3);
  sk.build(stick);
  model.add(stick);
  // throttle beside it
  const thr = new THREE.Group();
  thr.position.set(-0.24, 0.1, 0.05);
  const tk = kit();
  tk.add(black, rbox(0.12, 0.26, 0.08, 0.02), 0, 0, 0, Math.PI / 2, 0, 0);
  tk.add(L(0x8a8a90, 0.4), box(0.016, 0.14, 0.016), 0, 0.1, -0.02, -0.35);
  tk.add(black, rbox(0.06, 0.07, 0.05, 0.015), 0, 0.17, -0.05);
  tk.build(thr);
  model.add(thr);
  // the flyby: a dark straight-winged attack jet, low and loud
  const plane = new THREE.Group();
  const pk = kit();
  const voidM = B(0x050505);
  pk.add(voidM, new THREE.CapsuleGeometry(0.12, 1.4, 4, 10), 0, 0, 0, Math.PI / 2);
  pk.add(voidM, box(2.6, 0.04, 0.38), 0, 0, 0.1);
  pk.add(voidM, box(0.9, 0.04, 0.22), 0, 0.12, 0.75);
  for (const sx of [-1, 1]) {
    pk.add(voidM, cyl(0.13, 0.13, 0.45, 12), sx * 0.3, 0.2, 0.45, Math.PI / 2);
    pk.add(voidM, box(0.03, 0.3, 0.22), sx * 0.45, 0.25, 0.78);
  }
  pk.build(plane);
  plane.visible = false;
  model.add(plane);
  return {
    model,
    onTake: () => {},
    animate: (t, since) => {
      stick.rotation.x = Math.sin(t * 0.9) * 0.08;
      if (since < 0 || since > 4) { plane.visible = false; return; }
      plane.visible = true;
      plane.position.set(-12 + since * 7, 6, -4 + since * 2);
      plane.rotation.y = Math.PI / 2 + 0.3;
    },
  };
}

function baofeng() {
  // a handheld transceiver standing on its plinth, rubber-duck antenna up
  const model = new THREE.Group();
  const radio = new THREE.Group();
  radio.position.y = 0.01;
  radio.rotation.x = -0.12;
  const k = kit();
  const body = L(0x1a1a1c, 0.3);
  const rubber = L(0x0e0e10, 0.2);
  const keyMat = L(0x3a3a3e, 0.35);
  k.add(body, rbox(0.12, 0.25, 0.05, 0.014), 0, 0.125, 0);
  k.add(body, rbox(0.11, 0.05, 0.045, 0.012), 0, 0.27, -0.002); // head
  k.add(L(0x0a0a0a, 0.2), rbox(0.09, 0.16, 0.02, 0.006), 0, 0.12, -0.03); // battery
  k.add(body, box(0.05, 0.08, 0.01), 0, 0.15, -0.045); // belt clip
  // keypad: 4 x 4
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) k.add(keyMat, rbox(0.018, 0.012, 0.006, 0.003), -0.03 + c * 0.02, 0.105 - r * 0.017, 0.026);
  // speaker grille: rows of slots
  for (let r = 0; r < 4; r++) k.add(rubber, box(0.07, 0.003, 0.003), 0, 0.035 + r * 0.008, 0.026);
  // knobs with ridges
  for (const [x, h] of [[0.03, 0.04], [-0.02, 0.03]]) {
    k.add(rubber, cyl(0.012, 0.012, h, 12), x, 0.3 + h / 2, 0);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add(rubber, box(0.003, h * 0.9, 0.004), x + Math.cos(a) * 0.012, 0.3 + h / 2, Math.sin(a) * 0.012, 0, -a, 0); }
  }
  // the rubber duck antenna, ribbed
  k.add(rubber, cyl(0.009, 0.014, 0.3, 12), -0.035, 0.45, 0);
  for (let i = 0; i < 10; i++) k.add(rubber, tor(0.0125 - i * 0.0004, 0.0025, 6, 12), -0.035, 0.32 + i * 0.026, 0, Math.PI / 2);
  k.add(L(0x8a1f1f, 0.35), rbox(0.008, 0.05, 0.02, 0.003), -0.063, 0.17, 0); // PTT
  k.build(radio);
  const lcd = screenCanvas(64, 28);
  const lcdMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.033), new THREE.MeshBasicMaterial({ map: lcd.tex }));
  lcdMesh.position.set(0, 0.205, 0.0255);
  const led = new THREE.Mesh(box(0.012, 0.006, 0.006), B(0x1a1a1a));
  led.position.set(0.035, 0.29, 0.022);
  radio.add(lcdMesh, led);
  model.add(radio);
  let on = false;
  let last = 0;
  const draw = (t) => {
    const g = lcd.g;
    g.fillStyle = on ? '#e88a2a' : '#1a1408';
    g.fillRect(0, 0, 64, 28);
    if (on) {
      g.fillStyle = '#2a1400';
      g.font = 'bold 12px monospace';
      g.fillText(Math.floor(t / 3) % 2 ? '146.520' : '145.500', 3, 13);
      g.font = '7px monospace';
      g.fillText('RX  CH01', 3, 24);
      g.fillRect(44, 18, Math.abs(Math.sin(t * 4)) * 16, 4);
    }
    lcd.tex.needsUpdate = true;
  };
  draw(0);
  return {
    model,
    onTake: () => (on = true),
    animate: (t) => {
      led.material.color.setHex(on && Math.sin(t * 6) > 0.5 ? 0xff3b3b : on ? 0x1f8a4c : 0x1a1a1a);
      if (t - last > 0.1) { last = t; draw(t); }
    },
  };
}

const BUILDERS = {
  controller: controllerAndDeck, server, gears, vr: vrSuite, radio: flipper,
  printer, circuit, flight: hotas, baofeng,
};

// Plinth height each relic sits on (the HOTAS is buried in sand instead).
export const RELIC_PLINTH = { flight: 0 };

export function buildRelicModel(id, stoneMat) {
  const stone = new THREE.MeshLambertMaterial({ map: stoneMat.map, color: 0xd8d4cc, emissive: 0x605c56, emissiveMap: stoneMat.map });
  const r = BUILDERS[id](stone);
  const seen = new Set();
  r.model.traverse((o) => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) {
      if (seen.has(m)) continue;
      seen.add(m);
      ps1ify(m);
      if (m.map) m.map.magFilter = m.map.minFilter = THREE.NearestFilter;
    }
  });
  return r;
}
