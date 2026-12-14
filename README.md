[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Tidaksukasatir/turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Tidaksukasatir/turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Gravitas — Skybound Tactics

A complete, original turn-based tactics game in plain HTML/CSS/JavaScript.
No libraries, no build step, no network requests — open `game/index.html`
in a desktop browser (or serve the folder statically) and play offline.

Entry for the make.fun bounty **"Make the best turn-based tactics game"**
(`best-turn-based-tactics-game-20261213-1600`).

## The battle

Warlord Vex and his three raiders hold the far bank of a river, behind a
ruined wall with a single gap. Your four skybound heroes start on the near
bank. Rout every raider to win; lose all four heroes and the battle is lost.

| Hero | Class | HP | ATK | DEF | Move | Range | Speed |
|---|---|---|---|---|---|---|---|
| Ser Bram | Knight | 34 | 11 | 4 | 4 | 1 | 5 |
| Lyra | Archer | 22 | 10 | 2 | 3 | 2–3 | 8 |
| Odessa | Storm Mage (magic halves DEF) | 22 | 12 | 1 | 3 | 1–2 | 6 |
| Nix | Graviton (3 anti-gravity charges) | 24 | 9 | 2 | 4 | 1–2 | 7 |

Enemies: Pike the Skirmisher (fast, move 5), Maw the Brute,
Vesper the Hexer (ranged magic), and Warlord Vex himself (38 HP).

## 🪐 Anti-gravity — the signature mechanic

Every hero carries an **anti-gravity charge** (Nix carries three). Press **G**
(or the Anti-Gravity button) on a hero's turn and their gravity inverts
until their next turn:

- **Float over anything** — river and ruin wall cost 1 movement per tile,
  and you may end your move hovering above them.
- **+2 movement** while weightless.
- **+2 damage** striking down from the high ground.
- **25% dodge** — blows drift past a weightless target.
- When gravity snaps back at your next turn, hovering over the river or a
  wall means a 3 HP crash landing on the nearest solid tile. Plan the descent!

The two glowing **gravity runes** on the field invert gravity for free when
a hero ends a move on one — chain a rune crossing to save your charges.

## How turns work

Units act **one at a time in speed (initiative) order** — the turn bar at
the top always shows who is next. On a hero's turn you may move once
(blue tiles = movement range, red wash = tiles you could attack after
moving, path preview on hover) and then attack one red-ringed enemy in
weapon range, or Wait. Defenders counterattack if you are inside their
weapon range. Terrain matters: forest gives +2 DEF, hills +2 ATK, and the
river/wall are impassable — unless you float.

Enemy AI scores every reachable tile against every hero (expected damage,
kills, counterattack risk, defensive terrain) and advances when it cannot
reach anyone.

## Controls

- **Mouse:** hover to preview paths, click blue tiles to move, click
  red-ringed enemies to attack.
- **Keyboard:** arrow keys move the cursor, Enter confirms, **G**
  anti-gravity, **W**/Space wait, **R** restart, **M** mute.
- Sound is synthesised with WebAudio — no audio files.

## Layout

- `game/index.html` + `game/src/main.js` + `game/src/style.css` — the game.
- `main.ts` — Node 22 entry that copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via
  `vendor/makefun-game.ts`.
- `screenshots/` — real renders of the title, early battle, anti-gravity
  crossing, and victory.
