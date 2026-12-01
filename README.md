# SHARDSTORM — a salvage-run arcade shooter

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/metano0206/best-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/metano0206/best-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Bounty: [Make the best arcade game](https://make.fun/bounty/best-arcade-game-20261201-2000) on make.fun.

SHARDSTORM is a neon salvage-run arcade shooter. You pilot the salvage ship KESTREL through an asteroid belt, blasting void mites and scooping up the star shards they drop. Kills and shards chained within 2.5 seconds raise a combo multiplier up to x8; getting hit resets it. Waves grow in size, speed and mix — MITEs that drift in, DARTERs that telegraph and lunge, SPLITTERs that burst into two MITEs, and armoured BULWARKs that scatter shards when they break. A dash lets you punch straight through a swarm (and damages everything you pass), at the price of a 1.6-second cooldown. Rare NOVA pickups clear the whole screen; rare hearts patch the hull.

## How to play

Serve the game locally and open it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

| Action | Key / mouse |
| --- | --- |
| Move | W A S D or arrow keys |
| Aim | Mouse |
| Fire | Hold left mouse button or Space |
| Dash | Shift or right mouse button (damages enemies passed through, brief invulnerability, ~1.6s cooldown) |
| Pause | P |
| Mute | M |

Start with Enter, Space or a click; Enter restarts instantly from the game-over screen. Three hulls: an enemy collision costs one, with 1.5 seconds of invulnerability, a screen shake and a HULL BREACH warning. Clearing a wave pays a 100 x wave bonus. The best score is kept in the browser.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored library.
- `serve.ts` — a tiny local server for play-testing.
- `game/index.html` — the page: one 1280x720 canvas.
- `game/style.css` — the page's minimal styling.
- `game/src/config.js` — tuning numbers, palette, the 1280x720 field and the 1/60 s step.
- `game/src/random.js` — seeded mulberry32 random, so a seed replays the same game.
- `game/src/input.js` — keyboard and mouse input, with dash kept on its own edge flag.
- `game/src/audio.js` — WebAudio-synthesised effects and a quiet bass pulse; no audio files.
- `game/src/entities.js` — enemy, pickup, particle and floating-text factories.
- `game/src/world.js` — the simulation: waves, spawning, movement, collisions, shards, combo, lives and pickups.
- `game/src/render.js` — all drawing: starfield and nebulae, vector ship and enemies, HUD, banners, title, pause and game-over screens.
- `game/src/shots.js` — the four deterministic screenshot scenes, staged by a seeded autopilot.
- `game/src/main.js` — boot and the fixed-timestep loop; `?shot=<name>` renders one scene for a screenshot.
- `screenshots/` — four real renders of the game (title, wave 3 in play, nova burst, game over).
- `shots.json` — the screenshot file names and their `?shot=` queries.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from the kit unchanged.

## Verify

```sh
node --check game/src/*.js
```

Serve it and open `http://localhost:8080/?shot=play&seed=1` (or `start`, `nova`, `end`) to see each staged scene.
