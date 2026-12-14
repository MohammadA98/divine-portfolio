import * as THREE from 'three';
import { lambert, basic } from './ps1.js';
import {
  rng, stoneTexture, sandTexture, columnTexture, robeTexture, metalTexture,
  ScreenTexture, glyphTexture,
} from './textures.js';
import { PROJECTS, RELICS } from './content.js';
import { buildFigure, FIGURE_LAYER } from './figure.js';
import { buildWires, buildScaryArm, buildSocket } from './props.js';
import { buildRuins } from './ruins.js';

const GREEN = 0x39ff8a;
const GREEN_DIM = 0x1f8a4c;
const RED = 0x8a1f1f;

export const ARC_CENTER = new THREE.Vector3(0, 0, -1.5);
const ARC_R = 7.6;

// Deterministic per-position jitter keeps shared seams closed while making
// stone look hand-hewn.
function roughen(geo, amount, seed = 1) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = Math.sin(v.x * 127.1 + v.y * 311.7 + v.z * 74.7 + seed * 13.3) * 43758.5453;
    const h2 = Math.sin(v.x * 269.5 + v.y * 183.3 + v.z * 246.1 + seed * 7.1) * 43758.5453;
    const h3 = Math.sin(v.x * 113.5 + v.y * 271.9 + v.z * 124.6 + seed * 3.7) * 43758.5453;
    v.x += (h - Math.floor(h) - 0.5) * amount;
    v.y += (h2 - Math.floor(h2) - 0.5) * amount;
    v.z += (h3 - Math.floor(h3) - 0.5) * amount;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

function diamondTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(11, 8);
  g.lineTo(8, 16);
  g.lineTo(5, 8);
  g.closePath();
  g.fill();
  g.globalAlpha = 0.5;
  g.beginPath();
  g.arc(8, 8, 3, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  return t;
}

function blobShadow(r) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 2, 16, 16, 16);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

export function buildWorld(scene) {
  const tex = {
    stone: stoneTexture(7),
    stone2: stoneTexture(21),
    sand: sandTexture(3, 18),
    column: columnTexture(11),
    robe: robeTexture(5),
    metal: metalTexture(13),
  };
  const mats = {
    stone: lambert({ map: tex.stone }),
    stoneLight: lambert({ map: tex.stone2, color: 0xd8d4cc }),
    sand: lambert({ map: tex.sand, color: 0xfaf6ee }),
    column: lambert({ map: tex.column }),
    robe: lambert({ map: tex.robe, color: 0xf2f0ea, emissive: 0x4a4a46 }),
    metal: lambert({ map: tex.metal, color: 0x555555 }),
    void: basic({ color: 0x000000 }),
    holo: basic({ color: GREEN, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    holoWire: basic({ color: GREEN, wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
    red: basic({ color: RED }),
  };

  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 7, 28);

  // ---- light: one hard key from the upper left, as in the photograph -------
  scene.add(new THREE.AmbientLight(0xffffff, 0.08));
  scene.add(new THREE.HemisphereLight(0xb4b4bc, 0x3a3630, 1.1));
  const key = new THREE.DirectionalLight(0xfff8ee, 2.4);
  key.position.set(-4, 8, 7); // upper left, slightly behind the viewer so the robe catches it
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9aa0a8, 0.35);
  rim.position.set(4, 3, 6);
  scene.add(rim);
  const screenLight = new THREE.PointLight(GREEN, 0.0, 4, 2);
  screenLight.position.set(-0.2, 1.5, -0.9);
  scene.add(screenLight);
  // figure-only lights (layer 1): a cool rim from the screen side so the
  // silhouette separates from the dark, and a soft fill from the viewer
  const figRim = new THREE.DirectionalLight(0xdde6ff, 0.9);
  figRim.position.set(-1.5, 3, -4);
  figRim.layers.set(FIGURE_LAYER);
  const figFill = new THREE.DirectionalLight(0xfff4e8, 0.25);
  figFill.position.set(3, 2, 5);
  figFill.layers.set(FIGURE_LAYER);
  scene.add(figRim, figFill);
  scene.traverse((o) => o.isLight && o !== figRim && o !== figFill && o.layers.enableAll());

  const interactive = []; // meshes the raycaster may hit; userData.kind/id
  const updaters = [];

  // ---- floor ---------------------------------------------------------------
  const floorGeo = new THREE.PlaneGeometry(70, 70, 48, 48);
  floorGeo.rotateX(-Math.PI / 2);
  {
    const p = floorGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const d = Math.hypot(x, z + 1.5);
      const dune = Math.sin(x * 0.4) * Math.cos(z * 0.33) * 0.12 + Math.sin(x * 1.3 + z) * 0.03;
      p.setY(i, d < 3 ? dune * 0.2 : dune);
    }
    floorGeo.computeVertexNormals();
  }
  scene.add(new THREE.Mesh(floorGeo, mats.sand));

  // Rubble: one instanced mesh, one draw call
  {
    const rand = rng(42);
    const geo = roughen(new THREE.IcosahedronGeometry(1, 0), 0.5, 3);
    const n = 140;
    const inst = new THREE.InstancedMesh(geo, mats.stoneLight, n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.4 + Math.pow(rand(), 0.7) * 13;
      const x = Math.sin(a) * r;
      const z = -1.5 + Math.cos(a) * r;
      // keep the walkway between camera and shrine clear
      if (z > -0.5 && x > -1.4 && x < 5) {
        // keep the camera's sightline clear: park the skipped instance below the floor
        // (an unset instance keeps an identity matrix and becomes a 2 m rock at the origin)
        inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, -50, 0));
        continue;
      }
      const s = 0.05 + Math.pow(rand(), 3) * 0.45;
      q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
      m4.compose(new THREE.Vector3(x, s * 0.3, z), q, new THREE.Vector3(s, s * (0.5 + rand() * 0.6), s));
      inst.setMatrixAt(i, m4);
    }
    scene.add(inst);
  }

  // ---- the shrine ------------------------------------------------------------
  const shrine = new THREE.Group();
  const block = mesh(roughen(new THREE.BoxGeometry(1.7, 2.3, 1.0, 4, 6, 3), 0.14, 2), mats.stone, -0.25, 1.15, -2.0);
  const boulder = mesh(roughen(new THREE.IcosahedronGeometry(0.62, 1), 0.3, 4), mats.stone, -0.62, 2.45, -2.3);
  boulder.scale.set(0.85, 0.75, 0.7);
  const frame = mesh(new THREE.BoxGeometry(0.95, 1.2, 0.1), mats.stoneLight, -0.22, 1.62, -1.47);
  const lintel = mesh(new THREE.BoxGeometry(1.1, 0.12, 0.18), mats.stoneLight, -0.22, 2.27, -1.44);
  const sill = mesh(new THREE.BoxGeometry(1.1, 0.1, 0.2), mats.stoneLight, -0.22, 0.98, -1.42);
  const colL = mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.2, 6), mats.stoneLight, -0.62, 1.62, -1.4);
  const colR = mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.2, 6), mats.stoneLight, 0.18, 1.62, -1.4);
  const screen = new ScreenTexture(96, 128);
  const screenMesh = mesh(new THREE.PlaneGeometry(0.62, 0.86), new THREE.MeshBasicMaterial({ map: screen.texture }), -0.22, 1.62, -1.415);
  const ledge = mesh(roughen(new THREE.BoxGeometry(1.4, 0.1, 0.55, 3, 1, 2), 0.03, 9), mats.stone, -0.1, 0.8, -1.25);
  const machine = mesh(new THREE.BoxGeometry(0.34, 0.2, 0.26), mats.metal, -0.5, 0.95, -1.3);
  const mscreen = mesh(new THREE.PlaneGeometry(0.16, 0.09), basic({ color: GREEN_DIM }), -0.46, 0.98, -1.165);
  const keyboard = mesh(new THREE.BoxGeometry(0.46, 0.04, 0.17), mats.metal, 0.0, 0.87, -1.12);
  keyboard.rotation.x = 0.12;
  const knob = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 5), mats.metal, 0.3, 0.9, -1.2);
  shrine.add(block, boulder, frame, lintel, sill, colL, colR, screenMesh, ledge, machine, mscreen, keyboard, knob);
  scene.add(shrine);
  for (const m of [block, frame, screenMesh, ledge, machine, keyboard]) {
    m.userData = { kind: 'shrine', id: 'terminal' };
    interactive.push(m);
  }
  const shrineShadow = blobShadow(1.4);
  shrineShadow.position.set(-0.2, 0.02, -1.6);
  scene.add(shrineShadow);

  // ---- the robed figure (Mohammad): high detail, full resolution ------------
  const figure = new THREE.Group();
  figure.position.set(0.25, 0, -0.3);
  figure.rotation.y = 0.18;
  const fig = buildFigure();
  figure.add(fig.group);
  const figShadow = blobShadow(0.85);
  figure.add(figShadow);
  scene.add(figure);
  fig.group.traverse((o) => {
    if (o.isMesh) {
      o.userData = { kind: 'figure', id: 'figure' };
      interactive.push(o);
    }
  });
  let typing = true;
  figure.userData.hood = fig.hood;
  figure.userData.setTyping = (v) => (typing = v);
  updaters.push((t) => fig.update(t, typing));

  // ---- background architecture fading into fog --------------------------------
  {
    // the tall column and the slab from the wallpaper
    const tall = mesh(new THREE.CylinderGeometry(0.42, 0.48, 5.5, 16), mats.column, 5.2, 2.75, -10.5);
    const cap = mesh(roughen(new THREE.BoxGeometry(1.2, 0.4, 1.2, 2, 1, 2), 0.1, 12), mats.stoneLight, 5.2, 5.6, -10.5);
    scene.add(tall, cap);
    const slab = mesh(roughen(new THREE.BoxGeometry(1.0, 2.2, 0.4, 3, 6, 1), 0.1, 14), mats.stoneLight, 10.5, 1.0, 1.8);
    slab.rotation.y = -0.5;
    scene.add(slab);
  }

  // ---- project pillars on a horseshoe behind the shrine ----------------------
  const pillars = [];
  const order = ['stock', 'sentiment', 'torrent', 'homepi', 'vrcv', 'arm', 'bee', 'glados', 'asl', 'ferry', 'workstation', 'digits'];
  const angles = order.map((_, i) => THREE.MathUtils.degToRad(-86 + (i * 172) / (order.length - 1)));
  const ARCHIVE = ['stock', 'sentiment', 'digits']; // coursework: shorter, older pillars
  const pillarGeoCache = {};
  order.forEach((id, i) => {
    const proj = PROJECTS.find((p) => p.id === id);
    const a = angles[i];
    const x = ARC_CENTER.x + Math.sin(a) * ARC_R;
    const z = ARC_CENTER.z - Math.cos(a) * ARC_R;
    const h = id === 'bee' ? 3.9 : ARCHIVE.includes(id) ? 1.5 + ((i * 13) % 5) / 10 : 2.3 + ((i * 37) % 10) / 10;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -a;

    const plinth = mesh(roughen(new THREE.BoxGeometry(1.3, 0.35, 1.3, 2, 1, 2), 0.06, i + 30), mats.stoneLight, 0, 0.17, 0);
    const shaftGeo = pillarGeoCache[h] || roughen(new THREE.CylinderGeometry(0.42, 0.46, h, 16, 4), 0.04, i + 50);
    // break the top into a jagged edge
    {
      const p = shaftGeo.attributes.position;
      for (let k = 0; k < p.count; k++) {
        if (p.getY(k) > h / 2 - 0.01) p.setY(k, h / 2 - Math.abs(Math.sin(k * 2.3 + i)) * 0.25);
      }
      shaftGeo.computeVertexNormals();
    }
    const shaft = mesh(shaftGeo, mats.column, 0, 0.35 + h / 2, 0);
    // a band of green that lights when the inscription has been read
    const bandMat = basic({ color: 0x0f2f1d });
    const band = mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 16, 1, true), bandMat, 0, 0.7, 0);
    g.add(plinth, shaft, band);

    // the hologram that floats above
    const holo = buildHologram(id, mats);
    holo.position.y = 0.35 + h + 0.75;
    g.add(holo);
    // tablet facing the sanctum
    const tablet = mesh(new THREE.PlaneGeometry(0.42, 0.52), new THREE.MeshBasicMaterial({ map: glyphTexture(proj.glyph, proj.name) }), 0, 1.35, 0.44);
    g.add(tablet);
    const sh = blobShadow(1.0);
    g.add(sh);
    scene.add(g);

    // inscription line through the sand to the shrine
    const from = new THREE.Vector3(x, 0.04, z);
    const to = new THREE.Vector3(-0.2, 0.04, -1.6);
    const len = from.distanceTo(to) - 1.2;
    const lineGeo = new THREE.PlaneGeometry(0.05, 1);
    lineGeo.rotateX(-Math.PI / 2);
    lineGeo.translate(0, 0, -0.5);
    const lineMat = basic({ color: GREEN, transparent: true, opacity: 0.0 });
    const line = new THREE.Mesh(lineGeo, lineMat);
    line.position.copy(from).lerp(to, 0.12);
    line.lookAt(to.x, 0.04, to.z);
    line.rotateY(Math.PI);
    line.scale.z = 0.001;
    scene.add(line);

    for (const m of [plinth, shaft, tablet, ...holo.children]) {
      m.userData = { kind: 'pillar', id };
      interactive.push(m);
    }
    // invisible, generous hit box: phones need fat targets
    const hit = mesh(new THREE.CylinderGeometry(0.9, 0.9, h + 2.4, 6), new THREE.MeshBasicMaterial({ visible: false }), 0, (h + 2.4) / 2, 0);
    hit.userData = { kind: 'pillar', id };
    g.add(hit);
    interactive.push(hit);

    const state = { lit: 0, target: 0 };
    updaters.push((t, dt) => {
      holo.rotation.y = t * 0.5 + i;
      holo.position.y = 0.35 + h + 0.75 + Math.sin(t * 1.4 + i) * 0.06;
      holo.userData.animate?.(t);
      state.lit += (state.target - state.lit) * Math.min(1, dt * 1.5);
      line.scale.z = Math.max(0.001, state.lit * len);
      lineMat.opacity = state.lit * 0.85;
      bandMat.color.setHex(state.target ? GREEN : 0x0f2f1d);
    });

    pillars.push({
      id, proj, group: g, angle: a, height: h,
      top: new THREE.Vector3(x, 0.35 + h + 0.75, z),
      focus: new THREE.Vector3(x, 0.35 + h * 0.6, z),
      setRead: () => (state.target = 1),
    });
  });

  // ---- relics ------------------------------------------------------------------
  const relicSpots = {
    gears: [100, 6.0], vr: [128, 9.0], printer: [163, 11.0], controller: [198, 10.5],
    radio: [233, 9.0], server: [265, 6.6], circuit: [-40, 10.6], flight: [40, 10.6], baofeng: [282, 10.2],
  };
  const glintTex = { red: diamondTexture('#ff3b3b'), green: diamondTexture('#39ff8a') };
  const relics = RELICS.map((r, i) => {
    const [deg, rad] = relicSpots[r.id];
    const a = THREE.MathUtils.degToRad(deg);
    const x = ARC_CENTER.x + Math.sin(a) * rad;
    const z = ARC_CENTER.z - Math.cos(a) * rad;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -a + Math.PI; // face the sanctum
    const { group: model, onTake, animate } = buildRelic(r.id, mats);
    g.add(model);
    const sh = blobShadow(0.6);
    g.add(sh);
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex.red, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glint.scale.set(0.45, 0.45, 1);
    glint.position.y = 1.4;
    g.add(glint);
    const hit = mesh(new THREE.SphereGeometry(0.85, 6, 4), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.6, 0);
    g.add(hit);
    scene.add(g);
    for (const m of [hit, ...model.children]) {
      m.userData = { kind: 'relic', id: r.id };
      interactive.push(m);
    }
    let taken = false;
    let takenAt = 0;
    updaters.push((t) => {
      const phase = (t + i * 0.53) % 4;
      glint.material.opacity = taken ? 0.25 + Math.sin(t * 2 + i) * 0.1 : phase < 0.35 ? 1 : 0.4 + Math.sin(t * 3 + i) * 0.15;
      glint.material.rotation = phase * 0.4;
      animate?.(t, taken ? t - takenAt : -1);
    });
    return {
      id: r.id, data: r, group: g,
      focus: new THREE.Vector3(x, 0.55, z),
      angle: a, radius: rad,
      take: (t) => {
        if (taken) return;
        taken = true;
        takenAt = t;
        glint.material.map = glintTex.green;
        onTake?.();
      },
    };
  });

  // ---- the hollow on the shrine, the cables, the arm ---------------------------
  const socket = buildSocket(scene, new THREE.Vector3(0.12, 2.3, -1.85), RELICS.length);
  socket.parts.forEach((m) => interactive.push(m));
  updaters.push((t, dt) => socket.update(t, dt));
  const armBase = new THREE.Vector3(1.15, 0, -0.62);
  // the ancient place around it all; built before the cables so they can run through it
  const home = new THREE.Vector3(2.6, 0, 3.7);
  const ruins = buildRuins(scene, {
    avoid: [
      ...pillars.map((p) => ({ x: p.group.position.x, z: p.group.position.z, r: 1.4 })),
      ...relics.map((r) => ({ x: r.group.position.x, z: r.group.position.z, r: 1.6 })),
      { x: armBase.x, z: armBase.z, r: 0.8 }, { x: 1.0, z: -1.5, r: 0.8 },
      { x: -0.25, z: -2.0, r: 1.5 }, { x: 0.25, z: -0.3, r: 1.0 },
      { x: 5.2, z: -10.5, r: 1.2 }, { x: 10.5, z: 1.8, r: 1.2 },
    ],
    lanes: [
      [home, ARC_CENTER, 1.6],
      ...relics.map((r) => [ARC_CENTER, r.group.position, 0.8]),
      ...pillars.map((p) => [ARC_CENTER, p.group.position, 0.6]),
    ],
  });
  updaters.push((t, dt) => ruins.update(t, dt));
  buildWires(scene, { shrine: new THREE.Vector3(-0.2, 0, -1.6), pillars, relics, armBase, anchors: ruins.anchors });
  // the arm's workbench: a stone slab with a circuit board and a robotic hand it is assembling
  const bench = new THREE.Group();
  bench.position.set(1.0, 0, -1.5);
  bench.rotation.y = -0.35;
  const slab = mesh(roughen(new THREE.BoxGeometry(0.62, 0.78, 0.48, 2, 2, 2), 0.03, 17), mats.stone, 0, 0.39, 0);
  const pcbMat = lambert({ color: 0x0f3a22, emissive: 0x06200f });
  const pcb = mesh(new THREE.BoxGeometry(0.4, 0.015, 0.3), pcbMat, 0, 0.787, 0);
  const chipMat = basic({ color: 0x111111 });
  const traceMat = basic({ color: 0x2a8a4c });
  for (const [x, z, w, d] of [[-0.11, -0.06, 0.07, 0.07], [0.05, 0.08, 0.1, 0.05], [0.13, -0.08, 0.05, 0.05]]) bench.add(mesh(new THREE.BoxGeometry(w, 0.02, d), chipMat, x, 0.8, z));
  for (let k = 0; k < 6; k++) bench.add(mesh(new THREE.BoxGeometry(0.3, 0.002, 0.006), traceMat, 0, 0.796, -0.12 + k * 0.045));
  // the hand: palm, three-segment fingers and a thumb, half-built, lying on the board
  const boneMat = lambert({ color: 0x9a9a9e, emissive: 0x222222 });
  const jointMat = lambert({ color: 0x1c1c1c, emissive: 0x0a0a0a });
  const handG = new THREE.Group();
  handG.position.set(0.02, 0.81, 0.02);
  handG.rotation.y = 0.5;
  handG.add(mesh(new THREE.BoxGeometry(0.11, 0.025, 0.12), boneMat));
  const wristJoint = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), jointMat, 0, 0, 0.08);
  wristJoint.rotation.x = Math.PI / 2;
  handG.add(wristJoint);
  const fingersBuilt = [3, 3, 2, 1]; // the last fingers are still missing segments
  fingersBuilt.forEach((segs, f) => {
    let z = -0.06;
    for (let k = 0; k < segs; k++) {
      handG.add(mesh(new THREE.BoxGeometry(0.018, 0.018, 0.035), boneMat, -0.04 + f * 0.027, 0.003, z - 0.018));
      handG.add(mesh(new THREE.BoxGeometry(0.022, 0.012, 0.01), jointMat, -0.04 + f * 0.027, 0.004, z - 0.038));
      z -= 0.042;
    }
  });
  const thumb = mesh(new THREE.BoxGeometry(0.018, 0.018, 0.05), boneMat, 0.07, 0.003, -0.01);
  thumb.rotation.y = -0.7;
  handG.add(thumb);
  // a few loose finger segments waiting to be attached
  for (let k = 0; k < 3; k++) {
    const seg = mesh(new THREE.BoxGeometry(0.018, 0.018, 0.035), boneMat, -0.14 + k * 0.03, 0.81, 0.1);
    seg.rotation.y = k * 0.9;
    bench.add(seg);
  }
  bench.add(slab, pcb, handG);
  bench.traverse((o) => { if (o.isMesh) o.userData = { kind: 'arm' }; });
  interactive.push(slab);
  scene.add(bench);
  const workPoint = new THREE.Vector3(0.06, 0.84, -0.02).applyMatrix4((bench.updateMatrixWorld(), bench.matrixWorld));
  const arm = buildScaryArm(scene, { base: armBase, target: workPoint });
  arm.parts.forEach((m) => interactive.push(m));

  // ---- hidden glyph under the shrine ---------------------------------------------
  const secretMat = new THREE.MeshBasicMaterial({ map: glyphTexture('𐤌', 'MEM', '#b02828', true), transparent: true, opacity: 0, depthWrite: false });
  const secret = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), secretMat);
  secret.rotation.x = -Math.PI / 2;
  secret.position.set(-1.15, 0.05, -0.45);
  secret.rotation.z = 0.3;
  scene.add(secret);

  // ---- dust drifting through the key light -----------------------------------
  {
    const n = 220;
    const pos = new Float32Array(n * 3);
    const rand = rng(5);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rand() - 0.5) * 9;
      pos[i * 3 + 1] = rand() * 5;
      pos[i * 3 + 2] = -1.5 + (rand() - 0.5) * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbbbbbb, size: 1, sizeAttenuation: false, transparent: true, opacity: 0.45 }));
    scene.add(dust);
    updaters.push((t, dt) => {
      const p = geo.attributes.position;
      for (let i = 0; i < n; i++) {
        let y = p.getY(i) - dt * 0.05;
        if (y < 0) y = 5;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.02);
      }
      p.needsUpdate = true;
    });
  }


  // solid world geometry also goes on layer 2, the depth pre-pass that lets
  // the shrine and the arm hide the full-res figure correctly
  scene.traverse((o) => {
    if (o.isMesh && o.layers.isEnabled(0) && !o.material.transparent && o.material.visible !== false && o.material.colorWrite !== false) o.layers.enable(2);
  });

  let awake = false;
  let alarm = false;
  return {
    interactive,
    socket,
    arm,
    keyLight: key,
    setAlarm(on) {
      alarm = on;
      screen.setAlarm(on);
      mscreen.material.color.setHex(on ? 0xff2020 : awake ? GREEN : GREEN_DIM);
      screenLight.color.setHex(on ? 0xff2020 : GREEN);
      screenLight.intensity = on ? 4 : awake ? 3 : 0;
    },
    pillars,
    relics,
    figure,
    screen,
    shrineFocus: new THREE.Vector3(-0.22, 1.5, -1.45),
    figureFocus: new THREE.Vector3(0.25, 1.0, -0.35),
    wake() {
      awake = true;
      screenLight.intensity = 3;
      mscreen.material.color.setHex(GREEN);
    },
    revealSecret() {
      secretMat.opacity = 0.0001;
      updaters.push((t, dt) => {
        secretMat.opacity = Math.min(0.9, secretMat.opacity + dt * 0.3);
      });
    },
    setWireframe(on) {
      scene.traverse((o) => {
        if (o.isMesh && o.material && !o.material.transparent && o.material.wireframe !== undefined && o.material.visible !== false) o.material.wireframe = on;
      });
    },
    update(t, dt) {
      for (const u of updaters) u(t, dt);
      if (alarm) screenLight.intensity = 3 + Math.sin(t * 8) * 2.5;
      else if (awake) screenLight.intensity = 2.5 + Math.sin(t * 20) * 0.2;
    },
  };
}

// ---------------------------------------------------------------------------
// Holograms: tiny animated green models made of primitives
// ---------------------------------------------------------------------------
function buildHologram(id, mats) {
  const g = new THREE.Group();
  const s = mats.holo;
  const w = mats.holoWire;
  switch (id) {
    case 'bee': {
      const hex = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 6);
      const pts = [[0, 0], [0.28, 0], [-0.28, 0], [0.14, 0.24], [-0.14, 0.24], [0.14, -0.24], [-0.14, -0.24]];
      pts.forEach(([x, y], k) => {
        const m = mesh(hex, k === 0 ? s : w, x, y, 0);
        m.rotation.x = Math.PI / 2;
        m.rotation.y = Math.PI / 6;
        g.add(m);
      });
      g.userData.animate = (t) => g.children.forEach((c, k) => (c.position.z = Math.sin(t * 2 + k) * 0.04));
      break;
    }
    case 'arm': {
      const base = mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.08, 8), w, 0, -0.3, 0);
      const j1 = new THREE.Group(); j1.position.y = -0.26;
      const l1 = mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), s, 0, 0.16, 0);
      const j2 = new THREE.Group(); j2.position.y = 0.32;
      const l2 = mesh(new THREE.BoxGeometry(0.05, 0.28, 0.05), s, 0, 0.14, 0);
      const j3 = new THREE.Group(); j3.position.y = 0.28;
      const f1 = mesh(new THREE.BoxGeometry(0.02, 0.1, 0.02), w, -0.03, 0.05, 0);
      const f2 = mesh(new THREE.BoxGeometry(0.02, 0.1, 0.02), w, 0.03, 0.05, 0);
      j3.add(f1, f2); j2.add(l2, j3); j1.add(l1, j2);
      g.add(base, j1);
      g.userData.animate = (t) => {
        j1.rotation.z = Math.sin(t * 0.9) * 0.5;
        j2.rotation.z = 0.9 + Math.sin(t * 1.3) * 0.5;
        j3.rotation.z = Math.sin(t * 1.7) * 0.4;
        f1.position.x = -0.03 - Math.max(0, Math.sin(t * 2)) * 0.02;
        f2.position.x = 0.03 + Math.max(0, Math.sin(t * 2)) * 0.02;
      };
      break;
    }
    case 'glados': {
      const shell = mesh(new THREE.IcosahedronGeometry(0.28, 1), w);
      const eye = mesh(new THREE.SphereGeometry(0.08, 8, 6), s, 0, 0, 0.22);
      g.add(shell, eye);
      g.userData.animate = (t) => {
        eye.scale.setScalar(0.8 + Math.abs(Math.sin(t * 3)) * 0.3);
      };
      break;
    }
    case 'homepi': {
      const house = mesh(new THREE.BoxGeometry(0.3, 0.22, 0.26), w, 0, -0.05, 0);
      const roof = mesh(new THREE.ConeGeometry(0.26, 0.18, 4), s, 0, 0.15, 0);
      roof.rotation.y = Math.PI / 4;
      const rings = [0, 1, 2].map(() => {
        const r = mesh(new THREE.RingGeometry(0.3, 0.32, 16), mats.holoWire.clone());
        r.rotation.x = -Math.PI / 2;
        r.position.y = -0.16;
        return r;
      });
      g.add(house, roof, ...rings);
      g.userData.animate = (t) => rings.forEach((r, k) => {
        const p = (t * 0.6 + k / 3) % 1;
        r.scale.setScalar(0.6 + p * 1.6);
        r.material.opacity = 0.7 * (1 - p);
      });
      break;
    }
    case 'ferry': {
      const hull = mesh(new THREE.CylinderGeometry(0.28, 0.12, 0.12, 4, 1), w, 0, -0.12, 0);
      hull.scale.set(1.4, 1, 0.5);
      hull.rotation.y = Math.PI / 4;
      const card = mesh(new THREE.PlaneGeometry(0.16, 0.22), basic({ color: 0xff3b3b, side: THREE.DoubleSide }), 0, 0.1, 0);
      const mast = mesh(new THREE.BoxGeometry(0.015, 0.3, 0.015), s, 0.12, 0.08, 0);
      g.add(hull, card, mast);
      g.userData.animate = (t) => {
        g.rotation.z = Math.sin(t * 1.5) * 0.12;
        card.rotation.y = t * 2;
      };
      break;
    }
    case 'workstation': {
      const panes = [[-0.14, 0.1, 0.24, 0.16], [0.14, 0.1, 0.24, 0.16], [-0.14, -0.1, 0.24, 0.16], [0.14, -0.1, 0.24, 0.16]].map(
        ([x, y, ww, hh], k) => mesh(new THREE.PlaneGeometry(ww, hh), k === 0 ? s : w, x, y, 0)
      );
      g.add(...panes);
      const slots = panes.map((p) => p.position.clone());
      g.userData.animate = (t) => {
        const shift = Math.floor(t / 2) % 4;
        panes.forEach((p, k) => p.position.lerp(slots[(k + shift) % 4], 0.08));
      };
      break;
    }
    case 'asl': {
      // a hand cycling through fingerspelled letters, with a subtitle bar
      const palm = mesh(new THREE.BoxGeometry(0.2, 0.22, 0.05), s, 0, -0.05, 0);
      const fingers = [-0.075, -0.025, 0.025, 0.075].map((x) => {
        const f = new THREE.Group();
        f.position.set(x, 0.06, 0);
        f.add(mesh(new THREE.BoxGeometry(0.04, 0.16, 0.04), w, 0, 0.08, 0));
        return f;
      });
      const thumb = new THREE.Group();
      thumb.position.set(-0.11, -0.06, 0);
      thumb.add(mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), w, 0, 0.06, 0));
      const bar = mesh(new THREE.PlaneGeometry(0.46, 0.05), s, 0, -0.32, 0);
      g.add(palm, ...fingers, thumb, bar);
      const poses = [[1, 1, 1, 1, 0.2], [0, 0, 0, 0, 1], [1, 0, 0, 0, 0], [1, 1, 0, 0, 0.4], [0, 0, 0, 1, 0.3], [1, 1, 1, 0, 0]];
      g.userData.animate = (t) => {
        const ps = poses[Math.floor(t / 1.2) % poses.length];
        fingers.forEach((f, k) => (f.rotation.x += ((ps[k] ? 0 : 2.2) - f.rotation.x) * 0.2));
        thumb.rotation.z += ((ps[4] > 0.5 ? -0.4 : -1.3) - thumb.rotation.z) * 0.2;
        bar.scale.x = 0.3 + ((t / 1.2) % 1) * 0.7;
      };
      break;
    }
    case 'vrcv': {
      // a headset, and a detection box locking onto something in the room
      const visor = mesh(new THREE.BoxGeometry(0.34, 0.16, 0.14), w, 0, 0.1, 0);
      const lensL = mesh(new THREE.TorusGeometry(0.045, 0.012, 4, 10), s, -0.07, 0.1, 0.08);
      const lensR = mesh(new THREE.TorusGeometry(0.045, 0.012, 4, 10), s, 0.07, 0.1, 0.08);
      const strap = mesh(new THREE.TorusGeometry(0.19, 0.012, 4, 16), w, 0, 0.1, -0.06);
      strap.rotation.x = Math.PI / 2;
      const obj = mesh(new THREE.TetrahedronGeometry(0.07, 0), s, 0, -0.2, 0.05);
      const box = mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), w, 0, -0.2, 0.05);
      g.add(visor, lensL, lensR, strap, obj, box);
      g.userData.animate = (t) => {
        obj.rotation.set(t, t * 1.3, 0);
        const lock = (t % 2.5) / 2.5;
        box.scale.setScalar(1.6 - Math.min(1, lock * 2) * 0.6);
        box.visible = Math.floor(t * 8) % 2 === 0 || lock > 0.5;
      };
      break;
    }
    case 'digits': {
      // a 5x7 dot-matrix oracle counting 0 to 9
      const FONT = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11111000100010000010000011000101110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100'];
      const cells = [];
      for (let k = 0; k < 35; k++) {
        const c = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), s, ((k % 5) - 2) * 0.065, (3 - Math.floor(k / 5)) * 0.065, 0);
        cells.push(c);
        g.add(c);
      }
      g.userData.animate = (t) => {
        const d = FONT[Math.floor(t / 1.1) % 10];
        cells.forEach((c, k) => (c.visible = d[k] === '1'));
      };
      break;
    }
    case 'sentiment': {
      // a balance weighing a good review against a bad one
      const post = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 4), w, 0, -0.1, 0);
      const beam = new THREE.Group();
      beam.position.y = 0.08;
      beam.add(mesh(new THREE.BoxGeometry(0.5, 0.02, 0.02), s));
      const pos = mesh(new THREE.SphereGeometry(0.06, 6, 4), s, -0.23, -0.07, 0);
      const neg = mesh(new THREE.SphereGeometry(0.06, 6, 4), basic({ color: 0xff3b3b }), 0.23, -0.07, 0);
      beam.add(pos, neg);
      g.add(post, beam);
      g.userData.animate = (t) => (beam.rotation.z = Math.sin(t * 1.3) * 0.35);
      break;
    }
    case 'stock': {
      // a price line drawing itself, with three forecasts fanning out
      const pts = [];
      for (let k = 0; k < 14; k++) pts.push(new THREE.Vector3(-0.3 + k * 0.045, Math.sin(k * 0.9) * 0.05 + k * 0.012 - 0.1, 0));
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: GREEN }));
      const head = mesh(new THREE.SphereGeometry(0.025, 6, 4), s);
      const fans = [0.25, 0.1, -0.05].map((dy) => {
        const fg = new THREE.BufferGeometry().setFromPoints([pts[13], pts[13].clone().add(new THREE.Vector3(0.22, dy, 0))]);
        return new THREE.Line(fg, new THREE.LineBasicMaterial({ color: GREEN_DIM }));
      });
      g.add(line, head, ...fans);
      g.userData.animate = (t) => {
        const n = 2 + Math.floor((t * 6) % 13);
        lineGeo.setDrawRange(0, n);
        head.position.copy(pts[n - 1]);
        fans.forEach((f) => (f.visible = n >= 13));
      };
      break;
    }
    case 'torrent': {
      const tunnel = mesh(new THREE.TorusGeometry(0.26, 0.05, 6, 16), w);
      const chest = mesh(new THREE.BoxGeometry(0.16, 0.12, 0.1), s);
      g.add(tunnel, chest);
      g.userData.animate = (t) => {
        tunnel.rotation.x = t * 1.2;
        chest.rotation.y = -t * 2;
      };
      break;
    }
  }
  return g;
}

// ---------------------------------------------------------------------------
// Relics: each interest as a small low-poly offering in the dark
// ---------------------------------------------------------------------------
function buildRelic(id, sharedMats) {
  // relics sit far from the key light; give them a faint self-glow so they
  // read in close-up without adding per-relic lights
  const mats = {
    ...sharedMats,
    stoneLight: lambert({ map: sharedMats.stoneLight.map, color: 0xd8d4cc, emissive: 0xd0ccc4, emissiveMap: sharedMats.stoneLight.map, side: THREE.DoubleSide }),
    metal: lambert({ map: sharedMats.metal.map, color: 0x888888, emissive: 0x9a9aa0 }),
  };
  const g = new THREE.Group();
  const greenMat = () => basic({ color: 0x1a1a1a });
  let onTake = null;
  let animate = null;
  const plinth = mesh(roughen(new THREE.BoxGeometry(0.7, 0.25, 0.7, 2, 1, 2), 0.05, id.length * 3), mats.stoneLight, 0, 0.12, 0);
  switch (id) {
    case 'server': {
      const rack = mesh(new THREE.BoxGeometry(0.5, 0.75, 0.4), mats.metal, 0, 0.62, 0);
      const leds = [];
      for (let k = 0; k < 3; k++) {
        const led = mesh(new THREE.BoxGeometry(0.05, 0.03, 0.01), greenMat(), -0.15 + k * 0.08, 0.85 - k * 0.0, 0.205);
        leds.push(led);
        for (let r = 1; r < 3; r++) {
          const l2 = mesh(new THREE.BoxGeometry(0.05, 0.03, 0.01), greenMat(), -0.15 + k * 0.08, 0.85 - r * 0.2, 0.205);
          leds.push(l2);
        }
      }
      g.add(plinth, rack, ...leds);
      let on = false;
      onTake = () => (on = true);
      animate = (t) => {
        if (!on) return;
        leds.forEach((l, k) => l.material.color.setHex(Math.sin(t * 8 + k * 1.7) > 0 ? 0x39ff8a : 0x0f2f1d));
      };
      break;
    }
    case 'gears': {
      // brass lamp that lights itself: automation anticipates you
      const body = mesh(new THREE.SphereGeometry(0.16, 8, 6), lambert({ color: 0x8a7a4a }), 0, 0.42, 0);
      body.scale.set(1.5, 0.7, 1);
      const spout = mesh(new THREE.ConeGeometry(0.05, 0.25, 6), lambert({ color: 0x8a7a4a }), 0.25, 0.46, 0);
      spout.rotation.z = -1.2;
      const flame = mesh(new THREE.ConeGeometry(0.04, 0.12, 5), basic({ color: 0x39ff8a, transparent: true, opacity: 0 }), 0.36, 0.56, 0);
      const cog = mesh(new THREE.TorusGeometry(0.14, 0.03, 4, 10), mats.metal, -0.05, 0.42, -0.25);
      g.add(plinth, body, spout, flame, cog);
      let lit = false;
      onTake = () => (lit = true);
      animate = (t) => {
        cog.rotation.z = t * (lit ? 3 : 0.4);
        flame.material.opacity = lit ? 0.8 + Math.sin(t * 17) * 0.2 : 0;
        flame.scale.y = 1 + Math.sin(t * 13) * 0.2;
      };
      break;
    }
    case 'vr': {
      const neck = mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.25, 8), mats.stoneLight, 0, 0.38, 0);
      const head = new THREE.Group();
      head.position.y = 0.68;
      const skull = mesh(roughen(new THREE.SphereGeometry(0.18, 8, 6), 0.03, 4), mats.stoneLight);
      skull.scale.set(0.9, 1.15, 1);
      const visor = mesh(new THREE.BoxGeometry(0.3, 0.12, 0.14), mats.metal, 0, 0.03, 0.14);
      const lens = mesh(new THREE.PlaneGeometry(0.22, 0.05), greenMat(), 0, 0.03, 0.212);
      const strap = mesh(new THREE.TorusGeometry(0.19, 0.02, 4, 12), mats.metal, 0, 0.03, 0);
      strap.rotation.x = Math.PI / 2;
      head.add(skull, visor, lens, strap);
      // two ring controllers resting on the plinth
      const ctrls = [-1, 1].map((sx) => {
        const c = new THREE.Group();
        c.position.set(sx * 0.24, 0.3, 0.12);
        const ringC = mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 10), mats.metal);
        ringC.rotation.x = Math.PI / 2 - 0.4;
        const handle = mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.1, 6), mats.metal, 0, -0.05, -0.02);
        handle.rotation.x = 0.4;
        c.add(ringC, handle);
        return c;
      });
      g.add(plinth, neck, head, ...ctrls);
      let on = false;
      onTake = () => { on = true; lens.material.color.setHex(0x39ff8a); };
      animate = (t) => (head.rotation.y = Math.sin(t * 0.7) * (on ? 0.9 : 0.15));
      break;
    }
    case 'radio': {
      const box = mesh(new THREE.BoxGeometry(0.28, 0.14, 0.1), lambert({ color: 0xdddddd }), 0, 0.32, 0);
      const screen = mesh(new THREE.PlaneGeometry(0.1, 0.06), basic({ color: 0x8a4a00 }), -0.04, 0.33, 0.051);
      const whip = mesh(new THREE.CylinderGeometry(0.006, 0.012, 1.2, 4), mats.metal, 0.11, 0.95, 0);
      const tip = mesh(new THREE.SphereGeometry(0.03, 6, 4), greenMat(), 0.11, 1.56, 0);
      g.add(plinth, box, screen, whip, tip);
      let on = false;
      onTake = () => (on = true);
      animate = (t) => {
        tip.material.color.setHex(on && Math.sin(t * 12) > 0.3 ? 0x39ff8a : 0x1a1a1a);
        whip.rotation.z = Math.sin(t * 1.1) * 0.03;
      };
      break;
    }
    case 'printer': {
      const frameMat = mats.metal;
      const legs = [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].map(([x, z]) => mesh(new THREE.BoxGeometry(0.04, 0.9, 0.04), frameMat, x, 0.7, z));
      const top = mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), frameMat, 0, 1.15, 0);
      const head = mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), frameMat, 0, 1.05, 0);
      const nozzle = mesh(new THREE.ConeGeometry(0.025, 0.06, 4), basic({ color: 0x8a1f1f }), 0, 0.97, 0);
      nozzle.rotation.x = Math.PI;
      const amphora = mesh(
        new THREE.LatheGeometry([[0.0, 0], [0.12, 0.01], [0.18, 0.12], [0.16, 0.25], [0.09, 0.32], [0.08, 0.38]].map(([r, y]) => new THREE.Vector2(r, y)), 10),
        mats.stoneLight, 0, 0.25, 0
      );
      g.add(plinth, ...legs, top, head, nozzle, amphora);
      let layers = 0.55;
      amphora.scale.y = layers;
      onTake = () => (layers = 1);
      animate = (t) => {
        head.position.x = Math.sin(t * 3) * 0.12;
        nozzle.position.x = head.position.x;
        amphora.scale.y += (layers - amphora.scale.y) * 0.02;
      };
      break;
    }
    case 'circuit': {
      const tablet = mesh(roughen(new THREE.BoxGeometry(0.7, 0.9, 0.12, 2, 2, 1), 0.04, 8), mats.stoneLight, 0, 0.7, 0);
      tablet.rotation.x = -0.15;
      const c = document.createElement('canvas');
      c.width = 64; c.height = 48;
      const cg = c.getContext('2d');
      const ctex = new THREE.CanvasTexture(c);
      ctex.magFilter = ctex.minFilter = THREE.NearestFilter;
      const scope = mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshBasicMaterial({ map: ctex }), 0, 0.75, 0.075);
      scope.rotation.x = -0.15;
      g.add(plinth, tablet, scope);
      let wave = 0;
      onTake = () => (wave = 1);
      let last = 0;
      animate = (t) => {
        if (t - last < 0.1) return;
        last = t;
        if (wave) wave = 1 + (Math.floor(t / 2) % 3);
        cg.fillStyle = '#041008';
        cg.fillRect(0, 0, 64, 48);
        cg.strokeStyle = wave ? '#39ff8a' : '#1f8a4c';
        cg.beginPath();
        for (let x = 0; x < 64; x++) {
          const ph = x / 10 + t * 4;
          let y = Math.sin(ph);
          if (wave === 2) y = Math.sign(y);
          if (wave === 3) y = ((ph / Math.PI) % 2) - 1;
          cg.lineTo(x, 24 - y * 14);
        }
        cg.stroke();
        ctex.needsUpdate = true;
      };
      break;
    }
    case 'flight': {
      // a HOTAS stick half-buried in sand
      const mound = mesh(new THREE.SphereGeometry(0.45, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), lambert({ color: 0xbbb6aa }), 0, 0, 0);
      mound.scale.y = 0.4;
      const stick = mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.8, 6), mats.metal, 0, 0.45, 0);
      stick.rotation.z = 0.25;
      const grip = mesh(new THREE.BoxGeometry(0.12, 0.22, 0.1), mats.metal, 0.1, 0.9, 0);
      grip.rotation.z = 0.25;
      const hat = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), basic({ color: 0x8a1f1f }), 0.12, 1.02, 0.04);
      g.add(mound, stick, grip, hat);
      const plane = new THREE.Group();
      const fus = mesh(new THREE.BoxGeometry(0.2, 0.15, 1.6), mats.void);
      const wing = mesh(new THREE.BoxGeometry(2.6, 0.04, 0.35), mats.void, 0, 0, 0.1);
      const tail = mesh(new THREE.BoxGeometry(0.9, 0.04, 0.2), mats.void, 0, 0.1, 0.7);
      const eng = [-0.35, 0.35].map((x) => mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 6), mats.void, x, 0.18, 0.45));
      eng.forEach((e) => (e.rotation.x = Math.PI / 2));
      plane.add(fus, wing, tail, ...eng);
      plane.visible = false;
      g.add(plane);
      let start = -1;
      onTake = () => (start = 0);
      animate = (t, since) => {
        if (since < 0 || since > 4) { plane.visible = false; return; }
        plane.visible = true;
        plane.position.set(-12 + since * 7, 6, -4 + since * 2);
        plane.rotation.y = Math.PI / 2 + 0.3;
      };
      break;
    }
    case 'baofeng': {
      // a handheld transceiver standing on its plinth, rubber-duck antenna up
      const bodyMat = lambert({ color: 0x1c1c1c, emissive: 0x111111 });
      const radio = mesh(new THREE.BoxGeometry(0.2, 0.42, 0.1), bodyMat, 0, 0.47, 0);
      const lcd = mesh(new THREE.PlaneGeometry(0.13, 0.06), greenMat(), 0, 0.58, 0.051);
      const keys = mesh(new THREE.PlaneGeometry(0.13, 0.12), basic({ color: 0x3a3a3a }), 0, 0.43, 0.051);
      const grille = mesh(new THREE.PlaneGeometry(0.13, 0.06), basic({ color: 0x0a0a0a }), 0, 0.33, 0.051);
      const duck = mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.34, 5), bodyMat, -0.05, 0.85, 0);
      const knob = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 6), mats.metal, 0.05, 0.7, 0);
      const ptt = mesh(new THREE.BoxGeometry(0.015, 0.08, 0.04), basic({ color: 0x8a1f1f }), -0.108, 0.52, 0);
      const led = mesh(new THREE.BoxGeometry(0.02, 0.012, 0.012), greenMat(), 0.05, 0.69, 0.04);
      g.add(plinth, radio, lcd, keys, grille, duck, knob, ptt, led);
      let on = false;
      onTake = () => { on = true; lcd.material.color.setHex(0xd8701e); };
      animate = (t) => {
        led.material.color.setHex(on && Math.sin(t * 6) > 0.5 ? 0xff3b3b : on ? 0x1f8a4c : 0x1a1a1a);
        lcd.material.color.setHex(on ? (Math.floor(t * 2) % 7 === 0 ? 0x39ff8a : 0xd8701e) : 0x1a1a1a);
      };
      break;
    }
    case 'controller': {
      const slab = mesh(roughen(new THREE.BoxGeometry(0.9, 0.3, 0.55, 2, 1, 2), 0.04, 3), mats.stoneLight, 0, 0.15, 0);
      const pad = mesh(new THREE.BoxGeometry(0.3, 0.06, 0.16), lambert({ color: 0xe0e0e0 }), -0.15, 0.33, 0);
      const handles = [-1, 1].map((sx) => mesh(new THREE.SphereGeometry(0.06, 6, 4), lambert({ color: 0xe0e0e0 }), -0.15 + sx * 0.13, 0.32, 0.06));
      const deck = mesh(new THREE.BoxGeometry(0.4, 0.04, 0.16), lambert({ color: 0x222222 }), 0.2, 0.33, -0.05);
      const deckScreen = mesh(new THREE.PlaneGeometry(0.2, 0.11), greenMat(), 0.2, 0.352, -0.05);
      deckScreen.rotation.x = -Math.PI / 2;
      g.add(slab, pad, ...handles, deck, deckScreen);
      onTake = () => deckScreen.material.color.setHex(0x39ff8a);
      break;
    }
  }
  return { group: g, onTake, animate };
}
