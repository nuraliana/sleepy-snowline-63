# Sleepy Snowline GP — Test Report (variant C)

Bounty: `best-racing-game-20261202-2000`. Repo: `sleepy-snowline-63`.
Tested 2026-12-03 ~04:30 WIB with Node v24.22.1 + Playwright Chromium 1255,
viewport 1280×720.

## How to test

```sh
node serve.ts            # play at http://localhost:8080
node tools/shoot.js      # re-takes all 4 screenshots + live play test
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

## Results

- **Screenshots** (`tools/shoot.js`, port 8093, seed 7): 4 real renders of the
  game's own code, JPEG quality 82, all ≤ 256 KiB. Determinism check: the
  `play` scene shot twice is **byte-identical** (same sha256).
- **Console / page errors: 0** across all four shot scenes and the live play
  session (an early favicon 404 was fixed with an inline `data:,` icon).
- **Offline check**: the live session's resource list contains only local
  `127.0.0.1:8093` game files — no external requests.
- **Live play test**: title → Space starts the 3-2-1-GO countdown → driving
  with ArrowUp/Left/Right + Space boost, P pauses and resumes, no errors.
- **main.ts**: run twice into two output dirs, `diff -r` clean —
  **byte-identical output**, `dossier.json` written (455,273 bytes), no
  refusal. Caps respected (game/ 54,156 bytes total, 10 files; 4 screenshots).
- **Race sanity** (seed 7 autopilot): lap 1 ≈ 23.1 s, best lap 0:20.867, the
  player fights from P9 on the grid to P5/9 in 1:05.5; 4 AI rivals recorded
  finish times ahead of the player in the results table.

## Screenshots

| File | Size (bytes) | sha256 |
| --- | --- | --- |
| `screenshots/1-start.jpg` (cover) | 89,937 | `6799acb9611b71020fd9226da0fde87d77673466d0f4e76d624e79364bead974` |
| `screenshots/2-play.jpg` | 71,446 | `81d7de9bde47a238d9fa3b96541e4d1153f831adf016997d656de037f399470c` |
| `screenshots/3-action.jpg` | 78,445 | `464efed2cdeb28872d17772405348eaf0873c880c9d8fde97654760000b89aa9` |
| `screenshots/4-end.jpg` | 58,799 | `bcbbbf29cce1190fd6a8e1ef8f716d3b9eb222cbbf14bb54728e3863cf27c97e` |

Cover (`1-start.jpg`) shows the whole circuit, the 9-car grid, the checkered
finish line, and the HUD (LAP 1/3, P9/9, 0 km/h, boost bar, minimap).
`2-play.jpg` is a pack battle on the north ice sheet (LAP 2/3, P6/9).
`3-action.jpg` is the player boosting across the second ice sheet on lap 3
(157 km/h, boost flame, ICE warning). `4-end.jpg` is the results table.

## Files

`game/` (10 files, 54,156 bytes): `index.html` + `src/` — `config`,
`random`, `track` (Catmull-Rom circuit, ice zones, pines, frozen lake),
`world` (physics, AI racing line, laps, positions, boost), `render`
(night valley, aurora, headlights, HUD, minimap), `input`, `audio`
(WebAudio synth), `main`, `shots`. No libraries, no network requests.
Root: `main.ts`, `serve.ts`, `shots.json`, `README.md`, `LICENSE` (MIT),
`vendor/makefun-game.ts` (kit copy, unchanged), `tools/shoot.js`.

## Finisher polish (coordinator session, 3 Dec ~04:00 WIB — 8 surgical edits)

Blind scorers (C won 2/3 ballots, 198/225 total) asked for: wider/brighter
play shots, a complete results table, more readable ice, no `--:--.---` on
first visit, a less blobby grid. Changes, all surgical edits to existing
files (no rewrites):
- `render.js`: chase-cam zoom widened (1150×780 → 1500×1020 view), ground
  `#16233d` → `#1d2c4e`, asphalt `#2b2f3a` → `#353b48`, vignette 0.55 →
  0.38; ice sheets gained 6 white crack-star sparkles each zone; lap panel
  shows `BEST —` instead of `--:--.---` when no best lap exists yet.
- `world.js`: grid stagger widened (row spacing 44 → 50, lateral ±24 → ±30).
- `shots.js`: the end scene now keeps stepping (idle player drive, max
  +180 s) until all nine cars have crossed the line, so the results table
  shows a finish time for every racer.

Re-verification after polish (tools/shoot.js, port 8093):
- Screenshots regenerated, all 1280×720 q82 ≤256 KiB: 1-start.jpg 87,752 B
  sha `312fddb5…`, 2-play.jpg 64,632 B sha `387006b6…`, 3-action.jpg
  77,342 B sha `5f6e439d…`, 4-end.jpg 61,203 B sha `62ab42a5…`.
- Determinism: play scene re-shot byte-identical (`identical: true`).
- Console/page errors: 0 in all scenes + live play; only local resources.
- main.ts run twice to separate dirs → `diff -r` clean (byte-identical);
  dossier.json sha `1a13af16e6d5d9a6f8c604871d78f77263ccdc608eda44f17b3f8688bf6b55bc`,
  no refusals. game/ 55,465 B, 10 files.
- End scene now: FINISHED P3/9, all nine finish times 1:03.1–1:09.9,
  best lap 0:20.683. (Grid stagger changed the seeded race slightly:
  player P5 → P3; deterministic.)

## Known limitations

- The title screen's best-lap line reads from `localStorage`, so on a first
  visit it shows the graceful "No best lap yet — set one tonight" line and
  the HUD lap panel shows `BEST —` instead of a time.
