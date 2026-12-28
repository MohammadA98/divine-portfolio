import { BOSS } from './content.js';

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = (a) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

// The boss fight, played inside the shrine terminal. Each round shows a
// distraction and three responses; the healthy one lands a hit.
export class Fight {
  constructor({ terminal, hooks }) {
    this.term = terminal;
    this.hooks = hooks; // onHit(hp, phase), onHurt(focus), onPhase(n), onWin(), onLose()
    this.active = false;
    this.hud = document.createElement('div');
    this.hud.className = 'fight-hud';
    this.hud.innerHTML = `
      <div class="fh-row"><span class="fh-name">${BOSS.name} · ${BOSS.title}</span><span class="fh-focus" id="fhFocus"></span></div>
      <div class="fh-bar"><div class="fh-hp" id="fhHp"></div></div>
      <div class="fh-timer"><div id="fhTime"></div></div>`;
  }

  get phase() { return this.hp > 6 ? 1 : this.hp > 3 ? 2 : 3; }

  start() {
    this.active = true;
    this.hp = BOSS.hp;
    this.focus = BOSS.focus;
    this.pool = shuffle(BOSS.rounds);
    this.lastPhase = 1;
    const frame = this.term.el.querySelector('.term-frame');
    frame.classList.add('fight');
    frame.insertBefore(this.hud, frame.querySelector('.term-out'));
    this.term.out.innerHTML = '';
    this.term.override = (v) => this.input(v);
    this.term.el.hidden = false;
    this.term.print(`<span class="boss">${esc(BOSS.name)} HAS SEIZED THE TERMINAL.</span>`);
    this.term.print('Answer each distraction with the response that keeps you on task. Click, tap, or type 1, 2 or 3.', 'dim');
    this.term.print('');
    this.renderHud();
    setTimeout(() => this.next(), 900);
  }

  renderHud() {
    const hp = document.getElementById('fhHp');
    hp.style.width = `${(this.hp / BOSS.hp) * 100}%`;
    document.getElementById('fhFocus').textContent = 'FOCUS ' + '◆'.repeat(this.focus) + '◇'.repeat(BOSS.focus - this.focus);
    this.hooks.onHud?.(this.hp, this.focus);
  }

  next() {
    if (!this.active) return;
    if (!this.pool.length) this.pool = shuffle(BOSS.rounds);
    const round = this.pool.pop();
    this.round = round;
    // remember each option's place in the round: 0 is the focused answer,
    // 1 and 2 index the boss's replies in round.gloat
    this.opts = shuffle(round.options.map((text, k) => ({ text, k, ok: k === 0 })));
    this.term.print(`<span class="boss">» ${esc(round.threat)}</span>`);
    const box = document.createElement('div');
    box.className = 'fight-opts';
    this.opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'fight-opt';
      b.innerHTML = `<b>${i + 1}</b> ${esc(o.text)}`;
      b.onclick = () => this.choose(i);
      box.appendChild(b);
    });
    this.term.out.appendChild(box);
    this.term.out.scrollTop = this.term.out.scrollHeight;
    this.optBox = box;
    this.limit = [10, 8, 6][this.phase - 1];
    this.left = this.limit;
    this.locked = false;
    clearInterval(this.timer);
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (this.term.el.hidden) return; // paused while the terminal is closed
      this.left -= dt;
      const el = document.getElementById('fhTime');
      if (el) el.style.width = `${Math.max(0, this.left / this.limit) * 100}%`;
      if (this.left <= 0) this.choose(-1);
    }, 50);
  }

  input(v) {
    const t = v.trim().toLowerCase();
    if (!this.active) return;
    const n = parseInt(t, 10);
    if (n >= 1 && n <= 3) return this.choose(n - 1);
    const i = this.opts?.findIndex((o) => o.text.toLowerCase().startsWith(t) && t.length > 2);
    if (i >= 0) return this.choose(i);
    this.term.print(`<span class="dim">type 1, 2 or 3</span>`);
  }

  choose(i) {
    if (this.locked || !this.active) return;
    this.locked = true;
    clearInterval(this.timer);
    const buttons = this.optBox.querySelectorAll('button');
    buttons.forEach((b, k) => {
      b.disabled = true;
      if (this.opts[k].ok) b.classList.add('right');
      else if (k === i) b.classList.add('wrong');
    });
    const ok = i >= 0 && this.opts[i].ok;
    if (ok) {
      this.hp--;
      const line = this.round.hurt;
      this.term.print(`<span class="hit">◆ FOCUSED.</span> <span class="boss">${esc(line)}</span>`);
      this.hooks.onHit?.(this.hp, this.phase);
    } else {
      this.focus--;
      const line = i >= 0 ? this.round.gloat[this.opts[i].k - 1] : BOSS.taunts[Math.floor(Math.random() * BOSS.taunts.length)];
      this.term.print(`<span class="err">${i < 0 ? '◇ TOO SLOW.' : '◇ DISTRACTED.'}</span> <span class="boss">${esc(line)}</span>`);
      this.hooks.onHurt?.(this.focus);
    }
    this.renderHud();
    if (this.hp <= 0) return setTimeout(() => this.win(), 900);
    if (this.focus <= 0) return setTimeout(() => this.lose(), 900);
    if (this.phase !== this.lastPhase) {
      this.lastPhase = this.phase;
      this.term.print('');
      this.term.print(`<span class="boss big">${esc(this.phase === 2 ? BOSS.phase2 : BOSS.phase3)}</span>`);
      this.hooks.onPhase?.(this.phase);
      return setTimeout(() => this.next(), 1800);
    }
    setTimeout(() => this.next(), 1100);
  }

  end() {
    this.active = false;
    clearInterval(this.timer);
    this.term.override = null;
    this.hud.remove();
    this.term.el.querySelector('.term-frame').classList.remove('fight');
  }

  win() {
    this.end();
    this.term.print('');
    BOSS.victoryBoss.forEach((l) => this.term.print(`<span class="hit big">${esc(l)}</span>`));
    this.hooks.onWin?.();
  }

  lose() {
    this.active = false;
    clearInterval(this.timer);
    this.term.print('');
    BOSS.defeat.forEach((l) => this.term.print(esc(l), 'w'));
    const b = document.createElement('button');
    b.className = 'fight-opt retry';
    b.textContent = '↻ come back and try again';
    b.onclick = () => { this.end(); this.start(); this.hooks.onRetry?.(); };
    this.term.out.appendChild(b);
    this.term.out.scrollTop = this.term.out.scrollHeight;
    this.hooks.onLose?.();
  }
}
