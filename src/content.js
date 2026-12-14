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
  {
    id: 'asl',
    name: 'ASL Subtitles',
    glyph: '∿',
    tagline: 'Sign on your webcam; live subtitles appear on your call.',
    body: [
      'Sign in American Sign Language on your webcam and live subtitles are burned into your video, which is republished as a virtual camera, so Zoom, Discord and Meet see it as a regular webcam.',
      'Fingerspelling A to Z is recognized by a small network trained on over 360,000 hand-landmark samples: 99.6% held-out accuracy, and 100% on a second, independently recorded signer. Calibrate to your own hands, or teach it whole-word motion signs like hello and thank you.',
      'Fully local: no cloud, no API keys, and no video ever leaves the machine.',
    ],
    stack: ['Python', 'MediaPipe', 'OpenCV', 'KNN + small NN', 'Virtual camera'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/asl-live-subtitles' }],
  },
  {
    id: 'vrcv',
    name: 'VR Vision Suite',
    glyph: '◎',
    tagline: 'Computer vision inside VR and AR, on Meta Quest.',
    body: [
      'Four connected projects. A CNN sketch-recognition API trained on Google\'s QuickDraw (55 classes, about 90% validation accuracy, 20 to 50 ms inference). A YOLOv8 object-detection API.',
      'On the headset: QuickDraw VR, a Unity game that guesses what you draw in mid-air, and an XR prototype that captures frames and detects objects in the room around you.',
    ],
    stack: ['Unity / C#', 'Meta Quest', 'FastAPI', 'YOLOv8', 'CNN', 'Docker'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/Computer-Vision-Detection-in-VR-AR' }],
  },
  {
    id: 'digits',
    name: 'Digit Oracle',
    glyph: '7',
    tagline: 'Handwritten digits: SVM versus CNN.',
    body: [
      'Handwritten digits stored as 32 by 32 binary images encoded in text. Parsed, reshaped and normalized, then put to two models: a support vector machine on flattened pixels and a convolutional network in Keras.',
      'Data augmentation mimics real-world imperfections, to test whether either model would survive a real photograph of a digit.',
    ],
    stack: ['Python', 'SVM', 'Keras CNN', 'Jupyter'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/HandwrittenDigitRecognition' }],
  },
  {
    id: 'sentiment',
    name: 'Sentiment Scales',
    glyph: '≈',
    tagline: 'A lexicon versus a learned model, on real reviews.',
    body: [
      'Amazon, IMDB and Yelp reviews scored two ways: VADER, a lexicon-based analyzer, against a logistic-regression classifier trained on the labelled sentences.',
      'Then both were let loose on a large collection of real tweets, to see which one holds up outside its training data.',
    ],
    stack: ['Python', 'VADER', 'Logistic regression', 'EDA'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/SentimentLabelledSentences' }],
  },
  {
    id: 'stock',
    name: 'Market Augury',
    glyph: '↗',
    tagline: 'Three ways to predict a stock, measured honestly.',
    body: [
      'A team project forecasting closing prices with linear regression, an LSTM and ARIMA, compared by RMSE and R². I built the walk-forward linear-regression model.',
      'ARIMA won (RMSE 20.6, R² 0.992), linear regression held up (49.2, 0.961), and the LSTM came last on limited data, which was the more interesting result.',
    ],
    stack: ['Python', 'scikit-learn', 'statsmodels', 'PyTorch LSTM'],
    links: [{ label: 'GitHub', url: 'https://github.com/MohammadA98/AIStockPrediction' }],
  },
];

// Relics: interests scattered in the dark. Collecting all of them wakes the machine.
export const RELICS = [
  {
    id: 'radio',
    name: 'The Listening Shard',
    interest: 'Sub-GHz (Flipper Zero)',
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
    text: 'A Meta Quest and its two controllers. I taught a network to guess what people sketch in mid-air, and to spot objects in the room through the headset. A headset is a pair of eyes for a place that does not exist yet.',
  },
  {
    id: 'baofeng',
    name: 'The Handheld Oracle',
    interest: 'Ham radio (Baofeng)',
    text: 'A Baofeng handheld: two meters, seventy centimeters, and a great deal of listening. Cheap, loud and stubborn. The rubber-duck antenna hears further than you would expect.',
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
  'I am Mohammad. Twenty-eight years, a master\'s in thinking machines, and a job lending robots my hands across distance.',
  'The pillars hold my works. The dark holds my obsessions. Touch anything that glows.',
];

// Said by the figure, and shown by the `oss` terminal command and the plain view.
export const OPEN_SOURCE = [
  'Everything in this room stands on open source. The renderer, the vision models, the arm\'s firmware, the operating system under my hands: people gave those away, and I build on their gift every day.',
  'So I run Linux, I read the source when something breaks, and I put my own work on GitHub where anyone can take it apart.',
  'Software you can read is software you can trust, fix and teach with. The best thing I can make is something the next person can build on.',
];

export const LORE = [
  OPEN_SOURCE,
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
    : 'Every relic found. The hollow in the rock above the shrine is waiting. I would brace myself.',
  relicTip: 'Something is buried in the sand behind you. The Warthog does not stay quiet when touched.',
  socketTip: 'Nine relics. Nine obsessions. There is a hollow in the rock above the shrine. Put them together and see what wakes up.',
};

export const FINALE = [
  'The pillars hum in unison. The old terminal wakes.',
  '> SANCTUM ONLINE. ALL SYSTEMS REMEMBER THEIR NAMES.',
  'You have seen the works and the obsessions. What remains is a conversation.',
];

// ---------------------------------------------------------------------------
// The boss: ADHD, Lord of a Thousand Tabs. Fought through the terminal.
// Each round is a distraction; the first option is the right answer (the
// order is shuffled at runtime). Nine hits, one per relic.
// ---------------------------------------------------------------------------
export const BOSS = {
  name: 'ADHD',
  title: 'LORD OF A THOUSAND TABS',
  hp: 9,
  focus: 3,
  socketEmpty: [
    'A circular hollow, cut into the rock above the shrine. Nine notches around the rim.',
    'Each notch is shaped like something you might find in the dark.',
  ],
  socketReady: [
    'Nine relics. Nine obsessions. They hum when they are close together.',
    'Place them in the hollow?',
  ],
  warning: [
    'Wait.',
    'Every one of those relics is something I could not stop thinking about. Separately they are hobbies.',
    'Together they are loud. Something lives in that noise.',
  ],
  rise: [
    'I AM ADHD. LORD OF A THOUSAND TABS.',
    'EVERY IDEA HE NEVER FINISHED. EVERY THREE-IN-THE-MORNING REWRITE. EVERY "QUICK" SIDE PROJECT.',
    'YOU THOUGHT THESE PILLARS WERE HIS? I GAVE HIM EVERY ONE OF THEM.',
    'AND NOW I WILL MAKE YOU WATCH THEM FALL.',
  ],
  urge: 'The terminal. Focus is the only weapon that works on it. Go.',
  taunts: [
    'LOOK. SOMETHING SHINY.',
    'WHAT WERE YOU DOING AGAIN?',
    'YOU COULD JUST START ANOTHER PROJECT.',
    'ONE MORE TAB WILL NOT HURT.',
    'THE DOTFILES COULD BE PRETTIER.',
    'IT IS ONLY FIVE MINUTES. IT IS NEVER FIVE MINUTES.',
  ],
  hurt: [
    'IMPOSSIBLE. YOU CLOSED IT?',
    'YOU WROTE IT DOWN INSTEAD OF DOING IT. CLEVER.',
    'A TIMEBOX. I HATE TIMEBOXES.',
    'STOP. SHIPPING. THINGS.',
  ],
  phase2: 'ENOUGH. LET ME SHOW YOU HOW MANY TABS I REALLY HAVE.',
  phase3: 'HYPERFOCUS. NOW I AM EVERYTHING YOU ARE LOOKING AT.',
  rounds: [
    { threat: 'NEW IDEA: a smart mirror that critiques your posture.', options: ['Write it in the inbox. Back to the task.', 'Order a two-way mirror tonight.', 'Start a repo called mirror-mirror.'] },
    { threat: '37 unread notifications.', options: ['Silence everything for an hour.', 'Read them all. One might be urgent.', 'Reply to the group chat first.'] },
    { threat: 'What if Bee AI were rewritten in Rust?', options: ['Ship the TypeScript version first.', 'cargo new bee-ai-rs', 'Reread the Rust book, cover to cover.'] },
    { threat: 'It is 3 AM and the dotfiles could be prettier.', options: ['Commit what works. Sleep.', 'Re-theme the bar. Again.', 'Switch window managers, just to compare.'] },
    { threat: 'A new filament colour has been released.', options: ['Finish the print already in the queue.', 'Buy six spools.', 'Redesign the part so it needs the new colour.'] },
    { threat: 'You opened one tab to check one thing. There are now 112 tabs.', options: ['Close everything except the task.', 'Bookmark all of them into a folder called "later".', 'Install a tab manager and configure it.'] },
    { threat: 'Four hours gone choosing a font.', options: ['Timebox it: 25 minutes, then decide.', 'Try forty more fonts.', 'Design your own font.'] },
    { threat: 'The robot arm could also make coffee.', options: ['Note it. Finish the calibration.', 'Buy a moka pot for testing.', 'Order a second arm.'] },
    { threat: 'A 600-comment thread about something unrelated.', options: ['Close it. Read it after shipping.', 'Read every comment.', 'Write a reply that turns into an essay.'] },
    { threat: 'The to-do list has 214 items.', options: ['Pick one. Do the smallest step.', 'Move the list to a better app.', 'Colour-code all 214.'] },
    { threat: 'A brand new side project, perfectly shaped.', options: ['Ask: does it serve the job, Bee AI, or the machine?', 'Buy the domain name.', 'Spend the weekend on a logo.'] },
    { threat: 'You forgot why you opened the terminal.', options: ['Read the last command. Resume.', 'Open a new terminal to think.', 'Customize the prompt.'] },
    { threat: 'The flight sim is right there, and the deadline is tomorrow.', options: ['One sortie after shipping, not before.', 'Cold-start the A-10. It only takes forty minutes.', 'Remap the HOTAS first.'] },
    { threat: 'You could write your own framework from scratch. It would be better.', options: ['Use the open-source one. Send a patch if it is missing something.', 'Start a framework. Name it after yourself.', 'Fork it and never merge upstream.'] },
    { threat: 'A new model just came out.', options: ['Finish the task with the one you have.', 'Benchmark it right now.', 'Rebuild the whole agent stack around it.'] },
  ],
  victoryBoss: [
    '...YOU DID NOT CLOSE ME.',
    'YOU POINTED ME.',
  ],
  victory: [
    'That is the trick. You do not defeat it. You aim it.',
    'The same fire that spawns a billion ideas built every pillar standing here. On a good day it is not the boss. It is the engine.',
    'Thank you for playing all the way to the end. Now you really know me.',
  ],
  defeat: [
    'You got distracted.',
    'It happens. Every day, actually. The trick is coming back.',
  ],
};
