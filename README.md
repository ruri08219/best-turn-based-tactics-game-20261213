# Ember Ledger — turn-based tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ruri08219/best-turn-based-tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ruri08219/best-turn-based-tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Ember Ledger is a turn-based tactics game: 5 heroes, 5 classes, 9 abilities, 3 campaign maps, 14 enemy kinds and a boss finale. Every debt is paid in position — Cinderwood soaks arrows, the Watch Hill stretches them, Ledger Walls block shots and Shrines mend the line. The initiative strip is always on screen, every strike opens a damage preview (hit chance, damage, counterattack, terrain defense, kill flag) before you commit, and every miss explains itself in the log: "Cinderwood cover", "too fast — dodged", "long shot drifted". Combos decide fights: the Spear Pins a foe, the Mage's Ember Nova splashes the cluster, the Medic's Ward hardens the front line. On the final map, Vael, Keeper of the Ledger, marks your weakest hero with the Final Audit every third round.

## Run it

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Then open http://localhost:8080 — or open `game/index.html` directly in a browser. Mouse, touch and keyboard all play: tap a blue tile to move, tap a foe in the red range to preview, tap STRIKE to commit. Arrow keys + Enter work too; Space ends a turn, Esc backs out. The game runs fully offline: no network requests, no libraries, sound is WebAudio synth.

## Layout

- `game/` — the playable game as static files (no build step, no network request)
- `game/src/config.js` — all tuning: terrain, hero classes, enemy kinds, abilities
- `game/src/rng.js` — deterministic seeded RNG
- `game/src/maps.js` — the 3 campaign maps
- `game/src/pathfind.js` — movement ranges, attack ranges, line of sight, distance fields
- `game/src/combat.js` — hit chances, damage, counters, the pre-attack preview, miss reasons
- `game/src/ai.js` — enemy decisions (scores tiles, hunts the wounded and the Medic)
- `game/src/state.js` — battle state, initiative order, round effects, victory checks
- `game/src/render.js` — board, unit silhouettes, overlays and the full HUD
- `game/src/input.js` — mouse, touch and keyboard
- `game/src/sound.js` — WebAudio synth effects
- `game/src/shots.js` — staged screenshot scenes (`?shot=1..4`)
- `game/src/main.js` — boot and game loop
- `screenshots/` — 4 real renders of the game (the first is the cover)
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=e2sxs7f4&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
