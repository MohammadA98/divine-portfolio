import * as THREE from 'three';

// The robed figure, seated on the floor and leaning into the keyboard.
// Built from lofted superellipse cross-sections so the silhouette has real
// shoulders, a waist and a narrow pointed cowl, and flat-shaded so it shares
// the faceted look of the world. It is still drawn in its own full-resolution
// pass (layer FIGURE_LAYER), which keeps its edges crisp against the PS1 dither.
export const FIGURE_LAYER = 1;

const CLOTH = 0xaaa59c;

// Loft a closed tube through horizontal cross-sections.
// Each section: { y, w (half-width, x), d (half-depth, z), cz (centre z), n (squareness) }.
// Angle 0 points at +z (the figure's back); the figure faces -z.
function loft(sections, seg, wobble) {
  const pos = [];
  const idx = [];
  sections.forEach((s, i) => {
    const e = 2 / (s.n || 2);
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const c = Math.cos(th), sn = Math.sin(th);
      let x = s.w * Math.sign(sn) * Math.pow(Math.abs(sn), e);
      let z = s.d * Math.sign(c) * Math.pow(Math.abs(c), e);
      const k = wobble ? 1 + wobble(th, s.y, i) : 1;
      pos.push(x * k, s.y, s.cz + z * k);
    }
  });
  const row = seg + 1;
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Robe: pooled on the floor, narrowing to a waist, widening to square shoulders,
// leaning forward toward the screen.
function robeGeometry() {
  const S = [
    { y: 0.0, w: 0.44, d: 0.5, cz: -0.04, n: 2 },
    { y: 0.05, w: 0.43, d: 0.48, cz: -0.04, n: 2 },
    { y: 0.18, w: 0.37, d: 0.42, cz: -0.06, n: 2.2 },
    { y: 0.32, w: 0.3, d: 0.3, cz: -0.02, n: 2.4 },
    { y: 0.48, w: 0.23, d: 0.17, cz: 0.0, n: 2.4 },
    { y: 0.62, w: 0.22, d: 0.15, cz: -0.03, n: 2.6 },
    { y: 0.8, w: 0.25, d: 0.15, cz: -0.08, n: 2.8 },
    { y: 0.96, w: 0.28, d: 0.15, cz: -0.12, n: 3.2 },
    { y: 1.06, w: 0.29, d: 0.14, cz: -0.15, n: 3.6 },
    { y: 1.12, w: 0.22, d: 0.12, cz: -0.17, n: 3 },
    { y: 1.17, w: 0.09, d: 0.08, cz: -0.19, n: 2 },
    { y: 1.19, w: 0.0, d: 0.0, cz: -0.19, n: 2 },
  ];
  // long vertical folds, strongest at the hem, gone by the shoulders
  return loft(S, 30, (th, y) => {
    const hang = Math.max(0, 1 - y / 0.9);
    return (Math.sin(th * 7 + 0.6) * 0.6 + Math.sin(th * 13 + 2.1) * 0.4) * 0.05 * hang * hang;
  });
}

// Cowl: drapes from the hood down over the shoulders.
function cowlGeometry() {
  return loft([
    { y: -0.24, w: 0.27, d: 0.16, cz: 0.02, n: 3 },
    { y: -0.17, w: 0.22, d: 0.15, cz: 0.01, n: 2.8 },
    { y: -0.08, w: 0.15, d: 0.14, cz: 0.0, n: 2.4 },
    { y: 0.0, w: 0.13, d: 0.14, cz: 0.0, n: 2.2 },
  ], 24, (th) => Math.sin(th * 5) * 0.03);
}

// Hood: head-sized, taller than wide, with a peak falling back and a deep opening.
function hoodGeometry() {
  const geo = new THREE.SphereGeometry(1, 22, 16);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let x = v.x * 0.13, y = v.y * 0.16, z = v.z * 0.15;
    // the peak: upper back pulled up and back into a point
    const ub = Math.max(0, v.y) * Math.max(0, v.z + 0.2) / 1.2;
    y += Math.pow(ub, 2) * 0.09;
    z += Math.pow(ub, 2) * 0.12;
    x *= 1 - Math.pow(ub, 2) * 0.5;
    // the opening at the front (-z)
    const open = Math.max(0, 1 - Math.hypot(v.x / 0.6, (v.y + 0.1) / 0.75));
    if (v.z < -0.3 && open > 0) z += Math.pow(open, 0.7) * 0.15;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Sleeve: shoulder, out to the elbow, forearm forward to the keys.
function sleeveGeometry(side) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.25, 1.04, -0.14),
    new THREE.Vector3(side * 0.31, 0.86, -0.2),
    new THREE.Vector3(side * 0.3, 0.86, -0.36),
    new THREE.Vector3(side * 0.2, 0.92, -0.6),
    new THREE.Vector3(side * 0.15, 0.91, -0.72),
  ], false, 'centripetal');
  const tub = 18, rad = 8;
  const geo = new THREE.TubeGeometry(curve, tub, 0.06, rad, false);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i <= tub; i++) {
    const u = i / tub;
    curve.getPointAt(u, c);
    const r = 0.058 + 0.016 * Math.pow(u, 2); // slightly wider at the cuff
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).normalize().multiplyScalar(r);
      p.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
    }
  }
  geo.computeVertexNormals();
  return { geo, end: curve.getPointAt(1), tangent: curve.getTangentAt(1) };
}

export function buildFigure() {
  const mat = new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.95, metalness: 0, flatShading: true });
  const inner = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8a7e72, roughness: 0.7, flatShading: true });

  const g = new THREE.Group();
  const body = new THREE.Mesh(robeGeometry(), mat);
  g.add(body);

  const hood = new THREE.Group();
  hood.position.set(0, 1.32, -0.22);
  hood.rotation.x = 0.32; // bowed toward the screen
  hood.add(new THREE.Mesh(hoodGeometry(), mat));
  const cowl = new THREE.Mesh(cowlGeometry(), mat);
  cowl.rotation.x = -0.32; // the cowl hangs plumb while the head bows
  hood.add(cowl);
  // the face: a void, with the faintest green reflection of the screen
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), inner);
  face.position.set(0, -0.015, -0.09);
  face.rotation.y = Math.PI;
  hood.add(face);
  const glint = new THREE.Mesh(
    new THREE.CircleGeometry(0.05, 10),
    new THREE.MeshBasicMaterial({ color: 0x39ff8a, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glint.position.set(0, -0.025, -0.095);
  glint.rotation.y = Math.PI;
  hood.add(glint);
  g.add(hood);

  const hands = [];
  for (const side of [-1, 1]) {
    const { geo, end, tangent } = sleeveGeometry(side);
    g.add(new THREE.Mesh(geo, mat));
    const hand = new THREE.Group();
    hand.position.copy(end).addScaledVector(tangent, 0.02);
    hand.position.y -= 0.005;
    // shadow inside the cuff so the opening reads as cloth, not a hand
    const cuffShade = new THREE.Mesh(new THREE.CircleGeometry(0.066, 8), inner);
    cuffShade.position.copy(end);
    cuffShade.lookAt(end.clone().sub(tangent));
    g.add(cuffShade);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.08), skin);
    hand.add(palm);
    const fingers = [];
    for (let k = 0; k < 4; k++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.05), skin);
      f.geometry.translate(0, 0, -0.025);
      f.position.set((k - 1.5) * 0.018, -0.004, -0.04);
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
    // typing and breathing
    update(t, typing) {
      body.scale.y = 1 + Math.sin(t * 1.3) * 0.005;
      hands.forEach(({ hand, fingers, base }, h) => {
        hand.position.y = base.y + (typing ? Math.max(0, Math.sin(t * 9 + h * 2.1)) * 0.008 : 0);
        fingers.forEach((f, k) => {
          f.rotation.x = 0.35 + (typing ? Math.max(0, Math.sin(t * 17 + k * 1.9 + h)) * 0.4 : 0);
        });
      });
    },
  };
}
