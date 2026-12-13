// Procedural "synth hymn": a wordless choir over a modal progression, with
// synthwave layers (arp, gated bass, drums) that enter as the player progresses.
// No audio files; everything is WebAudio oscillators, filters and noise.

const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// D Aeolian, slow and processional. Each chord is held for one bar.
// [bass root, choir voicing...] in MIDI.
const PROGRESSION = [
  [38, 62, 65, 69, 74], // Dm
  [34, 62, 65, 70, 74], // Bb
  [41, 60, 65, 69, 72], // F
  [36, 60, 64, 67, 72], // C
  [38, 62, 65, 69, 74], // Dm
  [43, 62, 67, 70, 74], // Gm
  [34, 62, 65, 70, 77], // Bb
  [33, 61, 64, 69, 73], // A (picardy-ish lift back to Dm)
];

// [step, midi, lengthInSteps] per bar of the 8-bar cycle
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

const BPM = 76;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const STEP = BEAT / 4; // 16th note

// Formants for an "ah" vowel (approximate, mixed voices)
const FORMANTS = [
  { f: 730, q: 8, g: 1.0 },
  { f: 1090, q: 10, g: 0.5 },
  { f: 2440, q: 12, g: 0.25 },
];

export class Hymn {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.level = 0; // 0..4: how many layers are active
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
  }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new Ctx());

    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    // lowpass used to "duck" the music while someone is reading
    this.duckFilter = ctx.createBiquadFilter();
    this.duckFilter.type = 'lowpass';
    this.duckFilter.frequency.value = 18000;
    this.master.connect(this.duckFilter).connect(comp).connect(ctx.destination);

    // Cathedral reverb from a generated impulse response
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(5.5, 2.2);
    const revGain = ctx.createGain();
    revGain.gain.value = 0.9;
    this.reverb.connect(revGain).connect(this.master);

    this.dry = ctx.createGain();
    this.dry.gain.value = 0.6;
    this.dry.connect(this.master);

    // Bus for rhythmic layers, ducked by the kick (sidechain feel)
    this.pumpBus = ctx.createGain();
    this.pumpBus.connect(this.dry);
    const pumpSend = ctx.createGain();
    pumpSend.gain.value = 0.25;
    this.pumpBus.connect(pumpSend).connect(this.reverb);

    // Tempo-synced ping-pong-ish delay for the arp
    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2400;
    this.delay.connect(dlp).connect(fb).connect(this.delay);
    dlp.connect(this.pumpBus);

    this.noise = this._noiseBuffer();
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  _noiseBuffer() {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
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
    this.timer = setInterval(() => this._schedule(), 25);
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

  // layers: level 1 choir+bell, 2 arp, 3 bass+drums, 4 hats; lead = Hijaz melody
  setLayers(level, lead) {
    this.level = level;
    this.lead = lead;
  }

  duck(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duckFilter.frequency.cancelScheduledValues(t);
    this.duckFilter.frequency.setTargetAtTime(on ? 1400 : 18000, t, 0.25);
  }

  _schedule() {
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this._playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step++;
    }
  }

  _playStep(step, t) {
    const stepInBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = PROGRESSION[bar % PROGRESSION.length];

    if (stepInBar === 0) this._choir(chord, t, BAR);

    // Layer 1+: a slow bell on the root every 2 bars
    if (stepInBar === 0 && bar % 2 === 0) this._bell(chord[1] + 12, t);

    // Layer 2+: arpeggio
    if (this.level >= 2) {
      const pattern = [0, 1, 2, 3, 2, 1, 3, 4];
      const tones = chord.slice(1);
      const idx = pattern[stepInBar % 8] % tones.length;
      const oct = stepInBar >= 8 ? 12 : 0;
      if (stepInBar % 2 === 0 || this.level >= 3) {
        this._arp(tones[idx] + oct, t, stepInBar % 4 === 0 ? 0.11 : 0.07);
      }
    }

    // Layer 3+: gated bass and drums
    if (this.level >= 3) {
      if (stepInBar % 2 === 0) this._bass(chord[0], t, stepInBar % 4 === 0 ? 0.32 : 0.2);
      if (stepInBar % 4 === 0) this._kick(t);
      if (stepInBar === 4 || stepInBar === 12) this._snare(t);
      if (this.level >= 4 && stepInBar % 2 === 1) this._hat(t);
    }

    // Hijaz-inflected lead (D Eb F# G A Bb C) over every other 8-bar cycle
    if (this.lead && Math.floor(bar / 8) % 2 === 1) {
      const phrase = LEAD[bar % 8];
      const ev = phrase.find((e) => e[0] === stepInBar);
      if (ev) this._leadNote(ev[1], t, ev[2] * STEP);
    }
  }

  _leadNote(note, t, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = midiToHz(note);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(14, t + dur * 0.6);
    lfo.connect(lg).connect(o.detune);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.04);
    g.gain.setValueAtTime(0.06, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.4);
    o.connect(g);
    g.connect(this.delay);
    g.connect(this.reverb);
    g.connect(this.dry);
    o.start(t); lfo.start(t);
    o.stop(t + dur * 1.5); lfo.stop(t + dur * 1.5);
  }

  _choir(chord, t, dur) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    const peak = 0.05;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
    out.gain.setValueAtTime(peak, t + dur * 0.8);
    out.gain.linearRampToValueAtTime(0.0001, t + dur * 1.25);

    // Formant bank shared by all voices of this chord
    const sum = ctx.createGain();
    for (const fm of FORMANTS) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fm.f;
      bp.Q.value = fm.q;
      const g = ctx.createGain();
      g.gain.value = fm.g * 3;
      sum.connect(bp).connect(g).connect(out);
    }
    out.connect(this.reverb);
    const dryG = ctx.createGain();
    dryG.gain.value = 0.35;
    out.connect(dryG).connect(this.dry);

    for (const note of chord.slice(1)) {
      for (const det of [-9, 0, 8]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToHz(note);
        o.detune.value = det + (Math.random() * 4 - 2);
        // gentle vibrato
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 4.5 + Math.random();
        const lg = ctx.createGain();
        lg.gain.value = 6;
        lfo.connect(lg).connect(o.detune);
        o.connect(sum);
        o.start(t);
        lfo.start(t);
        o.stop(t + dur * 1.3);
        lfo.stop(t + dur * 1.3);
      }
    }
  }

  _bell(note, t) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
    g.connect(this.reverb);
    for (const [ratio, amp] of [[1, 1], [2.76, 0.4], [5.4, 0.15]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midiToHz(note) * ratio;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 4);
    }
  }

  _arp(note, t, amp) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = midiToHz(note);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(f).connect(g);
    g.connect(this.pumpBus);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.25);
  }

  _bass(note, t, len) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(180, t + len);
    f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.01);
    g.gain.setValueAtTime(0.22, t + len * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + len * 0.9);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiToHz(note);
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + len);
    }
    f.connect(g).connect(this.pumpBus);
  }

  _kick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.dry);
    o.start(t);
    o.stop(t + 0.4);
    // duck the pump bus
    const p = this.pumpBus.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(0.25, t);
    p.linearRampToValueAtTime(1, t + BEAT * 0.8);
  }

  _snare(t) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    n.connect(f).connect(g);
    g.connect(this.dry);
    // big gated-reverb 80s snare
    const s = ctx.createGain();
    s.gain.value = 0.9;
    g.connect(s).connect(this.reverb);
    n.start(t);
    n.stop(t + 0.3);
  }

  _hat(t) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f).connect(g).connect(this.pumpBus);
    n.start(t);
    n.stop(t + 0.06);
  }

  // ---- one-shot SFX -------------------------------------------------------
  sfx(kind) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const tone = (freq, dur, type = 'square', amp = 0.05, dest = this.dry) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + dur);
      return { o, g };
    };
    switch (kind) {
      case 'blip':
        tone(880 + Math.random() * 60, 0.03, 'square', 0.015);
        break;
      case 'open':
        tone(523, 0.15, 'triangle', 0.08);
        setTimeout(() => this.ctx && tone(784, 0.2, 'triangle', 0.06), 70);
        break;
      case 'close':
        tone(392, 0.12, 'triangle', 0.06);
        break;
      case 'relic': {
        [0, 4, 7, 12, 16].forEach((s, i) =>
          setTimeout(() => {
            const ct = ctx.currentTime;
            const o = ctx.createOscillator();
            o.type = 'sine';
            o.frequency.value = midiToHz(74 + s);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.09, ct);
            g.gain.exponentialRampToValueAtTime(0.0001, ct + 1.6);
            o.connect(g);
            g.connect(this.reverb);
            g.connect(this.dry);
            o.start(ct);
            o.stop(ct + 1.7);
          }, i * 90)
        );
        break;
      }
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
      case 'static': {
        const n = ctx.createBufferSource();
        n.buffer = this.noise;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 2500;
        f.Q.value = 0.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12, t);
        g.gain.setValueAtTime(0.12, t + 0.6);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.65);
        n.connect(f).connect(g).connect(this.dry);
        n.start(t);
        n.stop(t + 0.7);
        setTimeout(() => this.ctx && tone(1200, 0.08, 'sine', 0.05), 700);
        break;
      }
      case 'brrt': {
        // distant rotary cannon: a very fast buzz, low-passed by distance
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
        [72, 76, 79, 84].forEach((m, i) => setTimeout(() => this.ctx && tone(midiToHz(m), 0.12, 'square', 0.04), i * 90));
        break;
      case 'step':
        tone(90 + Math.random() * 30, 0.05, 'triangle', 0.03);
        break;
    }
  }
}
