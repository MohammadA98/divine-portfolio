import * as THREE from 'three';

// Setting the relics in the hollow. Small copies of all nine appear in a row
// in front of the viewer, then one at a time each rises, flies to its notch,
// hangs for a beat and slams down into the rock with a puff of dust. They stay
// seated in the ring afterwards.

const FRONT_DIST = 1.15; // metres in front of the camera
const SEAT_SIZE = 0.12; // a seated relic's largest dimension
const APPEAR = 0.12; // stagger between relics popping into view
const FIRST_LAUNCH = 1.5;
const LAUNCH_GAP = 0.62;
const FLY = 0.7, HANG = 0.14, SLAM = 0.11;

const ease = (u) => u * u * (3 - 2 * u);
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _camUp = new THREE.Vector3();

// A copy of a relic model, centred on its own bounding box and scaled so its
// largest side is 1 m: the caller sets the real size with .scale.
function miniature(model) {
  const copy = model.clone(true);
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, Math.PI, 0); // the models face +z; turn them toward the viewer
  copy.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(copy);
  const size = box.getSize(new THREE.Vector3());
  copy.position.sub(box.getCenter(new THREE.Vector3()));
  const unit = new THREE.Group();
  unit.add(copy);
  unit.scale.setScalar(1 / Math.max(size.x, size.y, size.z));
  const pivot = new THREE.Group();
  pivot.add(unit);
  return pivot;
}

// Dust: one pool of additive points, coloured by remaining life so they fade.
function dustPool(scene, n = 260) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const life = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 2, sizeAttenuation: false, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  pts.frustumCulled = false;
  scene.add(pts);
  let next = 0;
  const tmp = new THREE.Vector3();
  return {
    burst(at, normal, count = 34) {
      // a ring of grit thrown out across the face, and a little lifted off it
      const a = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : _up).normalize();
      const b = new THREE.Vector3().crossVectors(normal, a);
      for (let k = 0; k < count; k++) {
        const i = next++ % n;
        const th = Math.random() * Math.PI * 2;
        const sp = 0.35 + Math.random() * 0.7;
        tmp.copy(a).multiplyScalar(Math.cos(th) * sp).addScaledVector(b, Math.sin(th) * sp).addScaledVector(normal, 0.15 + Math.random() * 0.5);
        pos.set([at.x, at.y, at.z], i * 3);
        vel.set([tmp.x, tmp.y, tmp.z], i * 3);
        life[i] = 0.5 + Math.random() * 0.6;
      }
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        life[i] -= dt;
        const drag = Math.exp(-dt * 3.5);
        vel[i * 3] *= drag; vel[i * 3 + 1] = vel[i * 3 + 1] * drag - 0.6 * dt; vel[i * 3 + 2] *= drag;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const f = Math.max(0, Math.min(1, life[i] * 1.4)) * 0.55;
        col[i * 3] = 0.85 * f; col[i * 3 + 1] = 0.76 * f; col[i * 3 + 2] = 0.6 * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}

export function buildOffering(scene, { socket, relics }) {
  const dust = dustPool(scene);
  const seatedMinis = [];
  let run = null;

  // seat a miniature in notch i for good (used at the end of a flight, and on
  // load when the hollow was already filled in a past visit)
  function seatFor(i, mini) {
    const { pos, normal } = socket.slot(i);
    mini.position.copy(pos).addScaledVector(normal, SEAT_SIZE * 0.42);
    mini.quaternion.setFromUnitVectors(_up, normal);
    mini.scale.setScalar(SEAT_SIZE);
    socket.group.attach(mini);
    seatedMinis.push(mini);
  }

  return {
    // camera: where the row appears; hooks: { sfx(kind), shake(amount), onSlot(i, n) }
    start(camera, hooks = {}) {
      return new Promise((resolve) => {
        seatedMinis.forEach((m) => m.parent?.remove(m));
        seatedMinis.length = 0;
        socket.busy = true;
        // fit the row to the screen's width (narrow on portrait phones)
        const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * FRONT_DIST;
        const halfW = halfH * camera.aspect;
        const spacing = Math.min(0.19, (halfW * 1.75) / relics.length);
        const frontSize = spacing * 0.86;
        const items = relics.map((r, i) => {
          const mini = miniature(r.model);
          const off = i - (relics.length - 1) / 2;
          mini.scale.setScalar(0.0001);
          scene.add(mini);
          const slot = socket.slot(i);
          return {
            mini, slot, i,
            // place in the row, in camera space: the row rides with the camera
            // until each relic launches, so it is in view even if the camera is
            // still settling
            row: [off * spacing, -halfH * 0.38 + Math.cos(off * 0.35) * 0.04],
            home: new THREE.Vector3(),
            from: null,
            above: slot.pos.clone().addScaledVector(slot.normal, 0.42),
            rest: slot.pos.clone().addScaledVector(slot.normal, SEAT_SIZE * 0.42),
            appear: i * APPEAR,
            launch: FIRST_LAUNCH + i * LAUNCH_GAP,
            spin: Math.random() * Math.PI * 2,
            done: false,
          };
        });
        run = {
          t: 0,
          items,
          hooks,
          landed: 0,
          finish: FIRST_LAUNCH + (relics.length - 1) * LAUNCH_GAP + FLY + HANG + SLAM + 0.7,
          resolve,
          frontSize,
          camera,
        };
      });
    },
    // the hollow was filled on an earlier visit: put the relics straight back
    placeAll() {
      relics.forEach((r, i) => seatFor(i, miniature(r.model)));
    },
    get active() { return !!run; },
    update(t, dt) {
      dust.update(dt);
      if (!run) return;
      run.t += dt;
      const T = run.t;
      const cam = run.camera;
      cam.updateMatrixWorld();
      const fwd = cam.getWorldDirection(_fwd);
      const right = _right.crossVectors(fwd, _up).normalize();
      const up = _camUp.crossVectors(right, fwd);
      for (const it of run.items) {
        if (!it.from) it.home.copy(cam.position).addScaledVector(fwd, FRONT_DIST).addScaledVector(right, it.row[0]).addScaledVector(up, it.row[1]);
        if (it.done) continue;
        const m = it.mini;
        if (T < it.launch) {
          // pop in, then bob and turn in place
          const u = THREE.MathUtils.clamp((T - it.appear) / 0.35, 0, 1);
          const pop = u < 1 ? ease(u) * (1 + Math.sin(u * Math.PI) * 0.25) : 1;
          m.scale.setScalar(Math.max(0.0001, run.frontSize * pop));
          m.position.copy(it.home);
          m.position.y += Math.sin(t * 2.2 + it.i) * 0.012;
          m.rotation.set(0.15, it.spin + t * 0.9, 0);
          continue;
        }
        const k = T - it.launch;
        if (!it.from) { it.from = it.home.clone(); run.hooks.sfx?.('whoosh'); }
        if (k < FLY) {
          // an arc up and over, shrinking to fit the notch, turning to face it
          const u = ease(k / FLY);
          const mid = it.from.clone().lerp(it.above, 0.5).addScaledVector(_up, 0.35);
          const a = it.from.clone().lerp(mid, u);
          const b = mid.clone().lerp(it.above, u);
          m.position.copy(a.lerp(b, u));
          m.scale.setScalar(THREE.MathUtils.lerp(run.frontSize, SEAT_SIZE, u));
          _q.setFromUnitVectors(_up, it.slot.normal);
          m.quaternion.slerp(_q, Math.min(1, dt * 6 + u * 0.2));
        } else if (k < FLY + HANG) {
          // a breath before the drop
          m.position.copy(it.above);
          m.scale.setScalar(SEAT_SIZE);
          _q.setFromUnitVectors(_up, it.slot.normal);
          m.quaternion.slerp(_q, Math.min(1, dt * 12));
        } else if (k < FLY + HANG + SLAM) {
          const u = (k - FLY - HANG) / SLAM;
          m.position.copy(it.above).lerp(it.rest, u * u * u);
        } else {
          // impact
          it.done = true;
          run.landed++;
          socket.seat(it.i);
          seatFor(it.i, m);
          dust.burst(it.slot.pos.clone().addScaledVector(it.slot.normal, 0.02), it.slot.normal);
          run.hooks.sfx?.('slam');
          run.hooks.shake?.(run.landed === run.items.length ? 0.16 : 0.07);
          run.hooks.onSlot?.(it.i, run.landed);
        }
      }
      if (T > run.finish) {
        socket.busy = false;
        const r = run.resolve;
        run = null;
        r();
      }
    },
  };
}
