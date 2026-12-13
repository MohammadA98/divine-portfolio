// All copy lives here so it can be edited without touching the engine.
// Links: replace the placeholders marked TODO with real URLs before publishing.

export const OWNER = {
  name: 'Mohammad',
  glyph: '𐤌',
  title: 'Software engineer · M.S. in AI · robotics at Evolve Robotics',
  github: 'https://github.com/MohammadA98',
  email: '', // TODO: add a public contact address if you want one shown
  resume: '', // TODO: link to résumé PDF
  linkedin: '', // TODO
};

// Seven pillars, one per project. `glyph` is drawn on the pillar's floating tablet.
export const PROJECTS = [
  {
    id: 'bee',
    name: 'Bee AI',
    glyph: '⬡',
    tagline: 'Production AI agents without a DevOps team.',
    body: [
      'A SaaS platform where a small business picks a template, chooses skills, connects its tools, sets a budget and deploys a working agent in about a minute.',
      'Core thesis: an agent is a database row, not a long-running process. One runtime assembles the prompt, dispatches tools, enforces guardrails and meters cost per call, so there are no per-agent servers to babysit.',
      'Born from watching a real fleet of production agents that each needed a droplet, a VPN, a secrets vault and a supervisor to stay alive.',
    ],
    stack: ['Next.js 14', 'Prisma', 'Anthropic SDK', 'TypeScript', 'shadcn/ui'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/bee-ai' }],
  },
  {
    id: 'arm',
    name: 'SO-101 Arm',
    glyph: '⟁',
    tagline: 'A 3D-printed robot arm learning by imitation.',
    body: [
      'Printed every part, wired six STS3215 servos on one daisy chain, wrote the motor IDs, calibrated the joints and drove it live from an Xbox controller.',
      'Built on Hugging Face LeRobot. Next: cameras, recorded demonstrations, and imitation-learning policies trained on them.',
    ],
    stack: ['LeRobot', 'Python', 'PyTorch', 'Feetech servos', '3D printing'],
    links: [],
  },
  {
    id: 'glados',
    name: 'Chell',
    glyph: '◉',
    tagline: 'A fully local voice assistant that will drive the arm.',
    body: [
      'Speech in, speech out, a local LLM in between, and no cloud API anywhere in the loop.',
      'She starts as a blank slate and learns only what she is told out loud, keeping her own memory. She already moves the arm\'s wrist and gripper on request.',
    ],
    stack: ['Local LLM', 'STT / TTS', 'Python', 'LeRobot'],
    links: [],
  },
  {
    id: 'homepi',
    name: 'homepi',
    glyph: '⌂',
    tagline: 'A Raspberry Pi that runs the house and deploys itself.',
    body: [
      'Pi-hole for the whole network and Home Assistant bridged into Apple Home: lights, TV inputs, and the athan on a HomePod at each prayer time.',
      'Headless, survives unplug tests, and redeploys itself whenever main changes. Merge is deploy.',
    ],
    stack: ['Raspberry Pi 4', 'Home Assistant', 'Pi-hole', 'Docker', 'HomeKit'],
    links: [],
  },
  {
    id: 'ferry',
    name: 'Ferry',
    glyph: '⛴',
    tagline: 'PC games you already own, running natively on iPhone.',
    body: [
      'A Rust desktop companion scans your Steam library, detects each game\'s engine and ferries the supported ones to a sideloaded iPhone player that runs the game\'s own engine natively. Saves sync back.',
      'LÖVE first, so Balatro is the opening target. Open source, with CI green on Linux, macOS and Windows.',
    ],
    stack: ['Rust', 'iOS', 'LÖVE / Lua', 'GitHub Actions'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/ferry' }],
  },
  {
    id: 'workstation',
    name: 'The Machine',
    glyph: '𐤌',
    tagline: 'A Linux workstation treated as a product.',
    body: [
      'CachyOS with Hyprland configured in Lua, a custom shell themed "Divine Machinery" (the look of this page), btrfs snapshots and dotfiles in version control.',
      'Every AI agent on the box shares one working memory in an Obsidian vault, with a written protocol for what to read, what to write and where.',
    ],
    stack: ['CachyOS', 'Hyprland (Lua)', 'btrfs', 'chezmoi', 'Obsidian'],
    links: [],
  },
  {
    id: 'torrent',
    name: 'Kill Switch',
    glyph: '⏚',
    tagline: 'One app on a VPN, the rest of the PC off it.',
    body: [
      'qBittorrent lives inside Gluetun\'s network namespace, so it has no network except the WireGuard tunnel. Outbound traffic is dropped at the firewall unless it rides the tunnel.',
      'Port forwarding is negotiated and pushed into the client automatically. Verified by killing the tunnel and watching the client go dark.',
    ],
    stack: ['Docker Compose', 'WireGuard', 'Gluetun', 'iptables'],
    links: [],
  },
];

// Relics: interests scattered in the dark. Collecting all of them wakes the machine.
export const RELICS = [
  {
    id: 'radio',
    name: 'The Listening Shard',
    interest: 'Radio & sub-GHz',
    text: 'A Flipper Zero that has learned to speak to fog machines and whatever else chatters on 433 MHz. Software-defined radio is the closest thing to hearing ghosts.',
  },
  {
    id: 'printer',
    name: 'The Layered Idol',
    interest: '3D printing',
    text: 'Every bracket, guard and robot limb in this sanctum was built one 0.2 mm layer at a time. If it can be modeled, it can be printed by morning.',
  },
  {
    id: 'flight',
    name: 'The Warthog',
    interest: 'Flight simulation',
    text: 'DCS A-10C with a Thrustmaster Warthog HOTAS, and a cheatsheet for every switch. Cold-start checklists are a kind of liturgy.',
  },
  {
    id: 'vr',
    name: 'The Second Sight',
    interest: 'Virtual reality',
    text: 'A headset is a pair of eyes for a place that does not exist yet. Also an excellent excuse to stand in a cockpit.',
  },
  {
    id: 'circuit',
    name: 'The Copper Vein',
    interest: 'Electrical engineering',
    text: 'Servos on a daisy chain, 5.4 volts at every motor, no sag under torque. The soldering iron is never fully cold.',
  },
  {
    id: 'server',
    name: 'The Humming Monolith',
    interest: 'Homelab',
    text: 'Pi-hole, Home Assistant, containers behind kill switches. A homelab is a small kingdom where you are also the plumber.',
  },
  {
    id: 'gears',
    name: 'The Tireless Gear',
    interest: 'Automation',
    text: 'If it has to be done twice, it gets a script. If it has to be done daily, it gets a systemd timer. If it has to be done forever, it deploys itself.',
  },
  {
    id: 'controller',
    name: 'The Worn Controller',
    interest: 'Gaming',
    text: 'PS5, Steam Deck, and a project to carry PC games to the iPhone. Play is research.',
  },
];

// Dialogue with the robed figure. The first visit plays INTRO; later visits
// draw from LORE in order, then loop. HINTS are picked by progress.
export const INTRO = [
  'You found the sanctum. Most people stop at the README.',
  'I am Mohammad. Twenty-seven years, a master\'s in thinking machines, and a job lending robots my hands across distance.',
  'The pillars hold my works. The dark holds my obsessions. Touch anything that glows.',
];

export const LORE = [
  ['I studied artificial intelligence for my master\'s. Now I work in robotics at Evolve Robotics, on teleoperation: a human hand here, a robot hand somewhere else.'],
  ['An agent is a database row, not a process. I realized it at three in the morning and built a company plan around it.'],
  ['The arm on the near pillar was printed layer by layer. It obeys a gamepad. Soon it will learn by watching.'],
  ['The voice in my desk has never seen the cloud. She is happier this way.'],
  ['The torrent box tunnels or it dies. It never leaks.'],
  ['My house knows the hours of prayer. My dotfiles know everything else.'],
  ['This place is built from my desktop wallpaper. I liked it so much I gave it a floor.', 'The green is phosphor. The red is warning. The glyph is 𐤌, Mem, the first letter of my name in Phoenician.'],
  ['I have a billion ideas and a finite number of evenings. The trick is choosing which ones become pillars.'],
];

export const HINTS = {
  noneRead: 'Start with the tallest pillar, behind me. Bee AI is my company in the making.',
  someRead: (n, total) => `${n} of ${total} inscriptions restored. The machine stirs. Read the rest and it will wake.`,
  allRead: (relics, total) => relics < total
    ? `The machine is awake. If you are the curious kind, ${total - relics} relics still hide in the dark. Turn around.`
    : 'Every relic found. You know me better than most people who have met me.',
  relicTip: 'Something is buried in the sand behind you. The Warthog does not stay quiet when touched.',
};

export const FINALE = [
  'The pillars hum in unison. The old terminal wakes.',
  '> SANCTUM ONLINE. ALL SYSTEMS REMEMBER THEIR NAMES.',
  'You have seen the works and the obsessions. What remains is a conversation.',
];
