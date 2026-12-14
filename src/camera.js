import * as THREE from 'three';

// A camera that lives on a sphere around a target point. Every "station" is a
// pose {target, yaw, pitch, dist}; moving between them eases all four values,
// which gives the dolly-on-a-rail feel of fixed-camera games without needing
// hand-authored splines. Dragging nudges yaw/pitch around the current pose.
export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.cur = { target: new THREE.Vector3(), yaw: 0, pitch: 0.2, dist: 5 };
    this.goal = { target: new THREE.Vector3(), yaw: 0, pitch: 0.2, dist: 5 };
    this.offset = { yaw: 0, pitch: 0, zoom: 1 };
    this.drag = null;
    this.moved = 0;
    this.enabled = true;
    this.speed = 3.2;
    this.aspectBoost = 1;
    this._bind(dom);
  }

  pose({ target, yaw, pitch, dist }, instant = false) {
    this.goal.target.copy(target);
    // take the short way round
    let dy = yaw - this.cur.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.goal.yaw = this.cur.yaw + dy;
    this.goal.pitch = pitch;
    this.goal.dist = dist;
    this.goal.fit = !!arguments[0].fit;
    this.offset.yaw = 0;
    this.offset.pitch = 0;
    if (instant) {
      this.cur.target.copy(target);
      this.cur.yaw = this.goal.yaw;
      this.cur.pitch = pitch;
      this.cur.dist = dist * (this.goal.fit ? this.aspectBoost : 1);
    }
  }

  _bind(dom) {
    const pts = new Map();
    let pinch0 = 0;
    dom.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        this.drag = { x: e.clientX, y: e.clientY };
        this.moved = 0;
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
        this.drag = null;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0) this.offset.zoom = THREE.MathUtils.clamp(this.offset.zoom * (pinch0 / d), 0.6, 1.8);
        pinch0 = d;
        this.moved = 99;
        return;
      }
      if (!this.drag || !this.enabled) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.drag = { x: e.clientX, y: e.clientY };
      const k = 3.2 / Math.max(window.innerWidth, 600);
      this.offset.yaw += dx * k; // grab-the-world: drag right turns left
      this.offset.pitch = THREE.MathUtils.clamp(this.offset.pitch + dy * k * 0.6, -0.5, 0.5);
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch0 = 0;
      if (pts.size === 0) this.drag = null;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.offset.zoom = THREE.MathUtils.clamp(this.offset.zoom * (1 + Math.sign(e.deltaY) * 0.08), 0.6, 1.8);
    }, { passive: false });
  }

  // Whether the last pointer interaction was a tap (not a drag)
  wasTap() {
    return this.moved < (matchMedia('(pointer: coarse)').matches ? 22 : 8);
  }

  update(dt, parallax) {
    const k = 1 - Math.exp(-dt * this.speed);
    const c = this.cur;
    const g = this.goal;
    c.target.lerp(g.target, k);
    c.yaw += (g.yaw - c.yaw) * k;
    c.pitch += (g.pitch - c.pitch) * k;
    c.dist += (g.dist * this.offset.zoom * (g.fit ? this.aspectBoost : 1) - c.dist) * k;
    // dragging turns the head in place rather than orbiting, so you can look
    // behind you without swinging the camera through the pillars
    const kl = 1 - Math.exp(-dt * 8);
    this.look = this.look || { yaw: 0, pitch: 0 };
    this.look.yaw += (this.offset.yaw - this.look.yaw) * kl;
    this.look.pitch += (this.offset.pitch - this.look.pitch) * kl;

    const cp = Math.cos(c.pitch);
    const pos = this.camera.position;
    pos.set(
      c.target.x + Math.sin(c.yaw) * cp * c.dist,
      Math.max(0.3, c.target.y + Math.sin(c.pitch) * c.dist),
      c.target.z + Math.cos(c.yaw) * cp * c.dist
    );
    if (this.shake) {
      pos.x += (Math.random() - 0.5) * this.shake;
      pos.y += (Math.random() - 0.5) * this.shake;
      pos.z += (Math.random() - 0.5) * this.shake;
    }
    const dir = _dir.copy(c.target).sub(pos);
    dir.applyAxisAngle(_up, this.look.yaw + (parallax?.x || 0) * -0.03);
    _right.crossVectors(dir, _up).normalize();
    dir.applyAxisAngle(_right, (this.look.pitch + (parallax?.y || 0) * 0.02));
    this.camera.lookAt(_dir.add(pos));
  }
}

const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// Pose that looks at `focus` from the sanctum side, along the direction from
// the arc centre.
export function poseFacing(focus, center, dist, pitch = 0.15, yawBias = 0) {
  const dx = focus.x - center.x;
  const dz = focus.z - center.z;
  const yaw = Math.atan2(-dx, -dz) + yawBias;
  return { target: focus.clone(), yaw, pitch, dist };
}
