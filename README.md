# Porto Solare: Adriatic Express

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/chap7labs/porto-solare-flight-game/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/chap7labs/porto-solare-flight-game/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057)

An original zero-dependency WebGL2 and Canvas 2D stylized Mediterranean seaplane flight game set across a sunlit Adriatic limestone archipelago. Pilot the **Savoia-Solare S-24** twin-float biplane through the Great Sea Arch, skim turquoise coves to scoop seawater onto island pine wildfires, and guide twilight squall approaches onto illuminated buoy water-runways.

## Key Systems

- **Custom WebGL2 + GLSL ES 3.00 Rendering Pipeline:** Dedicated atmospheric sky scattering, multi-scale Fresnel ocean waves with shoreline foam and beacon reflections, sunlit Adriatic karst cliffs and terracotta harbor architecture, clearcoat aircraft shading, and additive/translucent FX.
- **Aerodynamic Flight & Water-Touchdown Physics:** Lift, induced/parasitic drag, flaps (`0 deg`, `15 deg`, `30 deg`), stall threshold, crosswind drift, golden thermal updrafts, pontoon buoyancy planing, water scooping, fuel management, and touchdown grading (`S / A / B / C`).
- **Four Sortie Missions & Hangar Refit:**
  1. **01 Sea-Arch Express (`GOLDEN`):** High-speed golden-hour aerial ring circuit threading the limestone Sea Arch and harbor bay.
  2. **02 Monte Pino Wildfire (`FIRE`):** Low-altitude water scoop and aerial firefighting pass over pine-ridge smoke plumes.
  3. **03 Twilight Squall Approach (`STORM`):** Gusting 18 KT crosswind final guided by PAPI glide-slope lights and floating harbor buoys.
  4. **04 Adriatic Harbor Mail (`DUSK`):** Archipelago island-hop and harbor quay precision splashdown delivery.
- **3D Italian Flying-Boat Cockpit + Peripheral Chase HUD:** Recessed brass gauges, artificial horizon, sloped mechanical throttle/drop quadrant, trim wheel, compass tape, nautical archipelago minimap, and procedural Web Audio synthesizer.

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
