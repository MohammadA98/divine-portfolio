import * as THREE from 'three';

// "Take the controls": the visitor drives the soldering arm for one small
// job, which is the quickest way to understand teleoperation. The pad moves
// the gripper relative to the camera (left is screen-left, forward is into the
// screen), so it works the same from any angle.
//
// The job: pick up the loose finger segment on the bench and fit it to the
// hand's short finger.

const MOVE = 0.42; // m/s across the bench
const LIFT = 0.36; // m/s up and down
const GRAB = 0.085; // how close the jaws must be to pick something up
const PLACE = 0.085; // how close to the slot to let go
const SEG_HALF = 0.015;
const LIFT_MAX = 0.36; // how high above the bench the jaws may go: stays in shot

const chevron = (rot) => `<svg class="icon" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(${rot}deg)"><path d="M28 62 L50 38 L72 62"/></svg>`;

function marker(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(16, 30); g.lineTo(26, 12); g.lineTo(16, 16); g.lineTo(6, 12);
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false }));
}

export function buildTeleop(scene, { arm, bench, camera, rig, sfx, onExit }) {
  // ---- what's in the world while you drive ----------------------------------
  const pickMark = marker('#ffb040');
  const slotMark = marker('#39ff8a');
  pickMark.scale.set(0.1, 0.1, 1);
  slotMark.scale.set(0.1, 0.1, 1);
  pickMark.renderOrder = slotMark.renderOrder = 10;
  // a ghost of the missing segment, showing where it goes
  const ghost = new THREE.Mesh(
    new THREE.BoxGeometry(0.033, 0.033, 0.062),
    new THREE.MeshBasicMaterial({ color: 0x39ff8a, wireframe: true, transparent: true, depthWrite: false }),
  );
  ghost.position.copy(bench.slot);
  bench.hand.add(ghost);
  // a plumb line from the jaws to whatever is below them: depth is the hard
  // part of driving a robot through a screen
  const plumbGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const plumb = new THREE.Line(plumbGeo, new THREE.LineBasicMaterial({ color: 0x39ff8a, transparent: true, opacity: 0.7, depthTest: false }));
  plumb.frustumCulled = false;
  plumb.renderOrder = 9;
  const foot = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.026, 12), new THREE.MeshBasicMaterial({ color: 0x39ff8a, transparent: true, depthTest: false, side: THREE.DoubleSide }));
  foot.rotation.x = -Math.PI / 2;
  foot.renderOrder = 9;
  const extras = [pickMark, slotMark, plumb, foot];
  extras.forEach((o) => { o.visible = false; scene.add(o); });
  ghost.visible = false;

  // ---- the pad ------------------------------------------------------------------
  const el = document.createElement('div');
  el.id = 'teleop';
  el.hidden = true;
  el.innerHTML = `
    <div class="t-task"><b>TELEOP</b> · <span id="tTask"></span></div>
    <div class="t-pad">
      <span></span><button data-hold="fwd" aria-label="Away">${chevron(0)}</button><span></span>
      <button data-hold="left" aria-label="Left">${chevron(-90)}</button><span></span><button data-hold="right" aria-label="Right">${chevron(90)}</button>
      <span></span><button data-hold="back" aria-label="Toward you">${chevron(180)}</button><span></span>
    </div>
    <div class="t-col">
      <button data-hold="up">RAISE</button>
      <button data-hold="down">LOWER</button>
      <div class="t-hint">R / F</div>
    </div>
    <div class="t-col">
      <button class="grip" id="tGrip">CLOSE</button>
      <div class="t-hint">SPACE</div>
      <button class="quit" id="tQuit">LET GO</button>
      <div class="t-hint">WASD · ESC</div>
    </div>`;
  document.body.appendChild(el);
  const taskEl = el.querySelector('#tTask');
  const gripBtn = el.querySelector('#tGrip');
  const held = new Set();
  el.querySelectorAll('[data-hold]').forEach((b) => {
    const k = b.dataset.hold;
    const on = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); held.add(k); b.classList.add('on'); };
    const off = () => { held.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  gripBtn.onclick = () => api.toggleGrip();
  el.querySelector('#tQuit').onclick = () => api.stop(false);

  // ---- state ---------------------------------------------------------------------
  let active = false;
  let carrying = false;
  let done = false;
  let falling = null; // a dropped segment on its way down
  let missed = false; // the last grip closed on nothing
  let glowUntil = 0; // the fitted piece flashes green for a moment
  const seg = bench.loose;
  const segHome = { pos: seg.position.clone(), rot: seg.rotation.clone(), parent: seg.parent };
  const v = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
  const grip = new THREE.Vector3(), slotW = new THREE.Vector3(), segW = new THREE.Vector3();
  const benchInv = new THREE.Matrix4();

  // surface height under a world point: the bench top if over the slab, else sand
  function surfaceAt(p) {
    benchInv.copy(bench.group.matrixWorld).invert();
    const l = p.clone().applyMatrix4(benchInv);
    return Math.abs(l.x) < 0.31 && Math.abs(l.z) < 0.24 ? bench.top : 0.0;
  }
  function setTask() {
    taskEl.textContent = done ? 'Done. Drive around as long as you like.'
      : carrying ? 'Got it. Carry it to the green marker on the hand, lower it, and open the jaws.'
      : missed ? 'Missed. Lower the jaws right onto the amber piece; the ring under them turns white when you are on it.'
      : 'Lower the jaws onto the amber finger piece (orange marker) and close them.';
  }

  const api = {
    get active() { return active; },
    start() {
      active = true;
      done = false;
      carrying = false;
      missed = false;
      falling = null;
      // put the segment back where it started, in case of a second go
      segHome.parent.attach(seg);
      seg.position.copy(segHome.pos);
      seg.rotation.copy(segHome.rot);
      seg.visible = true;
      // start with the jaws hovering over the bench
      bench.group.updateMatrixWorld();
      arm.teleop.goal.copy(bench.group.localToWorld(new THREE.Vector3(0.02, 1.05, 0.02)));
      arm.teleop.grip = false;
      arm.teleop.active = true;
      gripBtn.textContent = 'CLOSE';
      gripBtn.classList.remove('on');
      extras.forEach((o) => (o.visible = true));
      ghost.visible = true;
      el.hidden = false;
      document.body.classList.add('teleop-mode');
      // over the bench from behind it, where nothing stands in the way: the arm's
      // base off to one side, the figure and shrine out of shot. Aimed a little
      // low so the bench sits above the pad.
      const b = bench.group.position;
      rig.pose({ target: new THREE.Vector3(b.x + 0.1, 0.62, b.z + 0.05), yaw: 3.0, pitch: 0.62, dist: 2.1 });
      setTask();
      sfx('servo');
    },
    stop(success) {
      if (!active) return;
      active = false;
      held.clear();
      el.querySelectorAll('.on').forEach((b) => b.classList.remove('on'));
      if (carrying) { carrying = false; dropHere(); }
      arm.teleop.active = false;
      extras.forEach((o) => (o.visible = false));
      ghost.visible = false;
      el.hidden = true;
      document.body.classList.remove('teleop-mode');
      onExit?.(success);
    },
    toggleGrip() {
      if (!active) return;
      arm.teleop.grip = !arm.teleop.grip;
      gripBtn.textContent = arm.teleop.grip ? 'OPEN' : 'CLOSE';
      gripBtn.classList.toggle('on', arm.teleop.grip);
      sfx('grip');
      arm.gripPoint(grip);
      if (arm.teleop.grip) {
        // closing: did the jaws close on the segment?
        seg.getWorldPosition(segW);
        if (!done && !falling && segW.distanceTo(grip) < GRAB) {
          carrying = true;
          missed = false;
          scene.attach(seg);
          sfx('tick');
        } else if (!done) {
          missed = true;
        }
      } else if (carrying) {
        carrying = false;
        bench.hand.localToWorld(slotW.copy(bench.slot));
        if (grip.distanceTo(slotW) < PLACE) {
          // fitted
          bench.hand.attach(seg);
          seg.position.copy(bench.slot);
          seg.rotation.set(0, 0, 0);
          done = true;
          glowUntil = performance.now() + 2200;
          ghost.visible = false;
          pickMark.visible = slotMark.visible = false;
          sfx('relic');
          // hold the view on the hand long enough to see the piece sit in place
          setTimeout(() => api.stop(true), 2200);
        } else {
          dropHere();
        }
      }
      setTask();
    },
    // keyboard: returns true if the key was ours
    key(e, down) {
      const map = { w: 'fwd', arrowup: 'fwd', s: 'back', arrowdown: 'back', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', r: 'up', q: 'up', f: 'down', e: 'down' };
      const k = map[e.key.toLowerCase()];
      if (k) { e.preventDefault(); down ? held.add(k) : held.delete(k); return true; }
      if (down && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); api.toggleGrip(); return true; }
      if (down && e.key === 'Escape') { api.stop(false); return true; }
      return false;
    },
    update(t, dt) {
      // the fitted piece flashes green, then settles back to amber
      const glow = Math.max(0, glowUntil - performance.now()) / 2200;
      seg.material.emissive.setRGB(0.35 * (1 - glow), 0.19 * (1 - glow) + glow * (0.6 + Math.sin(t * 14) * 0.4), 0.03 * (1 - glow));
      if (falling) {
        falling.vy -= 9.8 * dt;
        seg.position.y += falling.vy * dt;
        if (seg.position.y <= falling.floor) { seg.position.y = falling.floor; falling = null; sfx('tick'); }
      }
      if (!active) return;
      // move the goal in the camera's frame, flattened onto the floor
      camera.getWorldDirection(fwd).setY(0).normalize();
      right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
      v.set(0, 0, 0);
      if (held.has('fwd')) v.add(fwd);
      if (held.has('back')) v.sub(fwd);
      if (held.has('right')) v.add(right);
      if (held.has('left')) v.sub(right);
      if (v.lengthSq()) v.normalize().multiplyScalar(MOVE * dt);
      if (held.has('up')) v.y += LIFT * dt;
      if (held.has('down')) v.y -= LIFT * dt;
      const g = arm.teleop.goal.add(v);
      // stay within reach, clear of the base, and above whatever is below
      g.y = THREE.MathUtils.clamp(g.y, surfaceAt(g) + 0.02, bench.top + LIFT_MAX);
      const off = g.clone().sub(arm.base).setY(0);
      const r = THREE.MathUtils.clamp(off.length(), 0.4, arm.maxReach(g.y));
      off.setLength(r);
      g.x = arm.base.x + off.x;
      g.z = arm.base.z + off.z;
      if (v.lengthSq() && Math.random() < dt * 4) sfx('servo');

      arm.gripPoint(grip);
      if (carrying) {
        seg.position.copy(grip);
        seg.rotation.set(0, Math.atan2(off.x, off.z), 0);
      }
      // markers bob above the segment and the slot
      seg.getWorldPosition(segW);
      bench.hand.localToWorld(slotW.copy(bench.slot));
      pickMark.visible = !carrying && !done;
      slotMark.visible = carrying;
      pickMark.position.copy(segW).y += 0.09 + Math.sin(t * 5) * 0.012;
      slotMark.position.copy(slotW).y += 0.09 + Math.sin(t * 5) * 0.012;
      ghost.material.opacity = carrying ? 0.6 + Math.sin(t * 8) * 0.35 : 0.25;
      // plumb line from the jaws to the surface below
      const floor = surfaceAt(grip);
      const p = plumbGeo.attributes.position;
      p.setXYZ(0, grip.x, grip.y - 0.02, grip.z);
      p.setXYZ(1, grip.x, floor + 0.003, grip.z);
      p.needsUpdate = true;
      foot.position.set(grip.x, floor + 0.004, grip.z);
      // the foot glows brighter when the jaws are right over their target
      const aim = carrying ? slotW : segW;
      const near = Math.hypot(grip.x - aim.x, grip.z - aim.z) < GRAB * 0.8;
      foot.material.color.setHex(near ? 0xffffff : 0x39ff8a);
    },
  };

  function dropHere() {
    seg.getWorldPosition(segW);
    falling = { vy: 0, floor: surfaceAt(segW) + SEG_HALF };
    sfx('grip');
  }

  return api;
}
