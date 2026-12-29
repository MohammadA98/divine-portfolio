import * as THREE from 'three';
import './style.css';
import { PS1Renderer, PS1 } from './ps1.js';
import { buildWorld, ARC_CENTER, HOME_VIEW, HOME_CAM } from './world.js';
import { CameraRig, poseFacing } from './camera.js';
import { Hymn } from './audio.js';
import { Terminal } from './terminal.js';
import { OPEN_SOURCE, OWNER, PROJECTS, RELICS, INTRO, LORE, HINTS, FINALE, BOSS } from './content.js';
import { buildBoss, buildCollapse } from './boss.js';
import { Fight } from './fight.js';
import { iconSVG } from './icons.js';
import { buildOffering } from './offering.js';
import { buildTeleop } from './teleop.js';
import { paintTablet, sealImage, TEXEL } from './letterart.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SAVE_KEY = 'divine-machinery-save-v1';

// ---------------------------------------------------------------------------
// Save state ("memory card")
// ---------------------------------------------------------------------------
const state = {
  read: new Set(),
  relics: new Set(),
  awake: false,
  secret: false,
  metFigure: false,
  lore: 0,
  muted: false,
  bossBeaten: false,
};
let inBoss = false; // never saved: a reload mid-fight returns to the filled-socket moment
let seating = false; // the relics are on their way into the hollow
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!s) return false;
    state.read = new Set(s.read || []);
    state.relics = new Set(s.relics || []);
    state.awake = !!s.awake;
    state.secret = !!s.secret;
    state.metFigure = !!s.metFigure;
    state.lore = s.lore || 0;
    state.muted = !!s.muted;
    state.bossBeaten = !!s.bossBeaten;
    return state.read.size + state.relics.size > 0 || state.metFigure;
  } catch { return false; }
}
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      read: [...state.read], relics: [...state.relics], awake: state.awake, secret: state.secret,
      metFigure: state.metFigure, lore: state.lore, muted: state.muted, bossBeaten: state.bossBeaten,
    }));
  } catch { /* private mode: progress just won't persist */ }
}
const hadSave = load();

// ---------------------------------------------------------------------------
// Plain portfolio: always available, and the fallback when WebGL is missing
// ---------------------------------------------------------------------------
function renderPlain() {
  const el = $('plain');
  const proj = PROJECTS.map((p) => `
    <h3>${p.name}</h3>
    <p class="tag">${p.tagline}</p>
    ${p.body.map((b) => `<p>${b}</p>`).join('')}
    <p class="meta">${p.stack.join(' · ')}${p.links.map((l) => ` · <a href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`).join('')}</p>`).join('');
  const rel = RELICS.map((r) => `<h3>${r.interest}</h3><p>${r.text}</p>`).join('');
  const contact = [
    `<a href="${OWNER.github}" target="_blank" rel="noopener">GitHub</a>`,
    OWNER.linkedin && `<a href="${OWNER.linkedin}" target="_blank" rel="noopener">LinkedIn</a>`,
    OWNER.resume && `<a href="${OWNER.resume}" target="_blank" rel="noopener">Résumé</a>`,
  ].filter(Boolean).join(' · ');
  el.innerHTML = `<div class="plain-inner">
    <header><div class="mem">${iconSVG('mem')}</div><div><h1>${OWNER.name.toUpperCase()}</h1><p class="meta">${OWNER.title}</p></div></header>
    <p>I build machines that think and machines that move. Master's in AI; now in robotics at Evolve Robotics, working on teleoperation. I run my own Linux workstation like a product and fill my evenings with robot arms, local voice assistants and a house that deploys itself.</p>
    <p>${contact}${OWNER.email ? ' · <button class="link inline" id="plainLetter">write me a letter</button>' : ''}</p>
    ${state.bossBeaten ? '<p class="done">◆ Sanctum complete. You woke the machine, found every relic and aimed the boss. Here is everything, plainly.</p>' : ''}
    <h2>Open source</h2>${OPEN_SOURCE.map((l) => `<p>${l}</p>`).join('')}
    <h2>Works</h2>${proj}
    <h2>Interests</h2>${rel}
    <button class="back" id="plainBack">${webglOK ? '← return to the sanctum' : 'the 3D sanctum needs WebGL, which this browser lacks'}</button>
  </div>`;
  $('plainBack').onclick = () => { if (webglOK) showPlain(false); };
  if ($('plainLetter')) $('plainLetter').onclick = () => openLetter();
}
function showPlain(on) {
  $('plain').hidden = !on;
  document.body.classList.toggle('plain-mode', on);
  if (on) { renderPlain(); $('plain').scrollTop = 0; }
}

const webglOK = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
})();

document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = iconSVG(el.dataset.icon)));
$('toPlain').onclick = () => showPlain(true);
if (!webglOK) {
  $('title').hidden = true;
  showPlain(true);
  throw new Error('WebGL unavailable: showing plain portfolio');
}

// ---------------------------------------------------------------------------
// Renderer, scene, world
// ---------------------------------------------------------------------------
const canvas = $('gl');
const ps1 = new PS1Renderer(canvas, { mobile: isTouch });
if (reducedMotion) { PS1.enabled.value = 0; ps1.postMat.uniforms.uDither.value = 0; }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 60);
const world = buildWorld(scene);
const rig = new CameraRig(camera, canvas);
const boss = buildBoss(scene);
const offering = buildOffering(scene, { socket: world.socket, relics: world.relics });
const collapse = buildCollapse(scene, { pillars: world.pillars, fog: scene.fog, keyLight: world.keyLight, sfx: (k) => hymn.sfx(k) });
if (import.meta.env.DEV || location.hash === "#debug") window.__dm = { THREE, scene, camera, world, rig, hymn: null };
const hymn = new Hymn();
hymn.muted = state.muted;
if (window.__dm) window.__dm.hymn = hymn;

const HOME = { ...HOME_VIEW, target: HOME_VIEW.target.clone(), fit: true };
const OPENING = { target: new THREE.Vector3(0, 2.5, -2), yaw: -0.3, pitch: 0.55, dist: 15 };
rig.pose(OPENING, true);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  // portrait phones: pull back so the horseshoe still fits
  rig.aspectBoost = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 1.1 : 1;
  camera.fov = camera.aspect < 1 ? 68 : 55;
  camera.updateProjectionMatrix();
  ps1.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// Restore world state from the memory card
for (const p of world.pillars) if (state.read.has(p.id)) p.setRead();
for (const r of world.relics) if (state.relics.has(r.id)) r.take(0);
if (state.awake) { world.wake(); world.screen.setAwake(awakeLines()); }
if (state.secret) world.revealSecret();
if (state.bossBeaten) { boss.restAligned(); offering.placeAll(); }

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function updateHUD() {
  const n = state.read.size;
  $('inscr').textContent = `${n}/${PROJECTS.length}`;
  // one pip per relic, so it is obvious what you carry
  $('relicCount').textContent = '◆'.repeat(state.relics.size) + '◇'.repeat(RELICS.length - state.relics.size);
  $('relicCount').title = `${state.relics.size} of ${RELICS.length} relics`;
  $('inscr').parentElement.classList.toggle('done', n === PROJECTS.length);
  $('relicCount').parentElement.classList.toggle('done', state.relics.size === RELICS.length);
  const allR = state.relics.size === RELICS.length;
  $('objTitle').textContent = inBoss ? `DEFEAT ${BOSS.name}`
    : state.bossBeaten ? 'SANCTUM COMPLETE'
    : allR ? 'SET THE RELICS IN THE HOLLOW'
    : state.awake ? 'FIND THE RELICS'
    : 'WAKE THE MACHINE';
  world.socket.set(state.relics.size, allR && !state.bossBeaten && !inBoss, inBoss && !seating);
  $('muteBtn').classList.toggle('off', state.muted);
  const level = 1
    + (n > 0 || state.relics.size > 0 ? 1 : 0)
    + (n >= 4 || state.relics.size >= 3 ? 1 : 0)
    + (state.awake ? 1 : 0);
  hymn.setLayers(level, state.relics.size >= 5 || state.bossBeaten);
  labels.forEach((l) => l.el.classList.toggle('read', state.read.has(l.pillar.id)));
}

let hintTimer;
function hint(text, ms = 6000) {
  const el = $('hint');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (el.hidden = true), ms);
}

let toastTimer;
function toast(text, ms = 3200) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}

function flash(amount = 0.8) {
  const f = $('flash');
  f.style.transition = 'none';
  f.style.opacity = amount;
  void f.offsetWidth;
  f.style.transition = 'opacity 1.4s ease';
  f.style.opacity = 0;
}

// ---------------------------------------------------------------------------
// Floating labels over pillars
// ---------------------------------------------------------------------------
const labels = world.pillars.map((pillar) => {
  const el = document.createElement('div');
  el.className = 'wlabel';
  el.textContent = pillar.proj.name;
  $('labels').appendChild(el);
  return { el, pillar };
});
const v3 = new THREE.Vector3();
function updateLabels() {
  const w = window.innerWidth, h = window.innerHeight;
  const hide = !$('panel').hidden && w <= 720;
  for (const l of labels) {
    v3.copy(l.pillar.top).add(new THREE.Vector3(0, 0.55, 0)).project(camera);
    const on = !hide && started && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    l.el.style.opacity = on ? 1 : 0;
    if (on) {
      l.el.style.left = `${((v3.x + 1) / 2) * w}px`;
      l.el.style.top = `${((1 - v3.y) / 2) * h}px`;
    }
  }
}

// ---------------------------------------------------------------------------
// Dialogue box with typewriter text
// ---------------------------------------------------------------------------
// Each speaker has a portrait, so it's always clear who is talking.
function speakerIcon(name) {
  if (name === 'MOHAMMAD') return 'mem';
  if (name === BOSS.name) return 'boss';
  return { 'THE HOLLOW': 'hollow', 'THE MACHINE': 'machine', 'SO-101': 'arm' }[name] || 'relic';
}
const dialogue = {
  el: $('dialogue'),
  text: $('dlText'),
  name: $('dlName'),
  next: $('dlNext'),
  portrait: $('dlPortrait'),
  choicesEl: $('dlChoices'),
  lines: [],
  choices: null,
  i: 0,
  typing: false,
  full: '',
  timer: null,
  resolve: null,
  get open() { return !this.el.hidden; },
  get asking() { return !!this.choices && !this.choicesEl.hidden; },
  // Resolves when the dialogue closes: with the index of the chosen option
  // when `choices` is given (-1 if dismissed), otherwise with nothing.
  show(lines, name = 'MOHAMMAD', choices = null) {
    return new Promise((resolve) => {
      if (this.resolve) this.resolve(this.choices ? -1 : undefined);
      this.lines = lines;
      this.choices = choices;
      this.i = 0;
      this.resolve = resolve;
      this.name.textContent = name;
      const icon = speakerIcon(name);
      this.portrait.innerHTML = iconSVG(icon);
      this.portrait.className = `portrait ${icon}`;
      this.el.classList.toggle('boss', icon === 'boss');
      this.choicesEl.hidden = true;
      this.el.hidden = false;
      hymn.duck(true);
      this._type();
    });
  },
  _type() {
    this.full = this.lines[this.i];
    this.text.textContent = '';
    this.typing = true;
    this.next.classList.remove('ready');
    let k = 0;
    clearInterval(this.timer);
    const chars = [...this.full];
    this.timer = setInterval(() => {
      k++;
      this.text.textContent = chars.slice(0, k).join('');
      if (k % 2 === 0 && chars[k - 1] !== ' ') hymn.sfx('blip');
      if (k >= chars.length) this._done();
    }, reducedMotion ? 1 : 24);
  },
  _done() {
    clearInterval(this.timer);
    this.text.textContent = this.full;
    this.typing = false;
    if (this.choices && this.i === this.lines.length - 1) return this._ask();
    this.next.classList.add('ready');
  },
  _ask() {
    this.choicesEl.innerHTML = '';
    this.choices.forEach((label, k) => {
      const b = document.createElement('button');
      b.innerHTML = `${isTouch ? '' : `<span class="key">${k + 1}</span>`}${label}`;
      if (k > 0) b.className = 'alt';
      b.onclick = (e) => { e.stopPropagation(); this.choose(k); };
      this.choicesEl.appendChild(b);
    });
    this.choicesEl.hidden = false;
    if (!isTouch) this.choicesEl.firstChild.focus({ preventScroll: true });
  },
  choose(k) {
    if (!this.asking || !this.choices[k]) return;
    hymn.sfx('open');
    this.close(k);
  },
  advance() {
    if (!this.open) return;
    if (this.typing) return this._done();
    if (this.asking) return; // a question waits for an answer
    this.i++;
    if (this.i < this.lines.length) return this._type();
    this.close();
  },
  close(result) {
    clearInterval(this.timer);
    this.el.hidden = true;
    this.choicesEl.hidden = true;
    this.el.classList.remove('boss');
    hymn.duck(false);
    const r = this.resolve;
    const asked = !!this.choices;
    this.resolve = null;
    this.choices = null;
    r?.(asked ? (result ?? -1) : undefined);
  },
};
dialogue.el.addEventListener('click', () => dialogue.advance());

// ---------------------------------------------------------------------------
// Project panel
// ---------------------------------------------------------------------------
let station = 0; // 0 = home, 1..7 = pillars in world order
let panelOpen = null;
function openPanel(id) {
  const p = PROJECTS.find((x) => x.id === id);
  panelOpen = id;
  $('pGlyph').innerHTML = iconSVG(p.id);
  $('pTitle').textContent = p.name;
  $('pTag').textContent = p.tagline;
  $('pBody').innerHTML = p.body.map((b) => `<p>${b}</p>`).join('');
  $('pStack').innerHTML = p.stack.map((s) => `<li>${s}</li>`).join('');
  $('pLinks').innerHTML = p.links.map((l) => `<a href="${l.url}" target="_blank" rel="noopener">${l.label} ↗\uFE0E</a>`).join('');
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  hymn.sfx('open');
  markRead(id);
}
function closePanel() {
  if ($('panel').hidden) return;
  $('panel').hidden = true;
  panelOpen = null;
  hymn.sfx('close');
  maybeWake();
}
$('panelClose').onclick = () => { closePanel(); goHome(); };
$('pPrev').onclick = () => stepStation(-1);
$('pNext').onclick = () => stepStation(1);

function markRead(id) {
  if (state.read.has(id)) return;
  state.read.add(id);
  world.pillars.find((p) => p.id === id).setRead();
  save();
  updateHUD();
  const n = state.read.size;
  if (n < PROJECTS.length) toast(`INSCRIPTION RESTORED · ${n}/${PROJECTS.length}`);
  else toast('ALL INSCRIPTIONS RESTORED');
}

// ---------------------------------------------------------------------------
// Camera stations
// ---------------------------------------------------------------------------
// Frame the pillar so the panel doesn't cover it: to the left of a desktop
// side panel, above a phone's bottom sheet.
function pillarPose(p) {
  const pose = poseFacing(p.focus.clone().setY(p.focus.y + 0.6), ARC_CENTER, 4.4, 0.12);
  if (window.innerWidth > 720) {
    const right = new THREE.Vector3(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw));
    pose.target.addScaledVector(right, 1.3);
  } else {
    // phone: the sheet covers the bottom; put the hologram in the top third
    pose.target.copy(p.top).y -= 1.6;
    pose.dist = 5.5;
    pose.pitch = 0.05;
  }
  return pose;
}
function goHome() {
  station = 0;
  rig.pose(HOME);
}
function goPillar(idx, open = true) {
  station = idx + 1;
  const p = world.pillars[idx];
  rig.pose(pillarPose(p));
  hymn.sfx('step');
  if (open) openPanel(p.id);
}
function stepStation(dir) {
  dialogue.open && dialogue.close();
  const n = world.pillars.length;
  let s = station + dir;
  if (s > n) s = 0;
  if (s < 0) s = n;
  if (s === 0) { closePanel(); goHome(); } else goPillar(s - 1, true);
}
$('prevBtn').onclick = () => stepStation(-1);
$('nextBtn').onclick = () => stepStation(1);
$('homeBtn').onclick = () => { closePanel(); dialogue.open && dialogue.close(); goHome(); };

// ---------------------------------------------------------------------------
// Interactions
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
raycaster.layers.enableAll();
// Forgiving picks: a direct hit wins; otherwise anything whose centre is
// within a thumb's width of the tap on screen.
const _proj = new THREE.Vector3();
function nearTargets() {
  return [
    ...world.relics.map((r) => ({ p: r.focus, data: { kind: 'relic', id: r.id } })),
    { p: world.socket.position, data: { kind: 'socket', id: 'socket' } },
    { p: world.figureFocus, data: { kind: 'figure', id: 'figure' } },
    ...world.pillars.map((p) => ({ p: p.top, data: { kind: 'pillar', id: p.id } })),
  ];
}
function pick(clientX, clientY) {
  ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(world.interactive, false);
  if (hits.length) return hits[0].object.userData;
  const reach = isTouch ? 70 : 46;
  let best = null, bestD = reach;
  for (const t of nearTargets()) {
    _proj.copy(t.p).project(camera);
    if (_proj.z > 1) continue;
    const sx = (_proj.x + 1) / 2 * window.innerWidth, sy = (1 - _proj.y) / 2 * window.innerHeight;
    const d = Math.hypot(sx - clientX, sy - clientY);
    if (d < bestD && camera.position.distanceTo(t.p) < 22) { bestD = d; best = t.data; }
  }
  return best;
}

// Tap the ground to walk there: the camera keeps its heading and moves up
// close, so whatever was small in the distance becomes easy to touch.
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _walk = new THREE.Vector3();
function walkTo(clientX, clientY) {
  ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, _walk)) return false;
  // stay inside the ruins
  const off = _walk.clone().sub(ARC_CENTER).setY(0);
  if (off.length() > 13) off.setLength(13);
  const dest = ARC_CENTER.clone().add(off).setY(0.7);
  const from = camera.position;
  const yaw = Math.atan2(from.x - dest.x, from.z - dest.z);
  closePanel();
  station = -1;
  rig.pose({ target: dest, yaw, pitch: 0.38, dist: 3.6 });
  world.walkMarker?.(dest);
  hymn.sfx('step');
  return true;
}

// triple tap on the figure reveals the hidden glyph; counts taps made while
// the dialogue is open too, since those would otherwise just advance text
let figureTaps = [];
function countFigureTap() {
  const now = performance.now();
  figureTaps = figureTaps.filter((t) => now - t < 2000);
  figureTaps.push(now);
  if (figureTaps.length >= 3 && !state.secret) {
    figureTaps = [];
    dialogue.open && dialogue.close();
    revealSecret();
    return true;
  }
  return false;
}
async function talkToFigure() {
  closePanel();
  station = 0;
  rig.pose({ target: world.figureFocus.clone().add(new THREE.Vector3(0, 0.2, 0)), yaw: world.figureYaw - 0.1, pitch: 0.15, dist: 3.0 });

  let lines;
  if (!state.metFigure) {
    state.metFigure = true;
    lines = [...INTRO];
  } else {
    lines = [...LORE[state.lore % LORE.length]];
    state.lore++;
  }
  const n = state.read.size;
  if (n === 0) lines.push(HINTS.noneRead);
  else if (n < PROJECTS.length) lines.push(HINTS.someRead(n, PROJECTS.length));
  else lines.push(HINTS.allRead(state.relics.size, RELICS.length));
  save();
  await dialogue.show(lines);
}

function focusShrine() {
  closePanel();
  station = 0;
  rig.pose({ target: world.shrineFocus.clone(), yaw: -0.35, pitch: 0.05, dist: 2.3 });
  setTimeout(() => {
    if (inBoss) {
      if (!fight.active) fight.start();
      else terminal.el.hidden = false;
      return;
    }
    if (state.awake && !terminal.booted) terminal.boot();
    else terminal.open();
  }, 450);
}

async function takeRelic(id) {
  const relic = world.relics.find((r) => r.id === id);
  closePanel();
  station = 0;
  rig.pose(poseFacing(relic.focus, ARC_CENTER, 2.6, 0.2));
  const fresh = !state.relics.has(id);
  if (fresh) {
    state.relics.add(id);
    relic.take(clock.elapsed);
    save();
    updateHUD();
    hymn.sfx('relic');
    if (id === 'flight') setTimeout(() => hymn.sfx('brrt'), 400);
    if (id === 'radio') setTimeout(() => hymn.sfx('static'), 300);
    if (id === 'controller') setTimeout(() => hymn.sfx('jingle'), 500);
    if (id === 'baofeng') setTimeout(() => hymn.sfx('squelch'), 300);
    toast(`RELIC FOUND · ${relic.data.interest.toUpperCase()} · ${state.relics.size}/${RELICS.length}`);
  }
  await dialogue.show([relic.data.text], relic.data.name.toUpperCase());
  if (fresh && state.relics.size === RELICS.length) allRelics();
}

function interact(data) {
  if (!data) return;
  idleReset();
  switch (data.kind) {
    case 'figure': return talkToFigure();
    case 'pillar': {
      const idx = world.pillars.findIndex((p) => p.id === data.id);
      dialogue.open && dialogue.close();
      return goPillar(idx, true);
    }
    case 'shrine': return focusShrine();
    case 'relic': return takeRelic(data.id);
    case 'socket': return onSocket();
    case 'arm': return talkToArm();
  }
}

canvas.addEventListener('pointerup', (e) => {
  if (!started || !rig.wasTap() || teleop.active) return;
  const hit = pick(e.clientX, e.clientY);
  if (hit?.kind === 'figure' && countFigureTap()) return;
  if (dialogue.open) { dialogue.advance(); return; }
  if (hit) interact(hit);
  else if (!$('panel').hidden) { closePanel(); }
  else walkTo(e.clientX, e.clientY);
});

// desktop hover feedback
let hoverAt = 0;
const parallax = { x: 0, y: 0 };
canvas.addEventListener('pointermove', (e) => {
  parallax.x = (e.clientX / window.innerWidth) * 2 - 1;
  parallax.y = (e.clientY / window.innerHeight) * 2 - 1;
  if (isTouch || !started) return;
  const now = performance.now();
  if (now - hoverAt < 60) return;
  hoverAt = now;
  const h = pick(e.clientX, e.clientY);
  canvas.classList.toggle('hover', !!h);
  world.setHover?.(h);
});

// ---------------------------------------------------------------------------
// Objective: wake the machine
// ---------------------------------------------------------------------------
function awakeLines() {
  return [
    '> SANCTUM ONLINE', '> OCCUPANT: MOHAMMAD', '> ROLE: ENGINEER',
    '> FIELD: AI / ROBOTICS', '> STATUS: BUILDING', '', ...PROJECTS.map((p) => `> ${p.id.toUpperCase()} ... OK`), '',
    '> GITHUB: MOHAMMADA98', '> TYPE help',
  ];
}

let waking = false;
async function maybeWake() {
  if (state.awake || waking || state.read.size < PROJECTS.length) return;
  waking = true;
  goHome();
  await new Promise((r) => setTimeout(r, 900));
  hymn.sfx('boot');
  await new Promise((r) => setTimeout(r, 2200));
  flash(0.9);
  state.awake = true;
  world.wake();
  world.screen.setAwake(awakeLines());
  save();
  updateHUD();
  toast('THE MACHINE IS AWAKE', 4000);
  await dialogue.show(FINALE, 'THE MACHINE');
  waking = false;
  focusShrine();
  if (state.relics.size === RELICS.length) setTimeout(allRelics, 500);
  else setTimeout(() => hint(HINTS.relicTip, 9000), 1500);
}

async function allRelics() {
  if (state.bossBeaten) return;
  toast('ALL NINE RELICS COLLECTED', 4500);
  // show them where the relics go
  await new Promise((r) => setTimeout(r, 900));
  rig.pose(SOCKET_POSE);
  await dialogue.show([
    'You carry all nine relics now.',
    'Look above the shrine: a hollow in the rock, with nine dark notches. Touch it and set them in place.',
  ], 'THE HOLLOW');
  hint(HINTS.socketTip, 9000);
}

async function revealSecret(fromRelics = false) {
  state.secret = true;
  save();
  world.revealSecret();
  flash(0.4);
  hymn.sfx('relic');
  rig.pose({ target: new THREE.Vector3(-1.15, 0.1, -0.45), yaw: -0.25, pitch: 1.0, dist: 2.8 });
  hoodTurn = 1;
  await dialogue.show(fromRelics
    ? ['Every relic, found. Every pillar, read.', 'In the sand beside me there was always a ninth thing: the letter Mem, 𐤌. Water, in the old script. The first letter of my name.', 'You have seen everything I wanted to show. The rest is a conversation. Find me on GitHub, or wherever you found this page.']
    : ['You pressed on the hood three times. Persistent.', 'Look down, beside me, carved in the sand: 𐤌, Mem. Water, in the old script. The first letter of my name.'],
  fromRelics ? 'MOHAMMAD' : 'MOHAMMAD');
  hoodTurn = 0;
}

// ---------------------------------------------------------------------------
// The arm
// ---------------------------------------------------------------------------
// After the introduction, the visitor can drive it: teleoperation in thirty
// seconds, which explains it better than any sentence.
const teleop = buildTeleop(scene, {
  arm: world.arm, bench: world.bench, camera, rig,
  sfx: (k) => hymn.sfx(k),
  onExit: async (success) => {
    if (success) {
      toast('TASK COMPLETE · TELEOPERATION', 3500);
      await dialogue.show([
        'Nicely done. That was teleoperation: a human hand here, a robot hand somewhere else.',
        'Record enough runs like that one and you have demonstrations. Train a policy on them and one day the arm does it alone. That is where my SO-101 is headed.',
      ]);
    }
    goHome();
  },
});
let armMet = false;
async function talkToArm() {
  if (teleop.active) return;
  closePanel();
  hymn.sfx('servo');
  const lines = armMet
    ? ['The arm is still waiting for an operator.']
    : [
      'An SO-101, like the one on the pillar. I build arms like it to follow a human hand from far away.',
      'This one is building a hand of its own. It copied the design from mine.',
      'It is teleoperated, in theory. Nobody is holding the controller.',
    ];
  armMet = true;
  const choice = await dialogue.show(lines, 'MOHAMMAD', ['Take the controls', 'Leave it be']);
  if (choice !== 0) return;
  station = -1;
  teleop.start();
  hint(isTouch ? 'hold the arrows to move · CLOSE to grip' : 'WASD to move · R / F to raise and lower · SPACE to grip', 8000);
}

// ---------------------------------------------------------------------------
// The hollow, the collapse and the boss
// ---------------------------------------------------------------------------
const SOCKET_POSE = {
  target: world.socket.position.clone(),
  yaw: Math.atan2(HOME_CAM.x - world.socket.position.x, HOME_CAM.z - world.socket.position.z) * 0.6,
  pitch: 0.12, dist: 2.6,
};
const BOSS_POSE = { target: new THREE.Vector3(0, 4.2, -7), yaw: 0.28, pitch: 0.02, dist: 11, fit: true };

async function onSocket() {
  closePanel();
  if (inBoss) return focusShrine();
  rig.pose(SOCKET_POSE);
  if (state.bossBeaten) {
    await dialogue.show(['The hollow hums, warm and green. Whatever lived in the noise is listening now, not shouting.', 'If you miss it, type fight in the terminal.']);
    return;
  }
  if (state.relics.size < RELICS.length) {
    await dialogue.show([...BOSS.socketEmpty, `You carry ${state.relics.size} of ${RELICS.length}. The rest are out in the dark.`], 'THE HOLLOW');
    return;
  }
  const choice = await dialogue.show(BOSS.socketReady, 'THE HOLLOW', BOSS.socketChoices);
  if (choice === 0) startBoss(false);
  else hint('The hollow will wait. Touch it again when you are ready.', 5000);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bossStarting = false;
async function startBoss(rematch) {
  if (bossStarting || inBoss) return;
  bossStarting = true;
  inBoss = true;
  seating = !rematch;
  updateHUD();
  if (!rematch) {
    hymn.sfx('insert');
    rig.pose(SOCKET_POSE);
    await sleep(700); // let the camera settle so the relics line up in front of it
    await offering.start(camera, {
      sfx: (k) => hymn.sfx(k),
      shake: (a) => { rig.shake = a; setTimeout(() => (rig.shake = 0), 160); },
      onSlot: (i, n) => {
        if (n === RELICS.length) hymn.sfx('relic');
        toast(`${RELICS[i].interest.toUpperCase()} · ${n}/${RELICS.length}`, 900);
      },
    });
    seating = false;
    updateHUD();
    flash(0.5);
    await dialogue.show(BOSS.warning);
  }
  // the sanctum comes apart
  hymn.sfx('quake');
  hymn.rumble(true);
  hymn.setMode('boss');
  collapse.start();
  world.setAlarm(true);
  document.body.classList.add('crumbling', 'quake');
  rig.shake = 0.12;
  rig.pose(BOSS_POSE);
  await sleep(1400);
  boss.hide();
  boss.rise();
  hymn.sfx('roar');
  await sleep(2600);
  document.body.classList.remove('quake');
  $('bossbar').hidden = false;
  $('bossbar').classList.remove('aligned');
  $('bbName').textContent = `${BOSS.name} · ${BOSS.title}`;
  $('bbFill').style.width = '100%';
  if (!rematch) await dialogue.show(BOSS.rise, BOSS.name);
  rig.shake = 0.05;
  bossStarting = false;
  goHome();
  toast('THE TERMINAL · NOW', 5000);
  hint(isTouch ? 'tap the red screen' : 'click the red screen', 12000);
  if (rematch) focusShrine();
  else dialogue.show([BOSS.urge]);
}

const fight = new Fight({
  terminal: null,
  hooks: {
    onHud(hp) { $('bbFill').style.width = `${(hp / BOSS.hp) * 100}%`; },
    onHit() {
      boss.hit(clock.elapsed);
      hymn.sfx('hit');
      flash(0.25);
      rig.shake = 0.3;
      setTimeout(() => (rig.shake = 0.05), 400);
    },
    onHurt() {
      hymn.sfx('hurt');
      document.body.classList.add('quake');
      rig.shake = 0.5;
      setTimeout(() => { rig.shake = 0.05; document.body.classList.remove('quake'); }, 500);
    },
    onPhase(n) {
      boss.setPhase(n);
      hymn.sfx('roar');
      hymn.targetBpm = n === 3 ? 168 : 158;
      rig.shake = 0.35;
      setTimeout(() => (rig.shake = 0.08), 900);
    },
    onWin() { setTimeout(victory, 1200); },
    onLose() { hymn.sfx('hurt'); },
    onRetry() { boss.setPhase(1); hymn.targetBpm = 150; },
  },
});

async function victory() {
  boss.align();
  collapse.stop();
  hymn.rumble(false);
  hymn.setMode('victory');
  hymn.sfx('victory');
  world.setAlarm(false);
  document.body.classList.remove('crumbling', 'quake');
  rig.shake = 0;
  $('bossbar').classList.add('aligned');
  $('bbName').textContent = `${BOSS.name} · ALIGNED`;
  $('bbFill').style.width = '100%';
  flash(0.7);
  inBoss = false;
  state.bossBeaten = true;
  save();
  updateHUD();
  await sleep(1800);
  terminal.close();
  rig.pose(BOSS_POSE);
  toast(`${BOSS.name} ALIGNED · SANCTUM COMPLETE`, 5000);
  await sleep(1200);
  await dialogue.show(BOSS.victoryBoss, BOSS.name);
  rig.pose({ target: world.figureFocus.clone().add(new THREE.Vector3(0, 0.2, 0)), yaw: world.figureYaw - 0.1, pitch: 0.15, dist: 3.0 });
  hoodTurn = 1;
  await dialogue.show(BOSS.victory);
  hoodTurn = 0;
  $('bossbar').hidden = true;
  if (!state.secret) { state.secret = true; save(); world.revealSecret(); }
  hymn.setMode('hymn');
  goHome();
  // the game is done: lay the whole portfolio out plainly
  await sleep(1800);
  toast('THE SANCTUM, PLAINLY', 3000);
  showPlain(true);
}

// ---------------------------------------------------------------------------
// Terminal
// ---------------------------------------------------------------------------
const terminal = new Terminal({
  getState: () => ({
    awake: state.awake, read: state.read.size, relics: state.relics.size, bossBeaten: state.bossBeaten,
    readIds: [...state.read], relicIds: [...state.relics],
  }),
  onOpenProject: (id) => goPillar(world.pillars.findIndex((p) => p.id === id), true),
  onClose: () => {},
  onFight: () => { terminal.close(); startBoss(true); },
  onWrite: () => { terminal.close(); openLetter(); },
});
fight.term = terminal;

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
function openMenu() {
  if (dialogue.open) dialogue.close();
  $('menuProjects').innerHTML = '';
  world.pillars.forEach((p, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.innerHTML = `<span>${state.read.has(p.id) ? '◆' : '◇'} ${p.proj.name}</span><span class="m-tag">${p.proj.tagline}</span>`;
    b.onclick = () => { closeMenu(); goPillar(i, true); };
    li.appendChild(b);
    $('menuProjects').appendChild(li);
  });
  $('menuRelics').innerHTML = RELICS.map((r) => state.relics.has(r.id)
    ? `<li><button data-relic="${r.id}"><span>◆ ${r.interest}</span><span class="m-tag">${r.name}</span></button></li>`
    : '<li class="unfound">◇ ??????</li>').join('');
  $('menuRelics').querySelectorAll('[data-relic]').forEach((b) => (b.onclick = () => { closeMenu(); takeRelic(b.dataset.relic); }));
  const links = [[`GitHub`, OWNER.github], ['LinkedIn', OWNER.linkedin], ['Résumé', OWNER.resume]].filter(([, u]) => u);
  $('menuLinks').innerHTML = links.map(([l, u]) => `<li><a href="${u}" target="_blank" rel="noopener"><span>${l}</span><span class="m-tag">↗\uFE0E</span></a></li>`).join('');
  $('menu').hidden = false;
  hymn.sfx('open');
}
function closeMenu() { $('menu').hidden = true; }
$('menuBtn').onclick = openMenu;
// how to play: shown before the first run, and any time from the ? button
function openHelp(then) {
  document.querySelectorAll('#help [data-touch]').forEach((el) => (el.textContent = isTouch ? el.dataset.touch : el.dataset.mouse));
  $('help').hidden = false;
  const done = () => { $('help').hidden = true; then?.(); };
  $('helpGo').onclick = done;
  $('helpClose').onclick = done;
}
$('helpBtn').onclick = () => openHelp();
$('howBtn').onclick = () => openHelp();
$('menuClose').onclick = closeMenu;
$('openTerm').onclick = () => { closeMenu(); focusShrine(); };
$('openPlain').onclick = () => { closeMenu(); showPlain(true); };
$('openLetter').onclick = () => { closeMenu(); openLetter(); };

// ---------------------------------------------------------------------------
// The letter: written on a scroll, sealed in wax, carried by the visitor's own
// mail app. A static site can't send mail, and a mailto keeps it honest: the
// visitor sees exactly what is sent and sends it themselves.
// ---------------------------------------------------------------------------
function openLetter() {
  if (!OWNER.email) return;
  const form = $('ltForm');
  form.classList.remove('rolling', 'thud', 'burning');
  form.style.clipPath = '';
  form.hidden = false;
  $('ltAfter').hidden = true;
  $('ltSealed').hidden = true;
  // the address only goes into the page if the relay fails
  $('ltAddr').textContent = '';
  $('ltAddr').removeAttribute('href');
  $('letter').hidden = false;
  paintLetter();
  hymn.sfx('open');
  if (!isTouch) setTimeout(() => $('ltName').focus(), 50);
}
// paint the stone at the tablet's current size; again whenever it changes
let letterArt = null;
function paintLetter() {
  if (!letterArt) {
    $('letter').style.setProperty('--seal', `url(${sealImage(false)})`);
    $('letter').style.setProperty('--seal-lit', `url(${sealImage(true)})`);
    letterArt = new ResizeObserver(() => paintTablet($('ltBg'), $('ltForm').offsetWidth, $('ltForm').offsetHeight));
    letterArt.observe($('ltForm'));
  }
  paintTablet($('ltBg'), $('ltForm').offsetWidth, $('ltForm').offsetHeight);
}
function closeLetter() { $('letter').hidden = true; }
$('ltClose').onclick = closeLetter;
$('letter').addEventListener('click', (e) => { if (e.target === $('letter')) closeLetter(); });
$('ltForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('ltName').value.trim();
  const reply = $('ltReply').value.trim();
  const words = $('ltBody').value.trim();
  if (!words) return $('ltBody').focus();
  const subject = `A letter from the sanctum${name ? ` · ${name}` : ''}`;
  const sign = [name && `— ${name}`, reply && `reply to: ${reply}`].filter(Boolean).join('\n');
  const body = `${words}${sign ? `\n\n${sign}` : ''}\n\n(sealed in the sanctum)`;
  // the ritual: the scroll rolls shut, the seal comes down, then it burns in
  // green fire while the courier carries it off. The send runs alongside the
  // burn; if it fails, the visitor's own mail app takes the words instead.
  const form = $('ltForm');
  form.classList.add('rolling', 'thud');
  $('ltSealed').hidden = false;
  setTimeout(() => hymn.sfx('slam'), 380);
  const mailto = `mailto:${OWNER.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const sent = sendLetter({ name: name || 'a traveller', email: reply, message: words, _subject: subject });
  setTimeout(() => burnLetter(form, async () => {
    const ok = await sent;
    $('ltAfterMsg').textContent = ok
      ? 'The letter has gone up in green fire. It reached me; I will write back if you left an address.'
      : 'The fire has taken it. Your mail app should open with the letter inside; press send there and it reaches me.';
    $('ltFallback').hidden = ok;
    $('ltAfter').hidden = false;
    hymn.sfx('relic');
    if (!ok) {
      $('ltAddr').textContent = OWNER.email;
      $('ltAddr').href = `mailto:${OWNER.email}`;
      location.href = mailto;
    }
  }), 1100);
});
// Web3Forms relays a POST to the inbox: no backend. Gives up after 10 s, so a
// dead relay falls back to the mail app instead of hanging.
async function sendLetter(fields) {
  if (!OWNER.letterKey) return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      signal: ctl.signal,
      // form data, not JSON: a plain form post needs no CORS preflight
      body: (() => {
        const f = new FormData();
        const pairs = { access_key: OWNER.letterKey, from_name: 'The Sanctum', subject: fields._subject, name: fields.name, message: fields.message };
        if (fields.email) pairs.email = fields.email;
        for (const [k, v] of Object.entries(pairs)) f.append(k, v);
        return f;
      })(),
    });
    const j = await res.json().catch(() => ({}));
    return res.ok && j.success === true;
  } catch { return false; }
  finally { clearTimeout(timer); }
}
$('ltDone').onclick = closeLetter;

// Burn the tablet away from the bottom up, in the sanctum's pixels: a stepped
// front (clip-path, snapped to the texel grid) eats the stone, a scorched band
// and a flickering green flame line ride on it, and square embers lift off.
// The embers canvas is low resolution and scaled up with hard pixels.
function burnLetter(el, done) {
  hymn.sfx('burn');
  const r = el.getBoundingClientRect();
  const P = TEXEL;
  const pad = 30 * P;
  const cv = $('ltEmbers');
  const W = Math.ceil(r.width / P), H = Math.ceil(r.height / P);
  const ox = pad / P, oy = (pad * 2) / P; // the tablet's corner, in texels
  cv.width = W + (pad * 2) / P;
  cv.height = H + (pad * 3) / P;
  Object.assign(cv.style, { left: `${r.left - pad}px`, top: `${r.top - pad * 2}px`, width: `${cv.width * P}px`, height: `${cv.height * P}px` });
  const g = cv.getContext('2d');
  const COLS = Math.ceil(W / 2); // the front moves in two-texel columns
  const ph = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
  // height of the front at column c, in texels from the top
  const front = (c, k) => {
    const u = c / COLS;
    const f = 1 - k * 1.25 + Math.sin(u * 9 + ph[0]) * 0.05 + Math.sin(u * 23 + ph[1]) * 0.03 + Math.sin(u * 51 + ph[2] + k * 8) * 0.015;
    return Math.round(f * H);
  };
  const embers = [];
  const DUR = 2600;
  const t0 = performance.now();
  let flick = 0;
  function frame(now) {
    const k = Math.min(1, (now - t0) / DUR);
    // stone above the front stays
    const pts = ['0px 0px', `${r.width}px 0px`];
    for (let c = COLS; c >= 0; c--) {
      const y = Math.max(0, front(Math.min(c, COLS - 1), k)) * P;
      pts.push(`${Math.min(r.width, (c + 1) * 2 * P)}px ${y}px`, `${c * 2 * P}px ${y}px`);
    }
    el.style.clipPath = `polygon(${pts.join(',')})`;
    el.classList.add('burning');
    g.clearRect(0, 0, cv.width, cv.height);
    flick++;
    if (k < 1) for (let c = 0; c < COLS; c++) {
      const y = front(c, k);
      if (y < 0 || y > H) continue;
      const x = ox + c * 2;
      // scorched band just above the flame
      g.fillStyle = '#120d07';
      g.fillRect(x, oy + y - 3, 2, 2);
      g.fillStyle = '#2a1d0e';
      g.fillRect(x, oy + y - 5, 2, 2);
      // the flame line, flickering a texel up and down
      const j = ((c * 7 + flick) % 5 === 0) ? -1 : 0;
      g.fillStyle = (c + flick) % 3 ? '#39ff8a' : '#b6ffd4';
      g.fillRect(x, oy + y - 1 + j, 2, 1);
      g.fillStyle = '#1f8a4c';
      g.fillRect(x, oy + y + j, 2, 1);
      if (Math.random() < 0.09) embers.push({ x, y: oy + y - 1, vx: (Math.random() - 0.5) * 0.25, vy: -0.25 - Math.random() * 0.55, life: 1, big: Math.random() < 0.3 });
    }
    for (const e of embers) {
      e.life -= 0.012 + Math.random() * 0.01;
      e.x += e.vx + (Math.random() - 0.5) * 0.3;
      e.y += e.vy;
      if (e.life <= 0) continue;
      g.fillStyle = e.life > 0.66 ? '#b6ffd4' : e.life > 0.33 ? '#39ff8a' : '#1f8a4c';
      const s = e.big && e.life > 0.4 ? 2 : 1;
      g.fillRect(Math.round(e.x), Math.round(e.y), s, s);
    }
    for (let i = embers.length - 1; i >= 0; i--) if (embers[i].life <= 0) embers.splice(i, 1);
    if (k < 1 || embers.length) requestAnimationFrame(frame);
    else g.clearRect(0, 0, cv.width, cv.height);
    if (k >= 1 && !el.hidden) { el.hidden = true; done(); }
  }
  requestAnimationFrame(frame);
}
$('ltCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(OWNER.email); $('ltCopy').textContent = 'copied'; }
  catch { $('ltCopy').textContent = OWNER.email; }
  setTimeout(() => ($('ltCopy').textContent = 'copy address'), 2000);
};
// two-tap confirm: confirm() is blocked in sandboxed frames
let eraseArmed = 0;
$('resetSave').onclick = (e) => {
  if (performance.now() - eraseArmed > 3000) {
    eraseArmed = performance.now();
    e.currentTarget.textContent = 'tap again to erase';
    setTimeout(() => (e.currentTarget.textContent = 'erase memory card'), 3000);
    return;
  }
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  location.reload();
};
$('muteBtn').onclick = () => {
  state.muted = !state.muted;
  hymn.setMuted(state.muted);
  save();
  updateHUD();
};

// ---------------------------------------------------------------------------
// Keyboard, Konami code, idle
// ---------------------------------------------------------------------------
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konami = [];
let wire = false;
window.addEventListener('keydown', (e) => {
  idleReset();
  if (!$('letter').hidden) { if (e.key === 'Escape') closeLetter(); return; }
  if (!started) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
    return;
  }
  if (terminal.isOpen) return;
  if (teleop.active && !dialogue.open && teleop.key(e, true)) return;
  konami.push(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  konami = konami.slice(-KONAMI.length);
  if (konami.join() === KONAMI.join()) {
    wire = !wire;
    world.setWireframe(wire);
    toast(wire ? 'DEBUG MODE · WIREFRAME' : 'DEBUG MODE OFF');
    return;
  }
  if (dialogue.asking) {
    const focused = [...dialogue.choicesEl.children].indexOf(document.activeElement);
    if (/^[1-9]$/.test(e.key)) { e.preventDefault(); dialogue.choose(+e.key - 1); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dialogue.choose(Math.max(0, focused)); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      const n = dialogue.choicesEl.children.length;
      dialogue.choicesEl.children[(Math.max(0, focused) + (e.key === 'ArrowLeft' ? n - 1 : 1)) % n].focus();
      return;
    }
  }
  if (dialogue.open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dialogue.advance(); return; }
  if (e.key === 'Escape') {
    if (!$('help').hidden) return void $('helpGo').click();
    if (!$('menu').hidden) return closeMenu();
    if (dialogue.open) return dialogue.close();
    closePanel();
    goHome();
    return;
  }
  if (!$('menu').hidden) return;
  if (e.key === 'ArrowRight' || e.key === 'd') stepStation(1);
  if (e.key === 'ArrowLeft' || e.key === 'a') stepStation(-1);
  if (e.key === '/' || e.key === '`') { e.preventDefault(); focusShrine(); }
  if (e.key === 'm') $('muteBtn').click();
});

window.addEventListener('keyup', (e) => { if (teleop.active) teleop.key(e, false); });

let idleSince = performance.now();
let hoodTurn = 0;
function idleReset() { idleSince = performance.now(); }
['pointerdown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, idleReset, { passive: true }));

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
let started = false;
function start() {
  if (started) return;
  started = true;
  hymn.start();
  if (state.muted) hymn.setMuted(true);
  $('title').hidden = true;
  $('hud').hidden = false;
  $('nav').hidden = false;
  rig.speed = 0.9; // slow descent into the sanctum
  rig.pose(HOME);
  setTimeout(() => (rig.speed = 3.2), 3500);
  updateHUD();
  // first visit: explain the game once the camera has settled
  if (!hadSave && !state.metFigure) setTimeout(() => openHelp(), 3400);
  setTimeout(() => {
    if (!state.metFigure) hint(isTouch ? 'tap the robed figure · tap the ground to walk · drag to look' : 'click the robed figure · click the ground to walk · drag to look');
    else hint(isTouch ? 'tap a pillar to read it' : 'click a pillar · ← → to travel · / for the terminal');
  }, 3200);
  if (/Steam Deck|Valve Steam/i.test(navigator.userAgent)) {
    setTimeout(() => toast('GREETINGS, FELLOW DECK'), 5000);
  }
  // iOS: hardware silent switch mutes WebAudio
  if (/iPhone|iPad/.test(navigator.userAgent)) setTimeout(() => hint('no sound? check the silent switch', 4000), 8000);
}
$('start').addEventListener('click', start);
$('start').addEventListener('touchend', (e) => { e.preventDefault(); start(); });
if (hadSave) $('memcard').hidden = false;

// ---------------------------------------------------------------------------
// Loop: render at 30fps, drop internal resolution if the device struggles
// ---------------------------------------------------------------------------
const clock = { last: performance.now(), elapsed: 0, acc: 0, slow: 0, frames: 0 };
const FRAME = 1 / 30;
const tmpV = new THREE.Vector3();
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { clock.last = now; return; }
  const dtReal = Math.min(0.1, (now - clock.last) / 1000);
  clock.last = now;
  clock.acc += dtReal;
  if (clock.acc < FRAME * 0.95) return;
  const dt = Math.min(0.1, clock.acc);
  clock.acc = 0;
  clock.elapsed += dt;
  const t = clock.elapsed;

  const t0 = performance.now();
  world.update(t, dt, camera);
  world.arm.update(t, dt, camera, (k) => hymn.sfx(k), false);
  boss.update(t, dt, camera);
  offering.update(t, dt);
  teleop.update(t, dt);
  collapse.update(t, dt);
  world.screen.draw(t);

  // idle: after a minute the hood slowly turns to look at you
  const idle = started && performance.now() - idleSince > 60000;
  const hood = world.figure.userData.hood;
  const turn = idle || hoodTurn ? 1 : 0;
  tmpV.copy(camera.position).sub(world.figure.position);
  const look = Math.atan2(tmpV.x, tmpV.z) - world.figure.rotation.y;
  const goal = turn ? THREE.MathUtils.clamp(Math.atan2(Math.sin(look - Math.PI), Math.cos(look - Math.PI)), -1.6, 1.6) : 0;
  hood.rotation.y += (goal - hood.rotation.y) * dt * 0.6;
  world.figure.userData.setTyping(!turn);

  rig.update(dt, isTouch || reducedMotion ? null : parallax);
  if (!started) rig.goal.yaw += dt * 0.04; // slow drift behind the title
  ps1.render(scene, camera);
  updateLabels();

  // adaptive resolution
  const cost = performance.now() - t0;
  clock.frames++;
  if (cost > 26) clock.slow++;
  if (clock.frames >= 60) {
    if (clock.slow > 20) ps1.degrade();
    clock.frames = 0;
    clock.slow = 0;
  }
}
requestAnimationFrame(loop);
updateHUD();
if (window.__dm) Object.assign(window.__dm, { onSocket, startBoss, fight, boss, collapse, state, offering, teleop, dialogue });
