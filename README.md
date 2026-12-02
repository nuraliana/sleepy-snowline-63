[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/nuraliana/sleepy-snowline-63/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/nuraliana/sleepy-snowline-63/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sleepy Snowline GP

A top-down 2D circuit racer set on a snowy mountain road at night. Aurora ribbons
drift overhead, snow pines ring the valley, a frozen lake glints inside the loop,
and nine cars race under their own headlights.

## The race

- **3 laps** around the Snowline circuit against **8 AI rivals** who follow the
  racing line with their own offsets and skill.
- **Ice patches**: two glare-ice sheets where grip drops and the car slides wide.
  Easy on the steering there — or use the slide.
- **A tight chicane** in the south-west of the loop, and deep-snow runoff that
  scrubs speed if you run wide. Past the runoff, a snow bank bounces you back.
- **Boost** (Space): a limited tank that refills slowly. Spend it on the straights.
- **HUD**: lap counter (LAP 1/3), speed in km/h, race position, race time, best
  lap, boost meter, and a live minimap with every car.
- **Flow**: title screen over the whole circuit → 3-2-1-GO countdown → race →
  results table with finish times and your best lap (saved locally).

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Gas, brake, steer |
| Space | Boost (hold) / confirm on menus |
| R | Restart from the grid |
| P / Esc | Pause |
| M | Mute |

## Sound

All sound is synthesized with WebAudio (engine hum follows speed, wind, skid
rasp on ice, countdown beeps, finish fanfare). No audio files, no network.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no libraries, no network requests: `game/` is static files only.

## Screenshots

`shots.json` lists the four scenes (`?shot=start|play|action|end`, seed 7),
taken by `tools/shoot.js` with Playwright Chromium at 1280×720. The cover
(`1-start.jpg`) shows the whole circuit, the grid, the HUD and the finish line.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored `vendor/makefun-game.ts` library.

## License

MIT — see [LICENSE](LICENSE).
