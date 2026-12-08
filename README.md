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
- **Shoot:** hold SPACE to charge, release to shoot (a dashed aim guide and
  power ring show where the shot is going while you charge; steer with W/S)
- **Pass:** X or J — or click a spot on the pitch to pass that way
- **Sprint:** hold SHIFT (drains stamina)
- **Pause:** P or Esc

You control the team-mate who should be on the ball (gold ring) — control
switches to the carrier, the best interceptor, or the man who can get
goal-side first, and a switch never kills his run. Passes are led into the
receiver's stride and snap to his feet, through balls into space ahead are
weighted, not sprayed; shots bend with side-spin and can
crash off the woodwork. AI team-mates stretch the pitch and make runs in
behind, overlap down the flank and drift to the penalty spot for cutbacks;
shooters pick a corner — usually the far one, away from the keeper — and pull
the trigger sooner from a good position instead of wasting long shots.
Opponents press in layers (close the carrier, cut his best passing
lane, mark the rest), and goalkeepers judge when to come off their line,
claim loose balls in the box and dive. A match lasts two minutes; goals
trigger a big celebration — three waves of confetti, a camera flash, a golden
wash over the pitch, the crowd bouncing in the stands, a harder camera
push-in and screen shake — then a fresh kick-off. Full time shows the result, match
stats, and a Play Again button. Three difficulties — Amateur, Pro,
Legend — that differ in reaction time, pressing numbers, marking
tightness, passing error and keeper reach, not just pace.

## Before kick-off: clubs, cup and skies

The title screen is a full match setup, not just a difficulty picker:

- **Four original clubs** — Ember FC (orange, sash), Tide FC (blue,
  hoops), Comet FC (purple, stripes) and Grove FC (white, stripes) — each
  with its own kit pattern and a keeper in a distinct shirt. Pick your
  club and cycle your rival.
- **Sunset Cup mode** — a three-round knockout run (quarter-final,
  semi-final, final) against the other clubs in turn: win to advance,
  draw to replay the tie, lose and the run ends. The full-time panel
  tells the story of the run, up to lifting the cup.
- **Three skies** — Golden Hour, Floodlit Night (dark wash, warm pools
  of floodlight) and Rainy Night (the same, with rain streaking through
  the light and a wet sheen on the grass). Render-only: the rules, and
  the determinism, never change.

The ground itself grew up too: a dusky crowd of 1,250 in terraced
stands, perimeter boards with original slogans on all four sides,
corner floodlight pylons, and flags in the two clubs' colours waving
over the main stand.

## Tech

- Plain HTML/CSS/JS + Canvas, zero dependencies, zero network requests.
- All sound is synthesized with WebAudio (whistle, kicks, crowd).
- `?seed=` makes a match deterministic; `?shot=start|play|end` stages the
  three screenshot scenes; `?demo=1` lets the autopilot play a full match.
- `main.ts` hands the game in: it copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with `buildDossier` from
  `vendor/makefun-game.ts`.

## Screenshots

- `screenshots/1-start.jpg` — title screen: pick your club, rival, mode, sky and difficulty
- `screenshots/2-play.jpg` — mid-match under the boards, Ember FC 1 — 0 Tide FC
- `screenshots/3-end.jpg` — full time, Ember FC 4 — 0 Tide FC with the match stats

## License

MIT — see `LICENSE`. Art, sound and names are original.
