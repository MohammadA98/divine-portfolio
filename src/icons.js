// Every glyph in the UI as a vector path in a 100x100 box, drawn as strokes.
// Fonts are unreliable here: phones swap symbols like ⛴ and ↗ for colour
// emoji, and most have no Phoenician font for 𐤌 at all. A path looks the
// same everywhere, on a canvas (Path2D) and in the DOM (inline SVG).
//
// Each icon is a list of [d, fill?] pairs: stroked by default, filled when
// the second element is true.

const MEM = [['M24 38 L38 58 L50 42 L62 58 L78 34 Q72 70 46 90']];

export const ICONS = {
  // ---- speakers ----------------------------------------------------------------
  mem: MEM,
  // Aydi-Achdi: an eye that never closes, ringed by browser tabs pulling it every way
  boss: [
    ['M14 50 Q50 18 86 50 Q50 82 14 50 Z'],
    ['M50 38 L56 50 L50 62 L44 50 Z', true],
    ['M30 18 L34 8 H48 L52 18'],
    ['M58 16 L62 6 H76 L80 16'],
    ['M8 30 L4 22 L12 14 L20 18'],
    ['M80 18 L88 14 L96 22 L92 30'],
    ['M20 82 L16 92 H30 L34 84'],
    ['M66 84 L70 92 H84 L80 82'],
  ],
  // the hollow: a ring with nine notches
  hollow: [
    ['M50 22 A28 28 0 1 1 49.9 22 Z'],
    ...Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 - Math.PI / 2;
      const x = 50 + Math.cos(a) * 42, y = 50 + Math.sin(a) * 42;
      return [`M${(x - 4).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y - 4).toFixed(1)} L${(x + 4).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y + 4).toFixed(1)} Z`, true];
    }),
  ],
  // the machine: a terminal with a prompt
  machine: [['M12 18 H88 V70 H12 Z'], ['M24 34 L34 42 L24 50'], ['M40 52 H56'], ['M36 84 H64 M50 70 V84']],
  // a relic: a cut gem
  relic: [['M50 10 L82 40 L50 90 L18 40 Z'], ['M18 40 H82 M36 40 L50 10 L64 40 M36 40 L50 90 L64 40']],
  // the SO-101 arm: its pillar, and the arm itself when it talks
  arm: [['M18 88 H62'], ['M40 88 V72 L30 44 L66 24'], ['M66 24 L80 16 M66 24 L76 36']],

  // ---- pillars (one per project id) -------------------------------------------
  bee: [['M50 8 L86 29 L86 71 L50 92 L14 71 L14 29 Z'], ['M50 34 L64 42 V58 L50 66 L36 58 V42 Z', true]],
  glados: [['M50 12 A38 38 0 1 1 49.9 12 Z'], ['M50 36 A14 14 0 1 1 49.9 36 Z', true]],
  homepi: [['M12 50 L50 14 L88 50'], ['M24 40 V86 H76 V40'], ['M42 86 V62 H58 V86']],
  ferry: [
    ['M8 58 H92 L80 78 H20 Z'],
    ['M28 58 V42 H68 V58'],
    ['M42 42 V26 H54 V42'],
    ['M10 90 Q20 84 30 90 T50 90 T70 90 T90 90'],
  ],
  workstation: MEM,
  torrent: [['M50 8 V46'], ['M18 46 H82'], ['M30 62 H70'], ['M42 78 H58']],
  asl: [['M8 50 C24 6 36 6 50 50 S76 94 92 50']],
  vrcv: [
    ['M10 34 Q10 26 18 26 H82 Q90 26 90 34 V64 Q90 72 82 72 H60 L50 60 L40 72 H18 Q10 72 10 64 Z'],
    ['M34 38 A10 10 0 1 1 33.9 38 Z'],
    ['M66 38 A10 10 0 1 1 65.9 38 Z'],
  ],
  digits: [['M24 16 H78 L40 88'], ['M38 52 H66']],
  sentiment: [['M50 14 V86 M30 86 H70'], ['M16 30 H84'], ['M16 30 L6 56 H26 Z'], ['M84 30 L74 56 H94 Z']],
  stock: [['M8 84 L34 56 L52 68 L88 26'], ['M64 26 H88 V50']],
};
export function iconFor(id) {
  return ICONS[id] || ICONS.relic;
}

// Inline SVG for the DOM. Colour comes from CSS `currentColor`.
export function iconSVG(id, { stroke = 7 } = {}) {
  const parts = iconFor(id).map(([d, fill]) => fill
    ? `<path d="${d}" fill="currentColor" stroke="none"/>`
    : `<path d="${d}"/>`).join('');
  return `<svg class="icon" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${parts}</svg>`;
}

// Draw onto a 2D canvas, centred at (cx, cy), `size` pixels across.
export function drawIcon(g, id, cx, cy, size, stroke = 7) {
  g.save();
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(size / 100, size / 100);
  g.lineWidth = stroke;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [d, fill] of iconFor(id)) {
    const p = new Path2D(d);
    if (fill) g.fill(p);
    else g.stroke(p);
  }
  g.restore();
}
