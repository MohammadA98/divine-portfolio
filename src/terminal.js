import { OPEN_SOURCE, OWNER, PROJECTS, RELICS } from './content.js';
import { iconSVG } from './icons.js';

const MEM = iconSVG('mem');

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Terminal {
  constructor({ getState, onOpenProject, onClose, onFight, onWrite }) {
    this.onFight = onFight;
    this.onWrite = onWrite;
    this.el = document.getElementById('terminal');
    this.out = document.getElementById('termOut');
    this.input = document.getElementById('termIn');
    this.getState = getState;
    this.onOpenProject = onOpenProject;
    this.onClose = onClose;
    this.history = [];
    this.hi = 0;
    this.booted = false;
    document.getElementById('termForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = this.input.value;
      this.input.value = '';
      if (this.override) return this.override(v);
      this.run(v);
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') { this.hi = Math.max(0, this.hi - 1); this.input.value = this.history[this.hi] || ''; e.preventDefault(); }
      if (e.key === 'ArrowDown') { this.hi = Math.min(this.history.length, this.hi + 1); this.input.value = this.history[this.hi] || ''; e.preventDefault(); }
      if (e.key === 'Escape') this.close();
      if (e.key === 'Tab') {
        e.preventDefault();
        const cmds = Object.keys(this.commands());
        const m = cmds.filter((c) => c.startsWith(this.input.value));
        if (m.length === 1) this.input.value = m[0] + ' ';
      }
    });
    document.getElementById('termClose').addEventListener('click', () => this.close());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.close(); });
  }

  print(html, cls = '') {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    d.innerHTML = html || '\u00a0';
    this.out.appendChild(d);
    this.out.scrollTop = this.out.scrollHeight;
  }

  async type(lines, delay = 40) {
    for (const [txt, cls] of lines) {
      this.print(txt, cls);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  open() {
    this.el.hidden = false;
    if (!this.out.childElementCount) this.greet();
    // don't pop the keyboard on phones until they tap the input
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => this.input.focus(), 50);
  }

  close() {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.input.blur();
    this.onClose?.();
  }

  get isOpen() { return !this.el.hidden; }

  greet() {
    const s = this.getState();
    if (s.awake) {
      this.print(`SANCTUM OS ${MEM} · all systems remember their names`, 'w');
    } else {
      this.print(`SANCTUM OS ${MEM} · <span class="err">DORMANT</span>`, 'w');
      this.print(`inscriptions restored: ${s.read}/${PROJECTS.length}. read every pillar to wake the machine.`, 'dim');
    }
    this.print('type <b>help</b> for commands.', 'dim');
  }

  async boot() {
    this.booted = true;
    this.out.innerHTML = '';
    this.el.hidden = false;
    await this.type([
      [`${MEM} BIOS v0.9 · DIVINE MACHINERY`, 'w'],
      ['memory check ......... 640K <span class="dim">(ought to be enough)</span>'],
      ['detecting relics ..... ' + this.getState().relics + '/' + RELICS.length],
      ['mounting /pillars .... ok'],
      ['starting phosphor .... ok'],
      ['loading occupant ..... mohammad'],
      [''],
    ], 160);
    this.run('neofetch', true);
    this.print('');
    this.run('contact', true);
    this.print('');
    this.print('type <b>help</b> to keep exploring.', 'dim');
  }

  commands() {
    const st = this.getState();
    return {
      help: () => [
        'commands:',
        '  whoami          who sits at this terminal',
        '  ls              list the pillars',
        '  cat <project>   read an inscription (e.g. cat bee)',
        '  open <project>  walk to a pillar',
        '  relics          interests found in the dark',
        '  neofetch        system information',
        '  contact         how to reach me',
        '  write           send me a sealed letter',
        '  oss             why I build in the open',
        ...(st.bossBeaten ? ['  fight           rematch the Lord of a Thousand Tabs'] : []),
        '  clear           clear the screen',
        '  exit            leave the terminal',
      ].join('\n'),
      whoami: () => `<span class="w">${OWNER.name}</span>\n${OWNER.title}\nI build machines that think and machines that move. Lately, both.\nOpen source by default. (try <b>oss</b>)`,
      oss: () => OPEN_SOURCE.map(esc).join('\n\n') + `\n\n<span class="dim">read the code: <a href="${OWNER.github}" target="_blank" rel="noopener">${OWNER.github.replace('https://', '')}</a></span>`,
      foss: () => this.commands().oss(),
      ls: () => PROJECTS.map((p) => `${st.readIds.includes(p.id) ? '◆' : '◇'} ${p.id.padEnd(12)} ${esc(p.tagline)}`).join('\n'),
      cat: (arg) => {
        const p = PROJECTS.find((x) => x.id === arg || x.name.toLowerCase() === (arg || '').toLowerCase());
        if (!p) return `<span class="err">cat: ${esc(arg || '')}: no such inscription</span>  (try <b>ls</b>)`;
        return `<span class="w">${esc(p.name)}</span> · ${esc(p.tagline)}\n\n${p.body.map(esc).join('\n\n')}\n\n<span class="dim">stack: ${p.stack.map(esc).join(', ')}</span>`;
      },
      open: (arg) => {
        const p = PROJECTS.find((x) => x.id === arg);
        if (!p) return `<span class="err">open: ${esc(arg || '')}: not found</span>`;
        setTimeout(() => { this.close(); this.onOpenProject(p.id); }, 250);
        return `walking to ${esc(p.name)}...`;
      },
      relics: () => RELICS.map((r) => st.relicIds.includes(r.id) ? `◆ ${r.interest}` : '◇ ??????').join('\n') + `\n\n${st.relics}/${RELICS.length} found`,
      neofetch: () => {
        const art = [
          '   ███    ███  ',
          '   ████  ████  ',
          '   ██ ████ ██  ',
          '   ██  ██  ██  ',
          '   ██      ██  ',
          '   ██      ██  ',
        ];
        const info = [
          `<span class="w">mohammad</span>@<span class="w">sanctum</span>`,
          '----------------',
          `<span class="w">OS:</span> CachyOS x86_64`,
          `<span class="w">WM:</span> Hyprland (configured in Lua)`,
          `<span class="w">Shell:</span> fish`,
          `<span class="w">Theme:</span> Divine Machinery`,
          `<span class="w">Role:</span> software engineer, robotics`,
          `<span class="w">Degree:</span> M.S. Artificial Intelligence`,
          `<span class="w">Uptime:</span> 28 years`,
        ];
        const rows = Math.max(art.length, info.length);
        let s = '';
        for (let i = 0; i < rows; i++) s += (art[i] || ' '.repeat(15)) + '  ' + (info[i] || '') + '\n';
        return s;
      },
      contact: () => {
        const lines = [`<span class="w">reach me</span>`];
        lines.push(`  github    <a href="${OWNER.github}" target="_blank" rel="noopener">${OWNER.github.replace('https://', '')}</a>`);
        if (OWNER.email) lines.push(`  letter    type <b>write</b> to send me a sealed letter`);
        if (OWNER.linkedin) lines.push(`  linkedin  <a href="${OWNER.linkedin}" target="_blank" rel="noopener">${OWNER.linkedin.replace('https://', '')}</a>`);
        if (OWNER.resume) lines.push(`  résumé    <a href="${OWNER.resume}" target="_blank" rel="noopener">download</a>`);
        return lines.join('\n');
      },
      write: () => {
        if (!OWNER.email) return '<span class="dim">no courier today.</span>';
        setTimeout(() => this.onWrite?.(), 250);
        return '<span class="dim">unrolling a scroll...</span>';
      },
      sudo: () => '<span class="err">mohammad is not in the sudoers file. This incident will be reported.</span>',
      fight: () => {
        if (!st.bossBeaten) return '<span class="dim">nothing to fight yet. fill the hollow in the rock above the shrine.</span>';
        setTimeout(() => this.onFight?.(), 300);
        return '<span class="err">summoning ĀDI-AḪDI for a rematch...</span>';
      },
      rm: () => '<span class="err">the sanctum has snapshots. nice try.</span>',
      exit: () => { setTimeout(() => this.close(), 150); return 'farewell.'; },
      clear: () => { this.out.innerHTML = ''; return ''; },
      hello: () => 'peace be upon you, traveler.',
      salam: () => 'wa alaykum as-salam.',
      vim: () => 'you are now trapped. (type exit)',
      emacs: () => 'a fine operating system. lacks a good editor.',
      make: () => 'make: *** No rule to make target \'coffee\'. Stop.',
      ping: () => 'PONG. the machine hears you.',
      date: () => new Date().toString(),
    };
  }

  run(raw, silent = false) {
    const line = raw.trim();
    if (!silent) this.print(`<span class="dim">${MEM} ›</span> ${esc(line)}`);
    if (!line) return;
    this.history.push(line);
    this.hi = this.history.length;
    const [cmd, ...args] = line.split(/\s+/);
    const fn = this.commands()[cmd.toLowerCase()];
    if (!fn) {
      this.print(`<span class="err">${esc(cmd)}: command not found</span>`);
      return;
    }
    const out = fn(args.join(' '));
    if (out) this.print(out);
  }
}
