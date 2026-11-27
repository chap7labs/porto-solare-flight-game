# Porto Solare: Adriatic Express

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/chap7labs/porto-solare-flight-game/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/chap7labs/porto-solare-flight-game/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057)

An original zero-dependency WebGL2 and Canvas 2D stylized Mediterranean seaplane flight game set across a sunlit Adriatic limestone archipelago. Pilot three selectable **Savoia-Solare S-24** twin-float biplane configurations (`ADRIATIC MAIL`, `FIREBOMBER`, `CORSA RACER`) across 8 distinct sorties featuring aerial ring runs, seawater scooping and wildfire bombing, twilight PAPI storm approaches, and precision harbor buoy landings.

## Key Systems

- **Custom WebGL2 + GLSL ES 3.00 World Pipeline:** Procedural limestone strata and Mediterranean maquis foliage terrain shader, multi-scale Fresnel ocean waves with shoreline foam and boat shadows, sculpted dual-layer karst mountains with multi-band aerial perspective, painted `I-SOLA` wing registration livery, spinning propeller motion blur, and additive/translucent FX.
- **Aerodynamic Flight & Water-Touchdown Physics:** Lift, induced/parasitic drag, flaps (`0 deg`, `15 deg`, `30 deg`), stall threshold, crosswind drift, thermal updrafts, pontoon buoyancy planing, water scooping, fuel burn, and touchdown grading (`S / A / B / C`).
- **8 Playable Sorties & 3 Airframes (`Hangar Refit`):** `01 Sea-Arch Express`, `02 Monte Pino Wildfire`, `03 Twilight Squall PAPI`, `04 Adriatic Harbor Mail`, `05 Lighthouse Canyon Slalom`, `06 Dawn Fog Scoop`, `07 Mistral Crosswind Rescue`, and `08 Grand Adriatic Circuit`.
- **Backlit 3D Cockpit + Moving-Map GPS MFD:** Recessed backlit 6-pack aviation gauges, glowing Adriatic moving-map GPS drop-target display, mechanical throttle/water-drop quadrant, and peripheral chase HUD with Web Audio synthesis.

## Controls

| Input | Action |
| :--- | :--- |
| `W` / `S` or Mouse Y | Pitch Down / Up |
| `A` / `D` or Mouse X | Roll Left / Right |
| `Q` / `E` | Rudder Yaw Left / Right |
| `Shift` / `Ctrl` or `Up` / `Down` | Increase / Decrease Throttle |
| `F` | Cycle Flaps (`0` / `15` / `30` deg) |
| `Space` | Water Scoop (low over sea) / Release Water Drop (over fire) |
| `C` | Toggle Chase / First-Person Cockpit Camera |
| `M` | Open / Close Harbor Flight Log & Hangar Dock |
| `P` / `R` | Pause / Reset Sortie |

## Running & Packaging

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Compete or inspect the bounty on [make.fun](https://make.fun/c/best-flight-game-20261126-0057).
