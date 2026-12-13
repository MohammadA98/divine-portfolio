import * as THREE from 'three';

// The robed figure: the one thing in the sanctum that is NOT low-poly.
// It is drawn in a separate full-resolution pass (layer FIGURE_LAYER) with
// smooth physically-based shading, so it reads crisp against the PS1 world.
export const FIGURE_LAYER = 1;

const CLOTH = 0xb9b5ae;

// smooth hash noise for cloth irregularity
function n3(x, y, z) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
function smoothNoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
    r += n3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return r;
}

function shadeAttr(geo, fn) {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = fn(v, i);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// Robe: a lathe of a kneeling silhouette, then sculpted with hanging folds,
// a train pooled behind, and soft creases. Vertex colour carries fake AO.
function robeGeometry() {
  const prof = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.58, 0.0), new THREE.Vector2(0.6, 0.04),
    new THREE.Vector2(0.53, 0.14), new THREE.Vector2(0.47, 0.32), new THREE.Vector2(0.42, 0.52),
    new THREE.Vector2(0.37, 0.72), new THREE.Vector2(0.33, 0.88), new THREE.Vector2(0.29, 1.0),
    new THREE.Vector2(0.22, 1.1), new THREE.Vector2(0.13, 1.17), new THREE.Vector2(0.0, 1.2),
  ]).getPoints(70);
  const geo = new THREE.LatheGeometry(prof, 120);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const foldVal = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const th = Math.atan2(v.x, v.z); // 0 = +z (back)
    const r = Math.hypot(v.x, v.z);
    if (r < 1e-4) continue;
    const y = v.y;
    const hang = Math.pow(Math.max(0, 1 - y / 1.15), 1.3);
    // hanging folds that wander a little with height
    const f = Math.sin(th * 9 + Math.sin(y * 4) * 0.9) * 0.65 + Math.sin(th * 17 + 1.7 + y * 2) * 0.25 + (smoothNoise(th * 3, y * 6, 1) - 0.5) * 0.4;
    foldVal[i] = f;
    let nr = r + f * (0.006 + 0.034 * hang);
    // train pooled behind the kneeling body
    const back = Math.max(0, Math.cos(th));
    let dz = back * back * 0.28 * Math.pow(Math.max(0, 1 - y / 0.55), 2);
    // ground ripple
    if (y < 0.06) nr *= 1 + Math.sin(th * 7) * 0.04;
    // front flattened where the knees press the cloth
    const front = Math.max(0, -Math.cos(th));
    if (y < 0.5) nr *= 1 - front * 0.08;
    v.x = Math.sin(th) * nr * 0.96;
    v.z = Math.cos(th) * nr * 1.08 + dz;
    // shoulders sit a touch forward, hunched over the keys
    v.z -= Math.max(0, y - 0.75) * 0.22;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  shadeAttr(geo, (pt, i) => {
    const valley = THREE.MathUtils.clamp(0.5 - foldVal[i] * 0.5, 0, 1);
    const ground = THREE.MathUtils.smoothstep(pt.y, 0, 0.25);
    return (0.62 + 0.38 * (1 - valley * 0.55)) * (0.72 + 0.28 * ground);
  });
  return geo;
}

// Hood: a deformed sphere with a soft peak falling backward and a deep
// opening; the inside of the opening is shaded to near black.
function hoodGeometry() {
  const geo = new THREE.SphereGeometry(0.215, 96, 72);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const depth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    x *= 0.98; y *= 1.18; z *= 1.12;
    // the peak: pull upper-back vertices up and back into a soft point
    const ub = Math.max(0, y / 0.236) * Math.max(0, (z + 0.05) / 0.274);
    y += Math.pow(ub, 1.6) * 0.17;
    z += Math.pow(ub, 1.6) * 0.2;
    // heavy vertical creases down the back of the hood
    const back = Math.max(0, z / 0.3);
    x += Math.sin(Math.atan2(x, z) * 7) * 0.012 * back * (1 - Math.max(0, y) * 2);
    // the opening at the front (-z)
    const fr = Math.max(0, -z / 0.224);
    const open = Math.max(0, 1 - Math.hypot(x / 0.12, (y + 0.02) / 0.15));
    if (fr > 0.35 && open > 0) {
      const d = Math.pow(open, 0.6) * Math.min(1, (fr - 0.35) * 3);
      z += d * 0.2;
      depth[i] = d;
    }
    // folds near the rim of the opening
    const fold = Math.sin(Math.atan2(y, x) * 6) * 0.006 * fr;
    x += fold; y += fold * 0.5;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  shadeAttr(geo, (pt, i) => 1 - Math.min(1, depth[i] * 1.6) * 0.97);
  return geo;
}

// Shoulder mantle bridging hood and robe
function mantleGeometry() {
  const prof = new THREE.SplineCurve([
    new THREE.Vector2(0.15, 0.24), new THREE.Vector2(0.24, 0.13), new THREE.Vector2(0.33, 0.0),
    new THREE.Vector2(0.37, -0.12), new THREE.Vector2(0.36, -0.2),
  ]).getPoints(30);
  const geo = new THREE.LatheGeometry(prof, 96);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const th = Math.atan2(v.x, v.z);
    const r = Math.hypot(v.x, v.z);
    const f = Math.sin(th * 11) * 0.008 * (1 - (v.y + 0.2) / 0.44);
    const nr = r + f;
    p.setXYZ(i, Math.sin(th) * nr * 1.05, v.y, Math.cos(th) * nr * 1.0);
  }
  geo.computeVertexNormals();
  shadeAttr(geo, (pt) => 0.85 + 0.15 * THREE.MathUtils.smoothstep(pt.y, -0.2, 0.2));
  return geo;
}

// Sleeve along a curve, widening toward a heavy cuff
function sleeveGeometry(side) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.29, 1.0, 0.02),
    new THREE.Vector3(side * 0.34, 0.8, -0.12),
    new THREE.Vector3(side * 0.26, 0.72, -0.36),
    new THREE.Vector3(side * 0.15, 0.78, -0.58),
  ]);
  const tub = 64, rad = 24;
  const geo = new THREE.TubeGeometry(curve, tub, 0.1, rad, false);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i <= tub; i++) {
    const u = i / tub;
    curve.getPointAt(u, c);
    const r = 0.062 + 0.042 * Math.pow(u, 2.2);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).normalize();
      const fold = 1 + Math.sin(j / rad * Math.PI * 2 * 4 + u * 6) * 0.07 * u;
      // cuff hangs lower than it rises
      v.multiplyScalar(r * fold);
      if (u > 0.6) v.y -= Math.max(0, -v.y) * 0.5 * (u - 0.6);
      p.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
    }
  }
  geo.computeVertexNormals();
  shadeAttr(geo, () => 0.92);
  const end = curve.getPointAt(1);
  const tangent = curve.getTangentAt(1);
  return { geo, end, tangent };
}

export function buildFigure() {
  const mat = new THREE.MeshStandardMaterial({
    color: CLOTH, roughness: 0.95, metalness: 0, vertexColors: true,
  });
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8c847a, roughness: 0.6 });

  const g = new THREE.Group();
  const body = new THREE.Mesh(robeGeometry(), mat);
  g.add(body);

  const mantle = new THREE.Mesh(mantleGeometry(), mat);
  mantle.position.set(0, 1.12, -0.05);
  g.add(mantle);

  const hood = new THREE.Group();
  hood.position.set(0, 1.33, -0.1);
  hood.rotation.x = 0.28; // bowed toward the screen
  const hoodMesh = new THREE.Mesh(hoodGeometry(), mat);
  hood.add(hoodMesh);
  // the face: an absolute void with the faintest green reflection of the screen
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), voidMat);
  face.position.set(0, -0.01, -0.12);
  face.rotation.y = Math.PI;
  hood.add(face);
  const glint = new THREE.Mesh(
    new THREE.CircleGeometry(0.06, 24),
    new THREE.MeshBasicMaterial({ color: 0x39ff8a, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glint.position.set(0, -0.02, -0.125);
  glint.rotation.y = Math.PI;
  hood.add(glint);
  g.add(hood);

  const hands = [];
  for (const side of [-1, 1]) {
    const { geo, end, tangent } = sleeveGeometry(side);
    g.add(new THREE.Mesh(geo, mat));
    // hand: a slim palm and four fingers resting on the keys
    const hand = new THREE.Group();
    hand.position.copy(end).addScaledVector(tangent, 0.02);
    hand.position.y -= 0.03;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 24, 16), skin);
    palm.scale.set(1, 0.45, 1.4);
    hand.add(palm);
    const fingers = [];
    for (let k = 0; k < 4; k++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.045, 6, 12), skin);
      f.rotation.x = Math.PI / 2 + 0.5;
      f.position.set((k - 1.5) * 0.019, -0.012, -0.065);
      hand.add(f);
      fingers.push(f);
    }
    g.add(hand);
    hands.push({ hand, fingers, base: hand.position.clone() });
  }

  g.traverse((o) => o.layers.set(FIGURE_LAYER));

  return {
    group: g,
    hood,
    body,
    // animate typing and breathing
    update(t, typing) {
      body.scale.y = 1 + Math.sin(t * 1.3) * 0.006;
      mantle.position.y = 1.12 + Math.sin(t * 1.3) * 0.004;
      hands.forEach(({ hand, fingers, base }, h) => {
        hand.position.y = base.y + (typing ? Math.max(0, Math.sin(t * 9 + h * 2.1)) * 0.008 : 0);
        fingers.forEach((f, k) => {
          f.rotation.x = Math.PI / 2 + 0.5 + (typing ? Math.max(0, Math.sin(t * 17 + k * 1.9 + h)) * 0.35 : 0);
        });
      });
    },
  };
}
