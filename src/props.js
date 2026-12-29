import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lambert, basic } from './ps1.js';
import { rng } from './textures.js';
import { floorHeight } from './ruins.js';
import { domeHeight } from './ceiling.js';
import { HOME_CAM } from './view.js';

const WIRE_COLORS = ['#b8322a', '#d9a400', '#2f62c9', '#2a9a52', '#d8701e', '#dcdcdc', '#141414', '#7d3aa0'];

// ---------------------------------------------------------------------------
// Cables: everything here is wired to something. All tubes are merged into one
// vertex-coloured mesh, so seventy cables cost a single draw call.
// ---------------------------------------------------------------------------
export function buildWires(scene, { shrine, pillars, relics, armBase, anchors = { tops: [], feet: [] } }) {
  const rand = rng(1337);
  const geos = [];
  const pick = () => WIRE_COLORS[Math.floor(rand() * WIRE_COLORS.length)];
  const cable = (pts, radius = 0.022, color = pick(), segs = 28) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, segs, radius, 4, false);
    const c = new THREE.Color(color);
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const shade = 0.85 + rand() * 0.15;
      col[i * 3] = c.r * shade;
      col[i * 3 + 1] = c.g * shade;
      col[i * 3 + 2] = c.b * shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(geo);
  };
  const ground = (a, b, wiggle = 0.6, n = 6) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = a.clone().lerp(b, u);
      if (i > 0 && i < n) {
        p.x += (rand() - 0.5) * wiggle;
        p.z += (rand() - 0.5) * wiggle;
      }
      p.y = floorHeight(p.x, p.z) + 0.06 + rand() * 0.02;
      pts.push(p);
    }
    return pts;
  };
  const sag = (a, b, depth) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const p = a.clone().lerp(b, u);
      p.y -= Math.sin(u * Math.PI) * depth;
      pts.push(p);
    }
    return pts;
  };

  // from the shrine to every pillar, a bundle of two or three
  pillars.forEach((pl) => {
    const end = pl.group.position.clone();
    const k = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < k; j++) {
      const start = new THREE.Vector3(shrine.x + (rand() - 0.5) * 1.4, 0, shrine.z - 0.4 + (rand() - 0.5) * 0.8);
      const e = end.clone().add(new THREE.Vector3((rand() - 0.5) * 0.6, 0, (rand() - 0.5) * 0.6));
      cable(ground(start, e, 0.8), 0.018 + rand() * 0.012);
    }
  });
  // to every relic, one long lonely run
  relics.forEach((r) => {
    const start = new THREE.Vector3(shrine.x + (rand() - 0.5), 0, shrine.z + 0.3);
    cable(ground(start, r.group.position.clone(), 1.6, 9), 0.016);
  });
  // to the arm, a fat harness
  for (let j = 0; j < 5; j++) {
    const start = new THREE.Vector3(shrine.x + 0.4 + rand() * 0.3, 0, shrine.z + 0.2 + rand() * 0.3);
    cable(ground(start, armBase.clone().add(new THREE.Vector3((rand() - 0.5) * 0.2, 0, (rand() - 0.5) * 0.2)), 0.3, 5), 0.02 + rand() * 0.015, WIRE_COLORS[j]);
  }
  // sagging between neighbouring pillars
  for (let i = 0; i < pillars.length - 1; i++) {
    const a = pillars[i].group.position.clone().setY(1.6 + rand() * 0.6);
    const b = pillars[i + 1].group.position.clone().setY(1.6 + rand() * 0.6);
    cable(sag(a, b, 0.5 + rand() * 0.5), 0.02);
    if (rand() < 0.5) cable(sag(a.clone().setY(a.y + 0.3), b.clone().setY(b.y + 0.2), 0.8), 0.016);
  }
  // hanging down out of the dark onto the shrine and the pillars
  const drops = [
    shrine.clone().setY(2.4), shrine.clone().add(new THREE.Vector3(0.5, 2.3, 0.1)),
    ...pillars.filter((_, i) => i % 3 === 1).map((p) => p.group.position.clone().setY(1.2 + p.height)),
  ];
  drops.forEach((end) => {
    const top = end.clone().add(new THREE.Vector3((rand() - 0.5) * 3, 14, (rand() - 0.5) * 3));
    const mid = end.clone().lerp(top, 0.4).add(new THREE.Vector3((rand() - 0.5) * 1.2, 0, (rand() - 0.5) * 1.2));
    cable([top, mid, end], 0.025);
  });
  // loose ends dangling in mid-air
  for (let i = 0; i < 30; i++) {
    const a = rand() * Math.PI * 2;
    const r = 3 + rand() * 10;
    const x = Math.sin(a) * r;
    const z = -1.5 + Math.cos(a) * r;
    const endY = 1.2 + rand() * 2.5;
    if (Math.hypot(x - HOME_CAM.x, z - HOME_CAM.z) < 3.5) continue; // not in the viewer's face
    cable([
      new THREE.Vector3(x + (rand() - 0.5) * 2, 14, z + (rand() - 0.5) * 2),
      new THREE.Vector3(x + (rand() - 0.5) * 0.6, endY + 3, z + (rand() - 0.5) * 0.6),
      new THREE.Vector3(x, endY, z),
    ], 0.018);
  }
  // tangles around the shrine's feet
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Vector3(shrine.x + (rand() - 0.5) * 2.4, 0, shrine.z - 0.4 + (rand() - 0.5) * 1.2);
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const a = k * 1.1 + rand();
      pts.push(new THREE.Vector3(c.x + Math.cos(a) * (0.2 + rand() * 0.35), 0.03 + rand() * 0.06, c.z + Math.sin(a) * (0.2 + rand() * 0.35)));
    }
    cable(pts, 0.016);
  }

  // out through the ruins: to the foot of every arch, column, monolith and crystal
  // (from the nearest pillar, not the shrine, so the centre does not become a carpet)
  anchors.feet.forEach((f, i) => {
    if (i % 3 === 2) return;
    let near = pillars[0].group.position;
    for (const pl of pillars) if (pl.group.position.distanceTo(f) < near.distanceTo(f)) near = pl.group.position;
    const start = near.clone().add(new THREE.Vector3((rand() - 0.5) * 0.8, 0, (rand() - 0.5) * 0.8));
    cable(ground(start, f.clone(), 2.2, 10), 0.014 + rand() * 0.012);
  });
  const skyRuns = []; // cables dropping through the vault: the vines find these
  // strung high between the ruins, sagging
  const tops = [...anchors.tops].sort((a, b) => Math.atan2(a.x, a.z + 1.5) - Math.atan2(b.x, b.z + 1.5));
  for (let i = 0; i < tops.length; i++) {
    const a = tops[i];
    const b = tops[(i + 1) % tops.length];
    if (a.distanceTo(b) > 9) continue;
    const n = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) cable(sag(a.clone().setY(a.y - k * 0.15), b.clone().setY(b.y - k * 0.2), 0.6 + rand() * 1.4), 0.018 + rand() * 0.01);
    // and down from the sky onto the ruin
    if (rand() < 0.6) {
      const run = [a.clone().add(new THREE.Vector3((rand() - 0.5) * 3, 14, (rand() - 0.5) * 3)), a.clone().add(new THREE.Vector3((rand() - 0.5), 4, (rand() - 0.5))), a.clone()];
      cable(run, 0.022);
      skyRuns.push(run);
    }
  }
  // cables wound up the standing columns
  anchors.tops.forEach((t, i) => {
    if (i % 2) return;
    const pts = [];
    const turns = 2 + rand() * 2;
    for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      const ang = u * turns * Math.PI * 2 + i;
      pts.push(new THREE.Vector3(t.x + Math.cos(ang) * 0.5, u * t.y, t.z + Math.sin(ang) * 0.5));
    }
    cable(pts, 0.016, undefined, 60);
  });
  // stray runs criss-crossing the sand
  for (let i = 0; i < 24; i++) {
    const a1 = rand() * Math.PI * 2, r1 = 5 + rand() * 9;
    const a2 = a1 + (rand() - 0.5) * 1.6, r2 = 5 + rand() * 9;
    const p1 = new THREE.Vector3(Math.sin(a1) * r1, 0, -1.5 + Math.cos(a1) * r1);
    const p2 = new THREE.Vector3(Math.sin(a2) * r2, 0, -1.5 + Math.cos(a2) * r2);
    cable(ground(p1, p2, 1.4, 8), 0.012 + rand() * 0.012);
  }

  const merged = mergeGeometries(geos, false);
  const mesh = new THREE.Mesh(merged, lambert({ vertexColors: true }));
  scene.add(mesh);
  buildVines(scene, skyRuns);
  return mesh;
}

// ---------------------------------------------------------------------------
// Vines: a few runners creep across the vault from a crack, find a cable where
// it drops through the dome, and twist down it partway, leaves on the way and
// a tendril or two hanging free. Deliberately sparse: life, not a jungle.
// Own random stream, so the cables above keep their layout.
// ---------------------------------------------------------------------------
const VAULT_C = new THREE.Vector3(0, 0, -1.5);
function buildVines(scene, runs) {
  const rand = rng(4242);
  const stems = [];
  const leaves = [];
  const leafCol = [new THREE.Color('#5e9a36'), new THREE.Color('#7cb444'), new THREE.Color('#467a2c')];
  const stemCol = new THREE.Color('#4a5a26');
  const tube = (pts, r) => {
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 3), r, 3, false);
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) stemCol.toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    stems.push(geo);
  };
  const leaf = (p, size) => {
    // a little diamond, tilted at random
    const g = new THREE.BufferGeometry();
    const v = [0, 0, 0, size * 0.45, size * 0.5, 0, 0, size, 0, -size * 0.45, size * 0.5, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.rotateX(Math.PI * (0.4 + rand() * 0.5));
    g.rotateY(rand() * Math.PI * 2);
    g.translate(p.x, p.y, p.z);
    const c = leafCol[Math.floor(rand() * leafCol.length)];
    g.setAttribute('color', new THREE.Float32BufferAttribute([...c.toArray(), ...c.toArray(), ...c.toArray(), ...c.toArray()], 3));
    g.computeVertexNormals();
    leaves.push(g);
  };
  const underDome = (x, z, drop = 0.1) => new THREE.Vector3(x, domeHeight(x, z, VAULT_C) - drop, z);

  // the four tallest drops, spread around
  const chosen = runs.filter((_, i) => i % 2 === 0).slice(0, 4);
  for (const run of chosen) {
    const curve = new THREE.CatmullRomCurve3(run);
    // where the cable comes through the vault
    let u0 = 0;
    for (let k = 0; k <= 60; k++) {
      const p = curve.getPoint(k / 60);
      if (p.y < domeHeight(p.x, p.z, VAULT_C) - 0.15) { u0 = k / 60; break; }
    }
    const meet = curve.getPoint(u0);
    // creeping across the vault toward it, from a couple of metres away
    const away = rand() * Math.PI * 2, len = 1.6 + rand() * 1.8;
    const crawl = [];
    for (let k = 0; k <= 5; k++) {
      const f = 1 - k / 5;
      const x = meet.x + Math.cos(away) * len * f + Math.sin(k * 1.7) * 0.15;
      const z = meet.z + Math.sin(away) * len * f + Math.cos(k * 1.3) * 0.15;
      crawl.push(underDome(x, z, 0.06));
    }
    // then twisting down the cable, about half its drop
    const u1 = u0 + (1 - u0) * (0.4 + rand() * 0.25);
    const twist = [];
    const turns = 3 + rand() * 3, ph = rand() * 6;
    const tang = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let k = 1; k <= 26; k++) {
      const u = u0 + (u1 - u0) * (k / 26);
      const p = curve.getPoint(u);
      curve.getTangent(u, tang);
      side.crossVectors(tang, up).normalize();
      const fwd = new THREE.Vector3().crossVectors(side, tang).normalize();
      const ang = ph + (k / 26) * turns * Math.PI * 2;
      twist.push(p.addScaledVector(side, Math.cos(ang) * 0.05).addScaledVector(fwd, Math.sin(ang) * 0.05));
    }
    const path = [...crawl, ...twist];
    // a patch of moss on the vault where it took root
    for (let n = 0; n < 22; n++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.9;
      leaf(underDome(crawl[0].x + Math.cos(a) * r, crawl[0].z + Math.sin(a) * r, 0.05 + rand() * 0.05), 0.18 + rand() * 0.16);
    }
    tube(path, 0.03 + rand() * 0.012);
    // leaves along it, thinning toward the tip
    for (let i = 1; i < path.length; i++) {
      const f = i / path.length;
      for (let n = 0; n < 2; n++) if (rand() < 0.85 - f * 0.4) leaf(path[i].clone().add(new THREE.Vector3((rand() - 0.5) * 0.12, (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.12)), 0.2 + rand() * 0.14);
    }
    // a tendril or two letting go and hanging free
    for (let n = 0; n < 1 + Math.floor(rand() * 2); n++) {
      const from = path[2 + Math.floor(rand() * (path.length - 4))];
      const drop = 0.6 + rand() * 1.6;
      const pts = [];
      for (let k = 0; k <= 5; k++) pts.push(from.clone().add(new THREE.Vector3(Math.sin(k * 1.4 + n) * 0.05, -drop * (k / 5), Math.cos(k * 1.1) * 0.05)));
      tube(pts, 0.016);
      for (let k = 1; k <= 5; k++) if (rand() < 0.8) leaf(pts[k], 0.14 + rand() * 0.08);
    }
  }
  if (!stems.length) return;
  scene.add(new THREE.Mesh(mergeGeometries(stems, false), lambert({ vertexColors: true })));
  // lit a little from within so they read against the dark vault
  scene.add(new THREE.Mesh(mergeGeometries(leaves, false), lambert({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x1c3a10 })));
}

// ---------------------------------------------------------------------------
// The arm: a scaled-up SO-101 holding a red-hot soldering iron over the
// workbench beside the shrine, assembling a robotic hand. Every so often it notices you.
// ---------------------------------------------------------------------------
export function buildScaryArm(scene, { base, target }) {
  const printed = lambert({ color: 0x8a8a8e, emissive: 0x1a1a1a });
  const servo = lambert({ color: 0x1c1c1c, emissive: 0x0a0a0a });
  const steel = lambert({ color: 0x8a8a8a, emissive: 0x202020 });
  const eyeMat = basic({ color: 0xff2222 });
  const tipMat = basic({ color: 0xff6a1a });
  const L1 = 1.05, L2 = 0.95, LW = 0.22;

  const root = new THREE.Group();
  root.position.copy(base);
  scene.add(root);

  const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.12, 8), servo);
  clamp.position.y = 0.06;
  root.add(clamp);
  const yaw = new THREE.Group();
  yaw.position.y = 0.12;
  root.add(yaw);
  const turret = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.22), printed);
  turret.position.y = 0.1;
  yaw.add(turret);

  const mkLink = (len, w) => {
    const g = new THREE.Group();
    const link = new THREE.Mesh(new THREE.BoxGeometry(w, len, w * 0.8), printed);
    link.position.y = len / 2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(w * 1.25, 0.16, w * 1.05), servo);
    g.add(link, s);
    // exposed wires along each link
    for (const [dx, col] of [[w * 0.55, 0xb8322a], [w * 0.62, 0x2f62c9], [-w * 0.58, 0xd9a400]]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dx, 0.05, 0.02), new THREE.Vector3(dx * 1.4, len * 0.5, 0.05), new THREE.Vector3(dx, len - 0.05, 0.02),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.012, 3), lambert({ color: col })));
    }
    return g;
  };
  const shoulder = mkLink(L1, 0.13);
  shoulder.position.y = 0.22;
  yaw.add(shoulder);
  const elbow = mkLink(L2, 0.11);
  elbow.position.y = L1;
  shoulder.add(elbow);
  const wrist = mkLink(LW, 0.1);
  wrist.position.y = L2;
  elbow.add(wrist);

  // head: camera eye, gripper jaws, and the iron
  const head = new THREE.Group();
  head.position.y = LW;
  wrist.add(head);
  const cam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), servo);
  cam.position.set(0.07, 0.02, 0);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), eyeMat);
  eye.position.set(0.11, 0.02, 0);
  const jawA = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.05), printed);
  const jawB = jawA.clone();
  jawA.position.set(-0.035, 0.08, 0);
  jawB.position.set(0.035, 0.08, 0);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), lambert({ color: 0x2a6fd6 }));
  grip.position.y = 0.12;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.22, 5), steel);
  shaft.position.y = 0.31;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 5), tipMat);
  tip.position.y = 0.445;
  head.add(cam, eye, jawA, jawB, grip, shaft, tip);

  const eyeLight = new THREE.PointLight(0xff2020, 0.6, 2.2, 2);
  eyeLight.position.set(0.14, 0.02, 0);
  head.add(eyeLight);
  eyeLight.layers.enableAll();

  // sparks off the tip
  const NS = 40;
  const sp = new Float32Array(NS * 3);
  const vel = new Float32Array(NS * 3);
  const life = new Float32Array(NS);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffb040, size: 2, sizeAttenuation: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);

  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.2, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1.1;
  root.add(hit);
  const parts = [];
  root.traverse((o) => o.isMesh && parts.push(o));
  parts.forEach((m) => (m.userData = { kind: 'arm', id: 'arm' }));

  // 2-link IK in the arm's vertical plane; angles measured from +y toward +x
  const solve = (tx, ty, toolAngle) => {
    const D = Math.min(Math.hypot(tx, ty), L1 + L2 - 0.02);
    const phi = Math.atan2(tx, ty);
    const a1 = Math.acos(THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const inner = Math.acos(THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
    const t1 = phi - a1; // elbow up
    const t2 = Math.PI - inner;
    shoulder.rotation.z = -t1;
    elbow.rotation.z = -t2;
    wrist.rotation.z = -(toolAngle - t1 - t2);
  };

  const tipWorld = new THREE.Vector3();
  const state = { yaw: 0, tx: 0.6, ty: 1.2, tool: 2.5, notice: 0, nextNotice: 6, lastSpark: 0 };
  // Operator mode: someone else holds the controller. `goal` is where the
  // gripper should be, in world space; the arm points its head straight down,
  // puts the iron away and follows.
  const GRIP_BELOW_WRIST = LW + 0.14; // wrist pivot to the middle of the jaws
  const teleop = { active: false, goal: new THREE.Vector3(), grip: false };
  const iron = [grip, shaft, tip];
  const toTarget = target.clone().sub(base);
  const homeYaw = Math.atan2(-toTarget.z, toTarget.x);
  const reach = Math.hypot(toTarget.x, toTarget.z);

  // the furthest the gripper can be from the base, horizontally, at height y
  const maxReach = (y) => {
    const dy = y + GRIP_BELOW_WRIST - 0.34;
    return Math.sqrt(Math.max(0, (L1 + L2 - 0.04) ** 2 - dy * dy));
  };

  return {
    parts,
    root,
    teleop,
    base: base.clone(),
    maxReach,
    // where the middle of the jaws is right now
    gripPoint(out = new THREE.Vector3()) {
      return head.localToWorld(out.set(0, 0.14, 0));
    },
    // camera: THREE.Camera, sfx: (kind) => void
    update(t, dt, camera, sfx, calm) {
      if (teleop.active) {
        const d = teleop.goal.clone().sub(base);
        const goalYaw = Math.atan2(-d.z, d.x);
        const k = 1 - Math.exp(-dt * 7);
        let dy = goalYaw - state.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        state.yaw += dy * k;
        state.tx += (Math.hypot(d.x, d.z) - state.tx) * k;
        state.ty += (teleop.goal.y + GRIP_BELOW_WRIST - state.ty) * k;
        state.tool += (Math.PI - state.tool) * k;
        state.notice = 0;
        yaw.rotation.y = state.yaw;
        solve(state.tx, state.ty - 0.34, state.tool);
        const open = teleop.grip ? 0.018 : 0.06;
        jawA.position.x += (-open - jawA.position.x) * Math.min(1, dt * 14);
        jawB.position.x += (open - jawB.position.x) * Math.min(1, dt * 14);
        iron.forEach((m) => (m.visible = false));
        eyeMat.color.setHex(0x39ff8a); // someone friendly is driving
        eyeLight.color.setHex(0x39ff8a);
        eyeLight.intensity = 0.25;
        return;
      }
      iron.forEach((m) => (m.visible = true));
      eyeLight.color.setHex(0xff2020);
      // decide when to look at the viewer
      if (!calm && t > state.nextNotice && state.notice === 0) {
        state.notice = 0.0001;
        sfx?.('servo');
      }
      // wrist hovers over the bench so the tool (0.67 long at 2.55 rad) touches the work
      let goalYaw = homeYaw, gx = reach - 0.37, gy = target.y + 0.56, gTool = 2.55;
      if (state.notice > 0) {
        state.notice += dt;
        const camRel = camera.position.clone().sub(base);
        goalYaw = Math.atan2(-camRel.z, camRel.x);
        gx = 0.6;
        gy = 1.9; // rear up high to stare, well above anything nearby
        gTool = Math.PI / 2 - 0.15; // point at you
        if (state.notice > 2.6) {
          state.notice = 0;
          state.nextNotice = t + 7 + Math.random() * 6;
          sfx?.('servo');
        }
      }
      // twitchy servo jitter
      const jit = Math.sin(t * 31) * Math.sin(t * 7.3) * 0.012;
      const k = 1 - Math.exp(-dt * (state.notice > 0 ? 3.5 : 2));
      let dy = goalYaw - state.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      state.yaw += dy * k;
      state.tx += (gx + Math.sin(t * 1.7) * 0.04 - state.tx) * k;
      state.ty += (gy + Math.sin(t * 2.3) * 0.03 - state.ty) * k;
      state.tool += (gTool - state.tool) * k;
      yaw.rotation.y = state.yaw + jit;
      solve(state.tx, state.ty - 0.34, state.tool + jit * 3);
      const snap = state.notice > 0 ? Math.abs(Math.sin(t * 14)) : 0.2;
      jawA.position.x = -0.035 - snap * 0.02;
      jawB.position.x = 0.035 + snap * 0.02;
      eyeMat.color.setHex(state.notice > 0 && Math.sin(t * 30) > -0.6 ? 0xff4040 : 0x991111);
      eyeLight.intensity = state.notice > 0 ? 1.4 : 0.5;
      tipMat.color.setHSL(0.05, 1, 0.5 + Math.sin(t * 9) * 0.08);

      // sparks while it works on the hood
      tip.getWorldPosition(tipWorld);
      const working = state.notice === 0 && !calm;
      const p = sparkGeo.attributes.position;
      for (let i = 0; i < NS; i++) {
        if (life[i] <= 0) {
          if (working && Math.random() < 0.05) {
            life[i] = 0.3 + Math.random() * 0.4;
            sp[i * 3] = tipWorld.x; sp[i * 3 + 1] = tipWorld.y; sp[i * 3 + 2] = tipWorld.z;
            vel[i * 3] = (Math.random() - 0.5) * 1.6;
            vel[i * 3 + 1] = Math.random() * 1.2;
            vel[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
          } else {
            sp[i * 3 + 1] = -10;
          }
          continue;
        }
        life[i] -= dt;
        vel[i * 3 + 1] -= 4 * dt;
        sp[i * 3] += vel[i * 3] * dt;
        sp[i * 3 + 1] += vel[i * 3 + 1] * dt;
        sp[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      p.needsUpdate = true;
      if (working && t - state.lastSpark > 2.2 + Math.random() * 3) {
        state.lastSpark = t;
        sfx?.('spark');
      }
    },
  };
}

// ---------------------------------------------------------------------------
// The socket: a circular hollow in the rock above the shrine with nine slots
// ---------------------------------------------------------------------------
export function buildSocket(scene, pos, count, rot, stoneMat) {
  const g = new THREE.Group();
  g.position.copy(pos);
  if (rot) g.rotation.copy(rot);
  scene.add(g);
  // One rock with the hollow carved into its face. Local +y is the face's
  // outward normal; the rock bulges out behind it.
  const stone = stoneMat || lambert({ color: 0x8a8478, emissive: 0x1a1a18 });
  const R_HOLE = 0.3, R_DRESS = 0.62;
  const rockGeo = new THREE.IcosahedronGeometry(1, 3);
  {
    const p = rockGeo.attributes.position;
    const rand = rng(41);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // lumpy rock, wider than deep
      const n = 1 + Math.sin(v.x * 5.1 + 1) * 0.06 + Math.sin(v.z * 4.3 + v.y * 3) * 0.07 + Math.sin(v.x * 11 + v.z * 9) * 0.025;
      v.multiplyScalar(n);
      v.set(v.x * 0.78, v.y * 0.5 - 0.42, v.z * 0.7);
      const r = Math.hypot(v.x, v.z);
      if (v.y > 0) {
        // a dressed face, chiselled flat where the hollow is cut
        const flat = THREE.MathUtils.smoothstep(r, R_DRESS * 0.75, R_DRESS * 1.25);
        v.y = v.y * flat;
      }
      // the cut: inside the hole the rock face drops away behind the bowl
      if (r < R_HOLE + 0.02 && v.y > -0.2) v.y = -0.2;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    rockGeo.computeVertexNormals();
  }
  const rock = new THREE.Mesh(rockGeo, stone);
  // the bowl: carved from the same stone, its lip flush with the face
  const prof = [[R_HOLE + 0.03, 0.004], [R_HOLE, -0.01], [R_HOLE - 0.03, -0.06], [R_HOLE - 0.06, -0.11], [0.0, -0.13]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), stone);
  bowl.material = stone;
  const holeMat = basic({ color: 0x050403, side: THREE.DoubleSide });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(R_HOLE - 0.09, 24), holeMat);
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = -0.125;
  // a carved groove ring around the lip, where the light runs
  const groove = new THREE.Mesh(new THREE.RingGeometry(R_HOLE + 0.04, R_HOLE + 0.065, 40), basic({ color: 0x14110e }));
  groove.rotation.x = -Math.PI / 2;
  groove.position.y = 0.006;
  const glowMat = basic({ color: 0x39ff8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.RingGeometry(R_HOLE + 0.035, R_HOLE + 0.07, 40), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.008;
  const coreMat = basic({ color: 0xff2020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(new THREE.CircleGeometry(R_HOLE - 0.02, 24), coreMat);
  core.rotation.x = -Math.PI / 2;
  core.position.y = -0.05;
  g.add(rock, bowl, hole, groove, glow, core);
  // nine notches cut into the face around the hollow; each holds a dark stone
  // that lights when its relic is set in
  const gems = [];
  const R_NOTCH = R_HOLE + 0.17;
  const notchMat = basic({ color: 0x0c0a08 });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * R_NOTCH, z = Math.sin(a) * R_NOTCH;
    const notch = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), notchMat);
    notch.rotation.x = -Math.PI / 2;
    notch.position.set(x, 0.007, z);
    g.add(notch);
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), basic({ color: 0x241010 }));
    m.scale.y = 0.5; // flattened, sitting in its notch
    m.position.set(x, 0.0, z);
    g.add(m);
    gems.push(m);
  }
  const parts = [rock, bowl, hole, groove, glow, ...gems];
  parts.forEach((m) => (m.userData = { kind: 'socket', id: 'socket' }));
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.6, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = -0.1;
  hit.userData = { kind: 'socket', id: 'socket' };
  g.add(hit);
  parts.push(hit);

  // a pillar of light over the hollow while it waits for the relics
  const beaconMat = basic({ color: 0x39ff8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 9, 16, 1, true), beaconMat);
  beacon.position.set(pos.x, pos.y + 4.5, pos.z);
  scene.add(beacon);
  let ready = false, filled = false, seated = 0;
  const flashes = gems.map(() => 0);
  const notchNormal = new THREE.Vector3();
  return {
    parts,
    group: g,
    position: pos,
    busy: false, // an offering is under way: hide the beacon
    set(n, isReady, isFilled) {
      ready = isReady;
      filled = isFilled;
      // a slot lights only once its relic has been set into it
      if (!isFilled) seated = 0;
      gems.forEach((m, i) => m.material.color.setHex(isFilled || i < seated ? 0x39ff8a : 0x241010));
    },
    // where notch i sits in the world, and the face's outward normal there
    slot(i) {
      g.updateMatrixWorld();
      notchNormal.set(0, 1, 0).transformDirection(g.matrixWorld);
      // (the gem bobs when it flashes; the notch itself stays put)
      const p = gems[i].position;
      return { pos: g.localToWorld(new THREE.Vector3(p.x, 0, p.z)), normal: notchNormal.clone() };
    },
    // a relic has landed in notch i: light it, make the gem jump
    seat(i) {
      seated = Math.max(seated, i + 1);
      gems[i].material.color.setHex(0x39ff8a);
      flashes[i] = 1;
    },
    update(t, dt) {
      gems.forEach((m, i) => {
        m.rotation.y = t * 2 + i;
        flashes[i] = Math.max(0, flashes[i] - dt * 2);
        m.scale.set(1 + flashes[i] * 2.5, 0.5 + flashes[i] * 2.5, 1 + flashes[i] * 2.5);
        m.position.y = flashes[i] * 0.04;
      });
      beaconMat.opacity = ready && !filled && !this.busy ? 0.07 + Math.sin(t * 2.5) * 0.04 : 0;
      glowMat.opacity = ready && !filled ? 0.35 + Math.sin(t * 4) * 0.3 : 0;
      coreMat.opacity = filled ? 0.5 + Math.sin(t * 10) * 0.3 : 0;
    },
  };
}
