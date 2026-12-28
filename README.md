# Divine Machinery — an explorable portfolio

A PS1-style 3D sanctum built from my desktop wallpaper: a robed figure (me) typing at a
stone terminal, surrounded by a horseshoe of broken pillars, one per project. Relics in
the dark stand for interests. Read every pillar to wake the machine; find every relic
for the secret ending.

```sh
npm install
npm run dev        # http://localhost:5173 (also on your LAN for phone testing)
npm run build      # static site in dist/ — host anywhere (GitHub Pages, Netlify, a Pi)
```

No image or audio assets: textures are generated on canvases and the music is
synthesized live with WebAudio.

## Before publishing

Edit `src/content.js`:
- `OWNER.email`, `OWNER.linkedin`, `OWNER.resume` are empty; filled ones appear in the
  menu, the terminal's `contact` command and the plain portfolio.
- Projects without public repos have `links: []`.

## Map

| File | What |
|---|---|
| `src/content.js` | All copy: projects, relics, dialogue. Edit this, not the engine. |
| `src/world.js` | Scene: sanctum, figure, shrine, pillars + holograms, relics. |
| `src/ps1.js` | Look: low-res render target, vertex snapping, Bayer dither, 5-bit colour. |
| `src/camera.js` | Stations with eased dollies; drag turns the head in place. |
| `src/audio.js` | The synth hymn: formant choir, bell, arp, gated bass, drums, Hijaz lead. |
| `src/terminal.js` | The shrine terminal (`help`, `ls`, `cat`, `neofetch`, ...). |
| `src/main.js` | State, objective, save ("memory card"), dialogue, input, loop. |

## Design rules

- **Nothing is gated.** Every project is one click away (pillars, ◀ ▶, the 𐤌 menu, the
  plain portfolio). The objective is a reward, never a wall.
- **Text lives in the DOM** at native resolution; only the world is low-res.
- **Music grows with progress**: choir → arp (first read) → bass and drums (4 read or
  3 relics) → hats (awake). The Hijaz lead joins at 5 relics.
- **No cross shapes** anywhere (glints are diamonds); no religious text as decoration.
- 30 fps cap, a pixel budget (320×240 on phones, 640×360 on desktop), and the budget
  drops automatically if frames run slow.

## Secrets

Konami code (wireframe) · triple-tap the hood · stay idle for a minute ·
terminal: `sudo`, `rm`, `vim`, `salam`, `make` · `#debug` exposes `window.__dm`.

## Round two: the hollow and the boss

- **High-poly figure** (`src/figure.js`) on render layer 1, drawn at full resolution after the low-res
  world; a full-res depth pre-pass of solid world meshes (layer 2) keeps occlusion correct.
- **Second arm** (`src/props.js`): an IK arm soldering beside the figure that periodically turns to the
  viewer. Click it.
- **Wires**: one merged mesh of cables in eight colours.
- **Twelve pillars**, including the pinned GitHub repos (ASL subtitles, VR vision suite, digit
  recognition, sentiment, stock prediction). **Nine relics**, Baofeng included.
- **Boss fight**: collect all nine relics, click the hollow on top of the shrine. The sanctum
  crumbles (`src/boss.js`), the screen turns red, Aydi-Achdi (say it aloud: ADHD), Lord of a Thousand Tabs, rises, and the fight
  plays in the terminal (`src/fight.js`, rounds in `BOSS` in `content.js`). After victory the
  terminal's `fight` command starts a rematch.
- **Music** (`src/audio.js`): an SATB chorale in D minor on organ and choir, with a beat that layers
  in as you progress; boss mode is 150 to 168 bpm Phrygian with distorted bass and sirens.
