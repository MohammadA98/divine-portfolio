import * as THREE from 'three';
import { lambert, basic } from './ps1.js';
import {
  rng, stoneTexture, sandTexture, columnTexture, robeTexture, metalTexture,
  ScreenTexture, glyphTexture,
} from './textures.js';
import { PROJECTS, RELICS } from './content.js';
import { buildFigure, FIGURE_LAYER, HAND_LOCAL } from './figure.js';
import { buildWires, buildScaryArm, buildSocket } from './props.js';
import { buildRuins, floorHeight } from './ruins.js';
import { buildRelicModel, RELIC_PLINTH } from './relics.js';
import { HOME_VIEW, HOME_CAM } from './view.js';
export { HOME_VIEW, HOME_CAM };

const GREEN = 0x39ff8a;
const GREEN_DIM = 0x1f8a4c;
const RED = 0x8a1f1f;

export const ARC_CENTER = new THREE.Vector3(0, 0, -1.5);
// distance in the floor plane from (x, z) to the home camera's line of sight to the figure
function sightline(x, z) {
  const ax = HOME_CAM.x, az = HOME_CAM.z, bx = 0.1, bz = -0.6;
  const abx = bx - ax, abz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
  return Math.hypot(x - ax - abx * t, z - az - abz * t);
}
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
    holo: new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    holoWire: new THREE.MeshBasicMaterial({ color: GREEN, wireframe: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
    red: basic({ color: RED }),
  };

  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 7, 28);

  // ---- light: one hard key from the upper left, as in the photograph -------
  scene.add(new THREE.AmbientLight(0xffffff, 0.16));
  scene.add(new THREE.HemisphereLight(0xc4c4cc, 0x4a4640, 1.35));
  const key = new THREE.DirectionalLight(0xfff8ee, 2.9);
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
      if (sightline(x, z) < 1.6) {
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
  shrine.add(block, frame, lintel, sill, colL, colR, screenMesh, ledge, machine, mscreen, keyboard, knob);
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
  // turn the photographed figure to face the home camera, then slide it so the
  // fingertips land on the keyboard
  {
    const hands = new THREE.Vector3(0.04, 0, -1.02);
    const p = new THREE.Vector3(0.1, 0, -0.5);
    for (let k = 0; k < 4; k++) {
      const yaw = Math.atan2(HOME_CAM.x - p.x, HOME_CAM.z - p.z);
      const off = HAND_LOCAL.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      p.set(hands.x - off.x, 0, hands.z - off.z);
      figure.rotation.y = yaw;
    }
    figure.position.copy(p);
  }
  const fig = buildFigure();
  figure.add(fig.group);
  const figShadow = blobShadow(0.75);
  figShadow.position.x = 0.1;
  figure.add(figShadow);
  scene.add(figure);
  fig.group.traverse((o) => {
    if (o.isMesh) {
      o.userData = { kind: 'figure', id: 'figure' };
      interactive.push(o);
    }
  });
  // The figure is a photograph inflated into a relief: it is right from the
  // photo's vantage and grows thin toward edge-on. So, like an old sprite, it
  // turns part of the way toward the viewer, pivoting on the fingertips so
  // the hands never leave the keys.
  const figYaw = figure.rotation.y;
  const figHands = new THREE.Vector3(0.04, 0, -1.02);
  const figOff = figure.position.clone().sub(figHands);
  const UP_Y = new THREE.Vector3(0, 1, 0);
  let figTurn = 0;
  const faceViewer = (camera, dt) => {
    let rel = Math.atan2(camera.position.x - figHands.x, camera.position.z - figHands.z) - figYaw;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    // from behind the shrine the figure is hidden anyway: ease back to the photo's pose
    const behind = THREE.MathUtils.smoothstep(Math.abs(rel), 2.5, 2.95);
    const goal = THREE.MathUtils.clamp(rel * 0.8, -1.35, 1.35) * (1 - behind);
    figTurn += (goal - figTurn) * Math.min(1, dt * 2.5);
    figure.rotation.y = figYaw + figTurn;
    figure.position.copy(figOff).applyAxisAngle(UP_Y, figTurn).add(figHands);
  };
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
    holo.scale.setScalar(1.35);
    // icons draw in the full-resolution pass so they stay legible
    holo.traverse((o) => o.layers.set(FIGURE_LAYER));
    g.add(holo);
    // tablet facing the sanctum
    const tablet = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.7), new THREE.MeshBasicMaterial({ map: glyphTexture(proj.id, proj.name) }));
    tablet.position.set(0, 1.4, 0.45);
    tablet.layers.set(FIGURE_LAYER);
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
  let hoverId = null;
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 32), new THREE.MeshBasicMaterial({ color: 0x39ff8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.userData.t = 9;
  scene.add(marker);
  updaters.push((t, dt) => {
    const u = (marker.userData.t += dt || 0.016);
    marker.material.opacity = Math.max(0, 1 - u / 0.9);
    marker.scale.setScalar(1 + u * 2);
  });
  const relics = RELICS.map((r, i) => {
    const [deg, rad] = relicSpots[r.id];
    const a = THREE.MathUtils.degToRad(deg);
    const x = ARC_CENTER.x + Math.sin(a) * rad;
    const z = ARC_CENTER.z - Math.cos(a) * rad;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -a + Math.PI; // face the sanctum
    const { group: model, model: figurine, onTake, animate } = buildRelic(r.id, mats);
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
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 32), new THREE.MeshBasicMaterial({ color: 0x39ff8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = floorHeight(x, z) + 0.1;
    ring.material.depthTest = false;
    ring.renderOrder = 5;
    g.add(ring);
    let hov = 0;
    updaters.push((t, dt) => {
      hov += ((hoverId === r.id ? 1 : 0) - hov) * Math.min(1, (dt || 0.016) * 10);
      ring.material.opacity = hov * (0.6 + Math.sin(t * 6) * 0.2);
      glint.scale.setScalar(0.45 + hov * 0.3);
      const phase = (t + i * 0.53) % 4;
      glint.material.opacity = taken ? 0.25 + Math.sin(t * 2 + i) * 0.1 : phase < 0.35 ? 1 : 0.4 + Math.sin(t * 3 + i) * 0.15;
      glint.material.rotation = phase * 0.4;
      animate?.(t, taken ? t - takenAt : -1);
    });
    return {
      id: r.id, data: r, group: g,
      model: figurine, // the relic itself, without its plinth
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

  // ---- the hollow in the rock, the cables, the arm ---------------------------
  // the hollow is carved into a rock sitting on the shrine, its face turned to you
  const socketPos = new THREE.Vector3(-0.5, 2.78, -1.85);
  const socket = buildSocket(scene, socketPos, RELICS.length, new THREE.Euler(Math.PI / 2 - 0.12, Math.atan2(HOME_CAM.x - socketPos.x, HOME_CAM.z - socketPos.z) * 0.6, 0, 'YXZ'), mats.stone);
  socket.parts.forEach((m) => interactive.push(m));
  updaters.push((t, dt) => socket.update(t, dt));
  // far enough from the figure that no pose of the arm can reach its hood
  const armBase = new THREE.Vector3(2.1, 0, -1.1);
  // the ancient place around it all; built before the cables so they can run through it
  const home = HOME_CAM.clone().setY(0);
  const ruins = buildRuins(scene, {
    avoid: [
      ...pillars.map((p) => ({ x: p.group.position.x, z: p.group.position.z, r: 1.4 })),
      ...relics.map((r) => ({ x: r.group.position.x, z: r.group.position.z, r: 1.6 })),
      { x: armBase.x, z: armBase.z, r: 0.8 }, { x: 1.25, z: -1.9, r: 0.8 },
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
  bench.position.set(1.25, 0, -1.9);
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
  const loose = [];
  for (let k = 0; k < 3; k++) {
    const seg = mesh(new THREE.BoxGeometry(0.018, 0.018, 0.035), boneMat, -0.14 + k * 0.03, 0.81, 0.1);
    seg.rotation.y = k * 0.9;
    bench.add(seg);
    loose.push(seg);
  }
  // the one the teleop task is about: bigger and amber, so it reads as a part
  // waiting to be fitted rather than another bit of the hand
  loose[0].geometry = new THREE.BoxGeometry(0.03, 0.03, 0.058);
  loose[0].material = lambert({ color: 0xe0902a, emissive: 0x5a3008 });
  loose[0].position.y = 0.795 + 0.015;
  // where the next segment of the shortest finger goes (the teleop task), in
  // the hand's own space: one segment along from its last joint
  const nextSegment = new THREE.Vector3(-0.04 + 3 * 0.027, 0.008, -0.06 - 0.042 * fingersBuilt[3] - 0.029);
  bench.add(slab, pcb, handG);
  bench.traverse((o) => { if (o.isMesh) o.userData = { kind: 'arm' }; });
  interactive.push(slab);
  scene.add(bench);
  const workPoint = new THREE.Vector3(0.06, 0.84, -0.02).applyMatrix4((bench.updateMatrixWorld(), bench.matrixWorld));
  const arm = buildScaryArm(scene, { base: armBase, target: workPoint });
  arm.parts.forEach((m) => interactive.push(m));

  // ---- hidden glyph under the shrine ---------------------------------------------
  const secretMat = new THREE.MeshBasicMaterial({ map: glyphTexture('mem', 'MEM', '#b02828', true), transparent: true, opacity: 0, depthWrite: false });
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
      fig.material.emissive.setHex(on ? 0xffa0a0 : 0xffffff);
      screenLight.color.setHex(on ? 0xff2020 : GREEN);
      screenLight.intensity = on ? 4 : awake ? 3 : 0;
    },
    pillars,
    relics,
    figure,
    screen,
    shrineFocus: new THREE.Vector3(-0.22, 1.5, -1.45),
    figureFocus: figure.position.clone().setY(1.0),
    figureYaw: figYaw, // the photo's own facing, before it turns toward the viewer
    bench: { group: bench, hand: handG, loose: loose[0], slot: nextSegment, top: 0.795 },
    figureMaterial: fig.material,
    setHover: (h) => (hoverId = h?.kind === 'relic' ? h.id : null),
    walkMarker: (p) => { marker.position.set(p.x, floorHeight(p.x, p.z) + 0.1, p.z); marker.userData.t = 0; },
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
    update(t, dt, camera) {
      for (const u of updaters) u(t, dt);
      if (camera) faceViewer(camera, dt);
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
  // a stone plinth, and the model on top
  const g = new THREE.Group();
  const stone = lambert({ map: sharedMats.stoneLight.map, color: 0xd8d4cc, emissive: 0x8a8680, emissiveMap: sharedMats.stoneLight.map });
  const onPlinth = RELIC_PLINTH[id] !== 0;
  if (onPlinth) g.add(mesh(roughen(new THREE.BoxGeometry(0.75, 0.25, 0.75, 2, 1, 2), 0.05, id.length * 3), stone, 0, 0.125, 0));
  const { model, onTake, animate } = buildRelicModel(id, sharedMats.stoneLight);
  model.position.y = onPlinth ? 0.25 : 0;
  model.rotation.y = Math.PI; // the models face +z; turn them toward the sanctum
  g.add(model);
  return { group: g, model, onTake, animate };
}
