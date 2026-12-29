// Procedural sacred music: an original four-part chorale on a pipe organ,
// doubled by a wordless choir, over a drone and a tolling bell, with a beat
// in the same tempo that grows as the player progresses. Boss mode swaps to a
// faster Phrygian progression with organ stabs, distorted bass and sirens.
// No audio files; everything is WebAudio.

const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Chorale in D minor, SATB voicing [bass, tenor, alto, soprano], one chord per
// half note (8 sixteenth steps). Sixteen chords = eight bars.
const CHORALE = [
  [38, 57, 65, 74], // Dm
  [43, 58, 67, 74], // Gm
  [36, 60, 67, 76], // C
  [41, 60, 65, 77], // F
  [34, 58, 65, 74], // Bb
  [40, 55, 67, 74], // Em7b5
  [33, 57, 62, 76], // Asus4
  [33, 57, 61, 76], // A
  [38, 57, 65, 77], // Dm
  [34, 58, 65, 74], // Bb
  [31, 58, 67, 74], // Gm
  [33, 55, 64, 73], // A7
  [38, 57, 62, 74], // Dm
  [46, 55, 62, 70], // Gm/Bb
  [45, 57, 62, 69], // Asus4
  [45, 57, 61, 69], // A
];

// Boss: D Phrygian dread, one chord per bar
const BOSS_CHORDS = [
  [38, 62, 65, 69, 74], // Dm
  [39, 63, 67, 70, 75], // Eb
  [38, 62, 65, 69, 74], // Dm
  [37, 61, 64, 67, 73], // C#dim
  [34, 62, 65, 70, 74], // Bb
  [33, 61, 64, 69, 73], // A
  [39, 63, 67, 70, 75], // Eb
  [33, 61, 64, 69, 76], // A
];

// Hijaz lead (D Eb F# G A Bb C), [step, midi, lengthInSteps] per bar
const LEAD = [
  [[0, 74, 6], [6, 75, 2], [8, 78, 8]],
  [[0, 78, 4], [4, 75, 4], [8, 74, 8]],
  [[0, 81, 6], [6, 79, 2], [8, 78, 4], [12, 79, 4]],
  [[0, 79, 12]],
  [[0, 74, 4], [4, 78, 4], [8, 79, 4], [12, 81, 4]],
  [[0, 82, 6], [6, 81, 2], [8, 79, 8]],
  [[0, 78, 4], [4, 75, 4], [8, 74, 8]],
  [[0, 74, 16]],
];

const ORGAN_PARTIALS = [[1, 0.5], [2, 0.32], [3, 0.14], [4, 0.12], [6, 0.05], [8, 0.04]];
const VOWELS = {
  oo: [[320, 10], [800, 12], [2500, 14]],
  ah: [[730, 8], [1090, 10], [2440, 12]],
};

export class Hymn {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.level = 1;
    this.lead = false;
    this.mode = 'hymn';
    this.bpm = 72;
    this.targetBpm = 72;
    this.step = 0;
    this.modeStep = 0;
    this.nextTime = 0;
  }

  get stepDur() { return 60 / this.bpm / 4; }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new Ctx());

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.duckFilter = ctx.createBiquadFilter();
    this.duckFilter.type = 'lowpass';
    this.duckFilter.frequency.value = 18000;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    this.master.connect(this.duckFilter).connect(comp).connect(ctx.destination);

    // Cathedral: a long, dark generated impulse
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(7, 2.6);
    const revTone = ctx.createBiquadFilter();
    revTone.type = 'lowpass';
    revTone.frequency.value = 4200;
    this.reverb.connect(revTone).connect(this.master);

    this.dry = ctx.createGain();
    this.dry.gain.value = 0.55;
    this.dry.connect(this.master);

    // Beat bus, ducked by the kick
    this.pumpBus = ctx.createGain();
    this.pumpBus.connect(this.dry);
    const pumpSend = ctx.createGain();
    pumpSend.gain.value = 0.2;
    this.pumpBus.connect(pumpSend).connect(this.reverb);

    this.delay = ctx.createDelay(2);
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2400;
    this.delay.connect(dlp).connect(fb).connect(this.delay);
    dlp.connect(this.pumpBus);

    // Distortion for the boss bass
    this.shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(((i / 1023) * 2 - 1) * 4);
    this.shaper.curve = curve;
    const shapeOut = ctx.createGain();
    shapeOut.gain.value = 0.35;
    this.shaper.connect(shapeOut).connect(this.pumpBus);

    this.noise = this._noiseBuffer();
    this._startDrone();
    this._startRumble();
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _noiseBuffer() {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // A low organ pedal and a breathing filter under everything
  _startDrone() {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    f.Q.value = 3;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = 140;
    lfo.connect(lg).connect(f.frequency);
    lfo.start();
    for (const [m, det] of [[26, -6], [26, 5], [33, 0], [38, 3]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiToHz(m);
      o.detune.value = det;
      o.connect(f);
      o.start();
    }
    const sub = ctx.createOscillator();
    sub.frequency.value = midiToHz(26);
    const sg = ctx.createGain();
    sg.gain.value = 0.6;
    sub.connect(sg).connect(g);
    sub.start();
    f.connect(g);
    g.connect(this.dry);
    g.connect(this.reverb);
  }

  // Earthquake rumble, silent until the sanctum starts to fall
  _startRumble() {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 120;
    const g = ctx.createGain();
    g.gain.value = 0;
    n.connect(f).connect(g).connect(this.dry);
    n.start();
    this.rumbleGain = g;
  }

  rumble(on) {
    if (!this.ctx) return;
    this.rumbleGain.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, on ? 0.6 : 2);
  }

  start() {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.started) return;
    this.started = true;
    const t = this.ctx.currentTime;
    this.master.gain.setValueAtTime(0, t);
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.8, t + 4);
    this.nextTime = t + 0.1;
    setInterval(() => this._schedule(), 25);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (!this.muted) this.ctx.resume();
    });
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(m ? 0 : 0.8, t, 0.3);
  }

  setLayers(level, lead) {
    this.level = level;
    this.lead = lead;
  }

  // 'hymn' | 'boss' | 'victory'
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.targetBpm = mode === 'boss' ? 150 : 72;
    // leaving the fight, drop straight to the hymn's tempo: gliding down from
    // 168 would fire the hymn's heavy organ and choir chords twice as often for
    // the first few seconds, the most expensive stretch of the whole score
    if (mode !== 'boss') this.bpm = this.targetBpm;
    // restart the phrase at the next bar so the new progression lands on beat one
    this.step = Math.ceil(this.step / 16) * 16;
    this.modeStep = this.step;
  }

  duck(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duckFilter.frequency.cancelScheduledValues(t);
    this.duckFilter.frequency.setTargetAtTime(on ? 1600 : 18000, t, 0.25);
  }

  _schedule() {
    const ctx = this.ctx;
    // schedule 300 ms ahead: enough slack that a long frame on the main thread
    // (the collapse, a busy phone) can't leave a gap in the music
    while (this.nextTime < ctx.currentTime + 0.3) {
      // tempo glides toward its target a little each step
      this.bpm += (this.targetBpm - this.bpm) * 0.06;
      if (Math.abs(this.targetBpm - this.bpm) < 0.5) this.bpm = this.targetBpm;
      const s = this.step - this.modeStep;
      if (this.mode === 'boss') this._bossStep(s, this.nextTime);
      else this._hymnStep(s, this.nextTime);
      this.nextTime += this.stepDur;
      this.step++;
    }
  }

  // ---------------------------------------------------------------- hymn ---
  _hymnStep(step, t) {
    const S = this.stepDur;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chordIdx = Math.floor(step / 8) % CHORALE.length;
    const chord = CHORALE[chordIdx];
    const victory = this.mode === 'victory';

    if (step % 8 === 0) {
      const c = victory && chordIdx === 15 ? [38, 57, 66, 74] : chord; // Picardy third after the win
      this._organ(c, t, S * 8);
      this._choir(c.slice(1), t, S * 8, chordIdx % 2 ? 'ah' : 'oo', 0.045);
    }
    // a toll at the top of every four bars
    if (inBar === 0 && bar % 4 === 0) this._bell(38, t, 0.08);
    // breath swell into each phrase
    if (inBar === 8 && bar % 4 === 3) this._swell(t, S * 8);

    const L = this.level;
    // heartbeat: lub-dub on every bar, locked to the chorale's pulse
    if (inBar === 0) this._kick(t, 0.5);
    if (inBar === 3 && L <= 2) this._kick(t, 0.3);
    if (L >= 2) {
      if (inBar === 8) this._snare(t, 0.22);
      if (inBar % 2 === 0) this._hat(t, inBar % 4 === 2 ? 0.035 : 0.02);
    }
    if (L >= 3) {
      if (inBar === 6 || inBar === 10) this._kick(t, 0.35);
      if (inBar % 2 === 0) this._bass(chord[0] + 12, t, S * 1.8, 0.16);
      // arp follows the chorale's upper voices
      const tones = [chord[1], chord[2], chord[3], chord[2] + 12];
      this._arp(tones[inBar % 4] + (inBar >= 8 ? 12 : 0), t, 0.07);
    }
    if (L >= 4 && inBar % 2 === 1) this._hat(t, 0.018);
    if (this.lead && Math.floor(bar / 8) % 2 === 1) {
      const ev = LEAD[bar % 8].find((e) => e[0] === inBar);
      if (ev) this._leadNote(ev[1], t, ev[2] * S, 'triangle', 0.055);
    }
  }

  // ---------------------------------------------------------------- boss ---
  _bossStep(step, t) {
    const S = this.stepDur;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = BOSS_CHORDS[bar % BOSS_CHORDS.length];

    if (inBar === 0) {
      this._choir(chord.slice(1).map((n) => n + 12), t, S * 16, 'ah', 0.05, [-9, 9]);
      this._organ(chord.slice(0, 4), t, S * 3, 0.9, 4);
      if (bar % 2 === 0) this._bell(chord[0], t, 0.1);
    }
    // organ stabs on the off-beats
    if (inBar === 6 || inBar === 10 || inBar === 14) this._organ(chord.slice(1, 4), t, S * 1.2, 0.6, 3);
    // four on the floor, backbeat, 16th hats
    if (inBar % 4 === 0) this._kick(t, 0.7);
    if (inBar === 4 || inBar === 12) this._snare(t, 0.3);
    this._hat(t, inBar % 2 ? 0.02 : 0.035);
    // driving distorted bass
    this._bass(chord[0] + (inBar % 8 === 7 ? 13 : 12), t, S * 0.9, 0.2, true);
    // siren every other bar
    if (bar % 2 === 1 && inBar === 0) this._siren(chord[4] + 12, t, S * 14);
    const tones = chord.slice(1);
    this._arp(tones[(inBar * 3) % tones.length] + 12, t, 0.06);
  }

  // -------------------------------------------------------------- voices ---
  // `ranks`: how many partials to sound; short stabs don't need all six
  _organ(notes, t, dur, amp = 1, ranks = ORGAN_PARTIALS.length) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.03 * amp, t + 0.06);
    out.gain.setValueAtTime(0.03 * amp, t + dur * 0.92);
    out.gain.linearRampToValueAtTime(0.0001, t + dur + 0.35);
    out.connect(this.reverb);
    const d = ctx.createGain();
    d.gain.value = 0.5;
    out.connect(d).connect(this.dry);
    for (const n of notes) {
      const f0 = midiToHz(n);
      for (const [ratio, a] of ORGAN_PARTIALS.slice(0, ranks)) {
        const o = ctx.createOscillator();
        o.frequency.value = f0 * ratio;
        o.detune.value = ratio === 2 ? 4 : 0; // a celeste rank, slightly beating
        const g = ctx.createGain();
        g.gain.value = a;
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + dur + 0.4);
      }
    }
  }

  // `voices`: detunes of the singers per note (three by default, a chorus)
  _choir(notes, t, dur, vowel, peak, voices = [-11, 0, 9]) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(peak, t + dur * 0.4);
    out.gain.setValueAtTime(peak, t + dur * 0.85);
    out.gain.linearRampToValueAtTime(0.0001, t + dur * 1.3);
    const sum = ctx.createGain();
    const from = VOWELS[vowel === 'ah' ? 'oo' : 'ah'];
    VOWELS[vowel].forEach(([f, q], k) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(from[k][0], t);
      bp.frequency.linearRampToValueAtTime(f, t + dur * 0.6);
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = [3, 1.5, 0.7][k];
      sum.connect(bp).connect(g).connect(out);
    });
    out.connect(this.reverb);
    const dg = ctx.createGain();
    dg.gain.value = 0.25;
    out.connect(dg).connect(this.dry);
    for (const note of notes) {
      for (const det of voices) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToHz(note);
        o.detune.value = det + (Math.random() * 6 - 3);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 4.8 + Math.random() * 0.8;
        const lg = ctx.createGain();
        lg.gain.value = 7;
        lfo.connect(lg).connect(o.detune);
        o.connect(sum);
        o.start(t);
        lfo.start(t);
        o.stop(t + dur * 1.35);
        lfo.stop(t + dur * 1.35);
      }
    }
  }

  _bell(note, t, amp) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    g.connect(this.reverb);
    const d = ctx.createGain();
    d.gain.value = 0.4;
    g.connect(d).connect(this.dry);
    // inharmonic church-bell partials: hum, prime, tierce, quint, nominal
    for (const [ratio, a] of [[0.5, 0.6], [1, 1], [1.19, 0.5], [1.5, 0.3], [2, 0.45], [2.74, 0.2]]) {
      const o = ctx.createOscillator();
      o.frequency.value = midiToHz(note + 12) * ratio;
      const og = ctx.createGain();
      og.gain.value = a;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 6);
    }
  }

  _swell(t, dur) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.95);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(this.reverb);
    n.start(t);
    n.stop(t + dur);
  }

  _arp(note, t, amp) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = midiToHz(note);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(400, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(f).connect(g);
    g.connect(this.pumpBus);
    this.delay.delayTime.setValueAtTime(this.stepDur * 3, t);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.22);
  }

  _bass(note, t, len, amp, distort = false) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(distort ? 1400 : 700, t);
    f.frequency.exponentialRampToValueAtTime(160, t + len);
    f.Q.value = 5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.01);
    g.gain.setValueAtTime(amp, t + len * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + len * 0.95);
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiToHz(note - 12);
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + len);
    }
    f.connect(g).connect(distort ? this.shaper : this.pumpBus);
  }

  _leadNote(note, t, dur, type, amp) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = midiToHz(note);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(14, t + dur * 0.6);
    lfo.connect(lg).connect(o.detune);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.04);
    g.gain.setValueAtTime(amp, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.4);
    o.connect(g);
    g.connect(this.delay);
    g.connect(this.reverb);
    g.connect(this.dry);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur * 1.5);
    lfo.stop(t + dur * 1.5);
  }

  _siren(note, t, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(midiToHz(note - 5), t);
    o.frequency.exponentialRampToValueAtTime(midiToHz(note), t + dur * 0.5);
    o.frequency.exponentialRampToValueAtTime(midiToHz(note - 5), t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g);
    g.connect(this.reverb);
    g.connect(this.dry);
    o.start(t);
    o.stop(t + dur);
  }

  _kick(t, amp) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(this.dry);
    o.start(t);
    o.stop(t + 0.5);
    const p = this.pumpBus.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(0.25, t);
    p.linearRampToValueAtTime(1, t + this.stepDur * 3);
  }

  _snare(t, amp) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1700;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    n.connect(f).connect(g);
    g.connect(this.dry);
    const s = ctx.createGain();
    s.gain.value = 1.1; // drowned in the cathedral
    g.connect(s).connect(this.reverb);
    n.start(t, Math.random());
    n.stop(t + 0.3);
  }

  _hat(t, amp) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f).connect(g).connect(this.pumpBus);
    n.start(t, Math.random());
    n.stop(t + 0.06);
  }

  // ---------------------------------------------------------------- SFX ---
  sfx(kind) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const tone = (freq, dur, type = 'square', amp = 0.05, dest = this.dry, at = t) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(dest);
      o.start(at);
      o.stop(at + dur);
      return o;
    };
    const noise = (dur, freq, q, amp, type = 'bandpass', at = t) => {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      n.connect(f).connect(g).connect(this.dry);
      n.start(at, Math.random());
      n.stop(at + dur);
    };
    switch (kind) {
      case 'blip': tone(880 + Math.random() * 60, 0.03, 'square', 0.015); break;
      case 'open': tone(523, 0.15, 'triangle', 0.08); tone(784, 0.2, 'triangle', 0.06, this.dry, t + 0.07); break;
      case 'close': tone(392, 0.12, 'triangle', 0.06); break;
      case 'step': tone(90 + Math.random() * 30, 0.05, 'triangle', 0.03); break;
      case 'tick': tone(1600, 0.02, 'square', 0.02); break;
      case 'relic':
        [0, 4, 7, 12, 16].forEach((s, i) => tone(midiToHz(74 + s), 1.6, 'sine', 0.08, this.reverb, t + i * 0.09));
        break;
      case 'insert':
        [0, 3, 7, 10, 12, 15, 19, 22, 24].forEach((s, i) => tone(midiToHz(62 + s), 1.2, 'sine', 0.07, this.reverb, t + i * 0.16));
        break;
      case 'boot': {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(40, t);
        o.frequency.exponentialRampToValueAtTime(600, t + 2.5);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(200, t);
        f.frequency.exponentialRampToValueAtTime(4000, t + 2.5);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.15, t + 2.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
        o.connect(f).connect(g);
        g.connect(this.reverb);
        g.connect(this.dry);
        o.start(t);
        o.stop(t + 3.3);
        break;
      }
      case 'static':
        noise(0.7, 2500, 0.5, 0.12);
        tone(1200, 0.08, 'sine', 0.05, this.dry, t + 0.7);
        break;
      case 'squelch':
        noise(0.25, 3000, 0.4, 0.1);
        tone(1750, 0.12, 'sine', 0.04, this.dry, t + 0.3);
        break;
      case 'brrt': {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 65;
        const am = ctx.createOscillator();
        am.type = 'square';
        am.frequency.value = 65;
        const amg = ctx.createGain();
        amg.gain.value = 0.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + 0.8);
        g.gain.linearRampToValueAtTime(0.2, t + 0.85);
        g.gain.setValueAtTime(0.2, t + 2.0);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        am.connect(amg).connect(g.gain);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 500;
        o.connect(f).connect(g);
        g.connect(this.dry);
        g.connect(this.reverb);
        o.start(t); am.start(t);
        o.stop(t + 2.7); am.stop(t + 2.7);
        break;
      }
      case 'jingle':
        [72, 76, 79, 84].forEach((m, i) => tone(midiToHz(m), 0.12, 'square', 0.04, this.dry, t + i * 0.09));
        break;
      case 'servo': {
        const o = tone(300, 0.7, 'sawtooth', 0.025);
        o.frequency.setValueAtTime(300, t);
        o.frequency.linearRampToValueAtTime(520, t + 0.35);
        o.frequency.linearRampToValueAtTime(260, t + 0.7);
        break;
      }
      case 'spark':
        for (let i = 0; i < 4; i++) noise(0.03, 5000 + Math.random() * 3000, 1, 0.05, 'bandpass', t + i * 0.04 + Math.random() * 0.03);
        break;
      case 'quake':
        noise(2.5, 80, 0.7, 0.6, 'lowpass');
        tone(36, 2, 'sine', 0.4);
        break;
      case 'crash':
        // a whole ceiling comes down at once: one crash per ~120 ms is plenty,
        // and a burst of dozens of noise voices in one frame is what crackles
        if (t - (this._lastCrash || 0) < 0.12) break;
        this._lastCrash = t;
        noise(0.6, 400 + Math.random() * 400, 0.6, 0.18, 'lowpass');
        break;
      case 'whoosh': {
        // a relic cutting the air on its way to the hollow
        const n = ctx.createBufferSource();
        n.buffer = this.noise;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 1.2;
        f.frequency.setValueAtTime(500, t);
        f.frequency.exponentialRampToValueAtTime(2400, t + 0.45);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        n.connect(f).connect(g).connect(this.dry);
        n.start(t, Math.random());
        n.stop(t + 0.6);
        break;
      }
      case 'slam': {
        // stone into stone: a thud, a crack, and grit settling
        const o = tone(70, 0.35, 'sine', 0.35);
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
        noise(0.08, 1800, 0.8, 0.22);
        noise(0.5, 300, 0.5, 0.16, 'lowpass');
        noise(0.4, 4200, 1.5, 0.03, 'bandpass', t + 0.08);
        break;
      }
      case 'burn':
        // paper catching: a soft whoosh, then crackle
        noise(1.6, 900, 0.4, 0.06, 'lowpass');
        for (let i = 0; i < 14; i++) noise(0.025, 2500 + Math.random() * 3500, 2, 0.05 + Math.random() * 0.05, 'bandpass', t + 0.1 + Math.random() * 2.1);
        break;
      case 'grip':
        tone(640, 0.05, 'square', 0.03);
        noise(0.04, 3200, 2, 0.05, 'bandpass', t + 0.03);
        break;
      case 'hit':
        tone(55, 0.6, 'sine', 0.5);
        noise(0.4, 1200, 0.5, 0.25);
        tone(midiToHz(86), 0.8, 'square', 0.03, this.reverb);
        break;
      case 'hurt':
        tone(midiToHz(50), 0.6, 'sawtooth', 0.06);
        tone(midiToHz(51), 0.6, 'sawtooth', 0.06);
        break;
      case 'roar': {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(300, t);
        f.frequency.linearRampToValueAtTime(1200, t + 0.6);
        f.frequency.linearRampToValueAtTime(200, t + 2.5);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.25, t + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
        for (const [a, b] of [[70, 45], [74, 47]]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(a, t);
          o.frequency.linearRampToValueAtTime(b, t + 2.5);
          o.connect(f);
          o.start(t);
          o.stop(t + 2.9);
        }
        f.connect(g);
        g.connect(this.dry);
        g.connect(this.reverb);
        noise(2.5, 600, 0.5, 0.12);
        break;
      }
      case 'victory':
        [[62, 66, 69, 74], [64, 67, 71, 76], [66, 69, 74, 78]].forEach((c, i) =>
          c.forEach((m) => tone(midiToHz(m), 2.5, 'triangle', 0.035, this.reverb, t + i * 0.5)));
        break;
    }
  }
}
