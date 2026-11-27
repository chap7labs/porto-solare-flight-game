import { degToRad } from './math3d.js';
import { startMission } from './missions.js';
import { setWeatherPreset } from './weather.js';
import { getWildfireSite, getWorldLandmarks } from './world.js';

export function parseShotParams() {
  const params = new URLSearchParams(window.location.search);
  return { shot: params.get('shot'), seed: Number(params.get('seed') || 1) };
}

export function applyDeterministicShot(shotName, state, ui) {
  const { ac, weather, mission } = state;

  if (shotName === 'hero') {
    setWeatherPreset(weather, 'golden');
    weather.stormMix = 0;
    weather.time = 12.4;
    startMission(mission, 'ring-run');
    mission.currentRingIndex = 3;
    mission.combo = 4;
    mission.lastRingPts = 450;
    mission.timerSec = 102;
    mission.statusBanner = 'GATE 4 OF 8 • x4 COMBO';
    ac.pos = [-46, 52, -205];
    ac.heading = degToRad(352);
    ac.pitch = degToRad(-3.0);
    ac.roll = degToRad(-16);
    ac.speed = 60.5;
    ac.airspeedKts = 118;
    ac.altitudeFt = 172;
    ac.headingDeg = 352;
    ac.vsiFpm = -120;
    ac.throttle = 0.84;
    ac.fuel = 74;
    ac.hull = 96;
    ac.waterTank = 100;
    ac.flapsDeg = 0;
    ac.onWater = false;
    state.cameraMode = 'chase';
    state.mode = 'flight';
    ui.setDockVisible(false);
  } else if (shotName === 'cockpit') {
    setWeatherPreset(weather, 'golden');
    weather.stormMix = 0;
    weather.time = 18.2;
    startMission(mission, 'wildfire-drop');
    mission.wildfireContainment = 68;
    mission.dropActiveTimer = 0.5;
    mission.timerSec = 114;
    mission.statusBanner = 'WILDFIRE 68% • DROP ACTIVE';
    const wf = getWildfireSite();
    ac.pos = [wf.center[0] - 54, wf.center[1] + 44, wf.center[2] + 66];
    ac.heading = degToRad(38);
    ac.pitch = degToRad(-10.5);
    ac.roll = degToRad(4.0);
    ac.speed = 49.4;
    ac.airspeedKts = 96;
    ac.altitudeFt = 125;
    ac.headingDeg = 38;
    ac.vsiFpm = -340;
    ac.throttle = 0.72;
    ac.fuel = 68;
    ac.hull = 94;
    ac.waterTank = 42;
    ac.dropping = true;
    ac.flapsDeg = 15;
    state.cameraMode = 'cockpit';
    state.mode = 'flight';
    ui.setDockVisible(false);
  } else if (shotName === 'storm') {
    setWeatherPreset(weather, 'storm');
    weather.stormMix = 1;
    weather.rainDensity = 1;
    weather.lightningFlash = 1.0;
    weather.windSpeedKts = 18;
    weather.time = 24.6;
    startMission(mission, 'storm-mail');
    mission.timerSec = 68;
    mission.statusBanner = 'FINAL APPROACH • 18 KT XWIND';
    ac.pos = [42, 26, -555];
    ac.heading = degToRad(355);
    ac.pitch = degToRad(-4.2);
    ac.roll = degToRad(-12.5);
    ac.speed = 35.0;
    ac.airspeedKts = 68;
    ac.altitudeFt = 85;
    ac.headingDeg = 355;
    ac.vsiFpm = -260;
    ac.throttle = 0.44;
    ac.flapIndex = 2;
    ac.flapsDeg = 30;
    ac.fuel = 52;
    ac.hull = 88;
    ac.waterTank = 0;
    state.cameraMode = 'chase';
    state.mode = 'flight';
    ui.setDockVisible(false);
  } else if (shotName === 'debrief') {
    setWeatherPreset(weather, 'golden');
    weather.stormMix = 0;
    weather.time = 31.0;
    const lm = getWorldLandmarks();
    ac.pos = [...lm.mooredAircraftPos];
    ac.heading = degToRad(138);
    ac.pitch = degToRad(1.5);
    ac.roll = degToRad(0);
    ac.speed = 0;
    ac.airspeedKts = 0;
    ac.altitudeFt = 2;
    ac.throttle = 0.12;
    ac.fuel = 64;
    ac.hull = 98;
    ac.onWater = true;
    ac.lastLandingGrade = {
      grade: 'S',
      inRunway: true,
      flareDeg: 6.2,
      sinkFpm: 110,
      centerlinePct: 98,
      bankDeg: 1.4,
    };
    state.cameraMode = 'dock';
    state.mode = 'dock';
    ui.setDockVisible(true, 'debrief');
  }
}
