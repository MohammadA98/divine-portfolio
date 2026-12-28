import * as THREE from 'three';
import { lambert, basic } from './ps1.js';
import { rng, stoneTexture } from './textures.js';

// ---------------------------------------------------------------------------
// Aydi-Achdi (ADHD), Lord of a Thousand Tabs. A black core in a red lattice, one eye, and
// a storm of browser tabs and notifications orbiting it.
// ---------------------------------------------------------------------------
function tabTexture() {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#0c0c0c';
  g.fillRect(0, 0, 48, 32);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 48, 7);
  g.fillStyle = '#0c0c0c';
  g.fillRect(4, 2, 18, 3);
  g.beginPath();
  g.arc(42, 3.5, 2, 0, Math.PI * 2); // a dot, never an "x"
  g.fill();
  g.fillStyle = '#ffffff';
  for (let y = 11; y < 30; y += 4) g.fillRect(4, y, 8 + ((y * 7) % 30), 2);
  g.strokeStyle = '#ffffff';
  g.strokeRect(0.5, 0.5, 47, 31);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  return t;
}

export function buildBoss(scene) {
  const root = new THREE.Group();
  root.position.set(0, -14, -13);
  root.visible = false;
  scene.add(root);
  const body = new THREE.Group();
  body.scale.setScalar(1.7);
  root.add(body);

  const coreMat = basic({ color: 0x050505 });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 1), coreMat);
  const latticeMat = basic({ color: 0xff2a2a, wireframe: true });
  const lattice = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), latticeMat);
  body.add(core, lattice);

  // the eye
  const eye = new THREE.Group();
  eye.position.z = 1.15;
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), basic({ color: 0xd8d4cc }));
  sclera.scale.z = 0.5;
  const irisMat = basic({ color: 0xc01818 });
  const iris = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), irisMat);
  iris.position.z = 0.26;
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), basic({ color: 0x000000 }));
  pupil.position.z = 0.27;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), coreMat);
  lid.scale.z = 0.55;
  lid.rotation.x = -Math.PI / 2 + 0.2;
  eye.add(sclera, iris, pupil, lid);
  body.add(eye);

  // tabs: one instanced mesh, hundreds of them
  const N = 150;
  const tabMat = new THREE.MeshBasicMaterial({ map: tabTexture(), color: 0xff4040, side: THREE.DoubleSide, transparent: true, opacity: 0.95, fog: false });
  const tabs = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.75, 0.5), tabMat, N);
  tabs.frustumCulled = false;
  body.add(tabs);
  const rand = rng(404);
  const orbit = Array.from({ length: N }, (_, i) => ({
    r: 2.1 + rand() * 2.6,
    speed: (0.3 + rand() * 0.7) * (rand() < 0.5 ? -1 : 1),
    tilt: (rand() - 0.5) * 1.6,
    yawTilt: rand() * Math.PI,
    phase: rand() * Math.PI * 2,
    tentacle: i < 36 ? (i < 18 ? 0 : 1) : -1,
    k: i % 18,
  }));

  // notification dots
  const NN = 40;
  const dotGeo = new THREE.BufferGeometry();
  const dots = new Float32Array(NN * 3);
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dots, 3));
  const dotMat = new THREE.PointsMaterial({ color: 0xff2020, size: 4, sizeAttenuation: false, fog: false });
  const notif = new THREE.Points(dotGeo, dotMat);
  notif.frustumCulled = false;
  body.add(notif);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s1 = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  const st = {
    y: -14, goalY: -14, phase: 1, hitT: -10, calm: 0, scatter: 0, hyper: 0, alive: false,
  };

  return {
    root,
    get active() { return root.visible; },
    rise() {
      root.visible = true;
      st.alive = true;
      st.goalY = 6.2;
      st.calm = 0;
      st.phase = 1;
    },
    hide() { root.visible = false; st.y = st.goalY = -14; },
    hit(t) { st.hitT = t; st.scatter = 1; },
    setPhase(p) { st.phase = p; },
    // defeated: it is not destroyed, it is aimed
    align() { st.calm = 0.0001; },
    restAligned() {
      root.visible = true;
      st.calm = 1;
      st.y = st.goalY = 9;
    },
    update(t, dt, camera) {
      if (!root.visible) return;
      st.y += (st.goalY - st.y) * (1 - Math.exp(-dt * 0.7));
      root.position.y = st.y + Math.sin(t * 0.8) * 0.3;
      if (st.calm > 0 && st.calm < 1) {
        st.calm = Math.min(1, st.calm + dt * 0.25);
        st.goalY = 9;
      }
      const calm = st.calm;
      const flash = Math.max(0, 1 - (t - st.hitT) * 4);
      st.scatter = Math.max(0, st.scatter - dt * 1.5);
      st.hyper += ((st.phase >= 3 && calm === 0 ? 1 : 0) - st.hyper) * dt * 2;

      // face the viewer
      root.lookAt(camera.position.x, root.position.y, camera.position.z);
      // shudder when hit
      body.position.x = flash * Math.sin(t * 90) * 0.3;
      core.rotation.y = t * 0.2;
      lattice.rotation.y = -t * (0.3 + st.phase * 0.2);
      lattice.rotation.x = t * 0.17;

      // colours: red rage, white when hit, green when aligned
      color.setRGB(1, 0.16, 0.16).lerp(new THREE.Color(0x39ff8a), calm);
      if (flash > 0) color.lerp(new THREE.Color(0xffffff), flash);
      latticeMat.color.copy(color);
      tabMat.color.copy(color);
      irisMat.color.copy(color).multiplyScalar(0.8);
      dotMat.color.copy(color);

      // the eye tracks you; it half-closes when calm
      v.copy(camera.position);
      body.worldToLocal(v);
      v.normalize();
      iris.position.x = pupil.position.x = v.x * 0.1;
      iris.position.y = pupil.position.y = v.y * 0.1;
      const blink = Math.sin(t * 0.7) > 0.985 ? 1 : 0;
      lid.rotation.x = -Math.PI / 2 + 0.2 + Math.max(blink, calm * 0.85) * 1.2;

      // tabs orbit; tentacles lash; in hyperfocus they snap into one ring
      const speed = (1 + (st.phase - 1) * 0.6) * (1 - calm * 0.7);
      for (let i = 0; i < N; i++) {
        const o = orbit[i];
        if (o.tentacle >= 0 && calm < 0.5) {
          const side = o.tentacle ? 1 : -1;
          const u = o.k / 18;
          v.set(side * (1.6 + u * 4.5), -0.5 - u * 2 + Math.sin(t * 2.2 * speed + u * 4 + side) * (0.6 + u * 1.6), Math.sin(t * 1.7 + u * 3) * u * 1.5);
          q.setFromAxisAngle(up, t + u * 3);
        } else {
          const a = o.phase + t * o.speed * speed;
          const r = THREE.MathUtils.lerp(o.r, 3.2, Math.max(st.hyper, calm)) * (1 + st.scatter * 0.6);
          const tilt = o.tilt * (1 - Math.max(st.hyper, calm));
          v.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt));
          v.applyAxisAngle(up, o.yawTilt * (1 - Math.max(st.hyper, calm)));
          q.setFromAxisAngle(up, -a + Math.PI / 2);
        }
        m4.compose(v, q, s1);
        tabs.setMatrixAt(i, m4);
      }
      tabs.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NN; i++) {
        const a = i * 2.4 + t * (2 + (i % 5)) * speed;
        const r = 1.8 + (i % 7) * 0.12;
        dots[i * 3] = Math.cos(a) * r;
        dots[i * 3 + 1] = Math.sin(a * 1.3 + i) * r * 0.8;
        dots[i * 3 + 2] = Math.sin(a) * r;
      }
      dotGeo.attributes.position.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// The sanctum coming apart: falling stone, shaking pillars, red fog.
// ---------------------------------------------------------------------------
export function buildCollapse(scene, { pillars, fog, keyLight, sfx }) {
  const N = 60;
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const rocks = new THREE.InstancedMesh(geo, lambert({ map: stoneTexture(33), color: 0xb8b2a8 }), N);
  rocks.frustumCulled = false;
  scene.add(rocks);
  const R = Array.from({ length: N }, () => ({ live: false, p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), s: 0.2, rot: new THREE.Euler(), spin: 0, landed: false }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  // park every rock far below the floor until it is spawned
  {
    const park = new THREE.Matrix4().makeTranslation(0, -50, 0);
    for (let i = 0; i < N; i++) rocks.setMatrixAt(i, park);
  }
  const alarm = new THREE.PointLight(0xff1a1a, 0, 14, 1.5);
  alarm.position.set(-0.2, 2.6, -1.2);
  alarm.layers.enableAll();
  scene.add(alarm);

  const baseFog = fog.color.clone();
  const baseNear = fog.near;
  const baseKey = keyLight.color.clone();
  const red = new THREE.Color(0x2a0303);
  let level = 0, target = 0, spawnT = 0, slot = 0;
  const tilts = pillars.map(() => ({ x: 0, z: 0, gx: 0, gz: 0 }));

  const spawn = () => {
    const r = R[slot++ % N];
    const a = Math.random() * Math.PI * 2;
    const d = 1.5 + Math.random() * 9;
    r.p.set(Math.sin(a) * d, 12 + Math.random() * 6, -1.5 + Math.cos(a) * d);
    // keep the figure's spot clear
    if (Math.hypot(r.p.x - 0.25, r.p.z + 0.3) < 1.3) r.p.x += 2;
    r.v.set(0, -2, 0);
    r.s = 0.12 + Math.random() ** 2 * 0.5;
    r.rot.set(Math.random() * 6, Math.random() * 6, 0);
    r.spin = (Math.random() - 0.5) * 6;
    r.live = true;
    r.landed = false;
  };

  return {
    get level() { return level; },
    start() { target = 1; tilts.forEach((tl) => { tl.gx = (Math.random() - 0.5) * 0.12; tl.gz = (Math.random() - 0.5) * 0.12; }); },
    stop() { target = 0; tilts.forEach((tl) => { tl.gx = tl.gz = 0; }); },
    update(t, dt) {
      // rises over a second or two; clears fast once the boss is aligned
      level += (target - level) * Math.min(1, dt * (target ? 0.8 : 3));
      fog.color.copy(baseFog).lerp(red, level);
      fog.near = baseNear - level * 2;
      keyLight.color.copy(baseKey).lerp(new THREE.Color(0xff6a5a), level * 0.6);
      alarm.intensity = level * (2 + Math.sin(t * 7) * 1.6);
      // pillars sway and lean
      pillars.forEach((pl, i) => {
        const tl = tilts[i];
        const k = Math.min(1, dt * (target ? 0.5 : 3));
        tl.x += (tl.gx - tl.x) * k;
        tl.z += (tl.gz - tl.z) * k;
        pl.group.rotation.x = tl.x + Math.sin(t * 17 + i) * 0.012 * level;
        pl.group.rotation.z = tl.z + Math.cos(t * 13 + i * 2) * 0.012 * level;
      });
      if (level > 0.2 && target > 0) {
        spawnT -= dt;
        if (spawnT <= 0) {
          spawn();
          spawnT = 0.12 + Math.random() * 0.25;
        }
      }
      for (let i = 0; i < N; i++) {
        const r = R[i];
        if (r.live && target === 0) {
          // the sanctum heals: every stone lifts and dissolves like ash
          r.p.y += dt * (0.6 + r.s * 2);
          r.rot.x += dt;
          r.s *= Math.max(0, 1 - dt * 1.4);
          if (r.s < 0.01) {
            r.live = false;
            r.p.set(0, -50, 0);
          }
        } else if (r.live && !r.landed) {
          r.v.y -= 14 * dt;
          r.p.addScaledVector(r.v, dt);
          r.rot.x += r.spin * dt;
          if (r.p.y < r.s * 0.4) {
            r.p.y = r.s * 0.4;
            if (Math.abs(r.v.y) > 4) {
              r.v.y *= -0.25;
              r.v.x = (Math.random() - 0.5) * 2;
              r.v.z = (Math.random() - 0.5) * 2;
              if (r.s > 0.35 && Math.random() < 0.5) sfx?.('crash');
            } else {
              r.landed = true;
            }
          }
        }
        q.setFromEuler(r.rot);
        sc.setScalar(r.s);
        m4.compose(r.p, q, sc);
        rocks.setMatrixAt(i, m4);
      }
      rocks.instanceMatrix.needsUpdate = true;
    },
  };
}
