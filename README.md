# Emberwick Labyrinth

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/xieerbtanm-ship-it/emberwick-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/xieerbtanm-ship-it/emberwick-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

You keep the last lantern of Emberwick. Cross a shifting hedge-and-stone
labyrinth at dusk before the oil dies: find brass keys, open the iron gates
that block the way out, dodge patrolling sentry wisps, and reach the glowing
EXIT gate. Every run is timed and step-counted, and the map fills in as you
explore — wrong turns cost oil, and dead ends hide treasure and lore.

## How to play

- **Move:** WASD / arrow keys, or click any reachable corridor to auto-walk
  there along the dotted preview route. Clicking an adjacent cell steps there.
- **Tools:** `H` burns a compass hint that draws the route to the exit,
  `C` / Space (or right-click) leaves a chalk mark, `X` spends the one
  hedge-shear to cut a brand-new shortcut through the wall you face.
- **Pause / restart / mute:** `P` / Esc, `R`, `M`. Difficulty (Ember, Dusk,
  Midnight) is chosen on the title screen with mouse or keys `1`–`3`.
- **Depth:** each cleared gate descends deeper — larger mazes, more locked
  gates, thorn traps and wisps, and a shrinking lantern radius.
- **Seeded runs:** add `?seed=123` to replay the same labyrinth.

## Run it

Static files, no build step, no network requests, no external assets —
all art is canvas-drawn and all sound is synthesised with WebAudio.

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

or serve the `game/` folder with any static HTTP server and open
`index.html` in desktop Chrome.

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/src/config.js` — tuning, palette, level scaling
- `game/src/random.js` — seeded RNG
- `game/src/maze.js` — maze generation and pathfinding (pure logic)
- `game/src/world.js` — run state and rules: oil, keys, gates, wisps, scoring
- `game/src/render.js` — canvas maze, lantern light, filling map, HUD, screens
- `game/src/input.js` — keyboard and mouse intents
- `game/src/audio.js` — synthesised effects and ambient pad
- `game/src/shots.js` — screenshot scenes staged by an autopilot playing the real rules
- `game/src/main.js` — wiring and frame loop

Entered in the make.fun bounty
[best-maze-game-20261212-1200](https://make.fun/bounty/best-maze-game-20261212-1200).
