import * as THREE from 'three';

// The shrouded figure from the wallpaper, seated and typing at the shrine.
// Built from lofted superellipse cross-sections: one continuous drape with
// deep folds, a pointed hood and covered arms, flat-shaded to share the
// faceted look of the world. It is drawn in its own full-resolution pass
// (layer FIGURE_LAYER), which keeps its edges crisp against the PS1 dither.
export const FIGURE_LAYER = 1;

const CLOTH = 0xcdc8bf;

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

// Shroud: one continuous drape, as in the wallpaper. No waist; it falls from
// sloped shoulders to a wide base and pools forward over the lap, with deep
// vertical folds that grow toward the hem.
function robeGeometry() {
  const S = [
    { y: 0.0, w: 0.5, d: 0.56, cz: -0.1, n: 2 },
    { y: 0.05, w: 0.49, d: 0.54, cz: -0.1, n: 2 },
    { y: 0.2, w: 0.43, d: 0.47, cz: -0.12, n: 2.1 },
    { y: 0.38, w: 0.37, d: 0.31, cz: -0.03, n: 2.2 },
    { y: 0.6, w: 0.32, d: 0.22, cz: -0.05, n: 2.3 },
    { y: 0.84, w: 0.29, d: 0.18, cz: -0.1, n: 2.5 },
    { y: 1.0, w: 0.26, d: 0.16, cz: -0.13, n: 2.6 },
    { y: 1.1, w: 0.18, d: 0.13, cz: -0.16, n: 2.3 },
    { y: 1.17, w: 0.09, d: 0.09, cz: -0.18, n: 2 },
    { y: 1.19, w: 0.0, d: 0.0, cz: -0.18, n: 2 },
  ];
  return loft(S, 48, (th, y) => {
    const hang = Math.min(1, Math.max(0, (1.12 - y) / 1.0));
    const f = Math.sin(th * 9 + 0.4) * 0.55 + Math.sin(th * 15 + 2.1 + y * 1.5) * 0.3 + Math.sin(th * 4 + 1) * 0.15;
    return f * (0.012 + 0.085 * hang * hang);
  });
}

// Hood: tall, pointed, with a brim that projects over a dark face and a skirt
// that drapes onto the shoulders.
function hoodGeometry() {
  const geo = loft([
    { y: -0.21, w: 0.21, d: 0.18, cz: 0.03, n: 2.2 },
    { y: -0.13, w: 0.155, d: 0.155, cz: 0.02, n: 2.1 },
    { y: -0.03, w: 0.125, d: 0.148, cz: 0.0, n: 2 },
    { y: 0.06, w: 0.12, d: 0.145, cz: 0.01, n: 2 },
    { y: 0.12, w: 0.108, d: 0.135, cz: 0.025, n: 2 },
    { y: 0.165, w: 0.082, d: 0.11, cz: 0.045, n: 2 },
    { y: 0.195, w: 0.048, d: 0.075, cz: 0.07, n: 2 },
    { y: 0.205, w: 0.02, d: 0.035, cz: 0.095, n: 2 },
    { y: 0.2, w: 0.0, d: 0.0, cz: 0.11, n: 2 },
  ], 32, (th, y) => Math.sin(th * 6) * 0.025 * Math.max(0, -y) * 4);
  // pull the front edge forward into a brim around the face
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (z < -0.08 && y > -0.12 && y < 0.2) {
      const k = Math.min(1, (-0.08 - z) / 0.06) * (1 - Math.abs(y - 0.04) / 0.16);
      p.setZ(i, z - 0.045 * Math.max(0, k));
      p.setX(i, x * (1 + 0.08 * Math.max(0, k)));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Sleeve: shoulder, out to the elbow, forearm forward to the keys.
function sleeveGeometry(side) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.22, 1.03, -0.14),
    new THREE.Vector3(side * 0.3, 0.84, -0.2),
    new THREE.Vector3(side * 0.3, 0.86, -0.36),
    new THREE.Vector3(side * 0.2, 0.92, -0.6),
    new THREE.Vector3(side * 0.15, 0.91, -0.72),
  ], false, 'centripetal');
  const tub = 20, rad = 10;
  const geo = new THREE.TubeGeometry(curve, tub, 0.06, rad, false);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i <= tub; i++) {
    const u = i / tub;
    curve.getPointAt(u, c);
    const r = 0.085 - 0.01 * u + 0.025 * Math.pow(u, 3); // full cloth, flaring at the cuff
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
  hood.position.set(0, 1.33, -0.2);
  hood.rotation.x = 0.3; // bowed toward the screen
  hood.add(new THREE.Mesh(hoodGeometry(), mat));
  // the face: a void deep inside the brim, with the faintest green of the screen
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), inner);
  face.scale.y = 1.35;
  face.position.set(0, 0.03, -0.115);
  face.rotation.y = Math.PI;
  hood.add(face);
  const glint = new THREE.Mesh(
    new THREE.CircleGeometry(0.05, 10),
    new THREE.MeshBasicMaterial({ color: 0x39ff8a, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glint.position.set(0, 0.0, -0.12);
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
