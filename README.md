[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/hz2008729-star/sunset-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/hz2008729-star/sunset-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Sunset Strikers — 5 v 5 Soccer

A complete, original top-down 5v5 soccer game that plays offline in a desktop
browser from static files. Built for the make.fun bounty
**“Make the best soccer game”** (`best-soccer-game-20261207-1600`).

## Play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit
http://localhost:8080). No network needed, no build step.

- **Move:** WASD / arrow keys
- **Shoot:** hold SPACE to charge, release to shoot (power bar)
- **Pass:** X or J — or click a spot on the pitch to pass that way
- **Sprint:** hold SHIFT (drains stamina)
- **Pause:** P or Esc

You control the team-mate nearest the ball (gold ring). AI team-mates make
runs, opponents press, and goalkeepers dive for saves. A match lasts two
minutes; goals trigger a celebration with confetti and screen shake, then a
fresh kick-off. Full time shows the result, match stats, and a Play Again
button. Three difficulties: Amateur, Pro, Legend.

## Tech

- Plain HTML/CSS/JS + Canvas, zero dependencies, zero network requests.
- All sound is synthesized with WebAudio (whistle, kicks, crowd).
- `?seed=` makes a match deterministic; `?shot=start|play|end` stages the
  three screenshot scenes; `?demo=1` lets the autopilot play a full match.
- `main.ts` hands the game in: it copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with `buildDossier` from
  `vendor/makefun-game.ts`.

## Screenshots

- `screenshots/1-start.jpg` — title screen, pick a difficulty, kick off
- `screenshots/2-play.jpg` — mid-match, Ember FC 1 — 1 Tide FC
- `screenshots/3-end.jpg` — full time, Ember win the cup 5 — 2

## License

MIT — see `LICENSE`. Art, sound and names are original.
