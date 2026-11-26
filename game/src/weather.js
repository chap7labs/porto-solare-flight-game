import { degToRad, lerp, norm3 } from './math3d.js';

export function createWeatherState(preset = 'golden') {
  return {
    preset, targetStormMix: preset === 'storm' ? 1 : 0, stormMix: preset === 'storm' ? 1 : 0,
    time: 0, lightningFlash: 0, nextLightningAt: 4.5,
    windSpeedKts: preset === 'storm' ? 18 : 8, windDirDeg: preset === 'storm' ? 80 : 125,
    waveAmp: preset === 'storm' ? 1.45 : 0.42, rainDensity: preset === 'storm' ? 1.0 : 0.0,
  };
}

export function setWeatherPreset(weather, preset) {
  weather.preset = preset;
  weather.targetStormMix = preset === 'storm' ? 1 : 0;
}

export function updateWeather(weather, dt) {
  weather.time += dt;
  weather.stormMix = lerp(weather.stormMix, weather.targetStormMix, Math.min(1, dt * 1.8));
  weather.windSpeedKts = lerp(8, 18, weather.stormMix) + Math.sin(weather.time * 0.7) * (0.6 + weather.stormMix * 2.2);
  weather.windDirDeg = lerp(125, 82, weather.stormMix) + Math.sin(weather.time * 0.35) * 6;
  weather.waveAmp = lerp(0.42, 1.48, weather.stormMix);
  weather.rainDensity = weather.stormMix;
  if (weather.stormMix > 0.4) {
    if (weather.time >= weather.nextLightningAt) {
      weather.lightningFlash = 0.92;
      weather.nextLightningAt = weather.time + 5.2 + (Math.sin(weather.time * 3.1) + 1) * 2.4;
    } else {
      weather.lightningFlash = Math.max(0, weather.lightningFlash - dt * 2.8);
    }
  } else {
    weather.lightningFlash = 0;
  }
}

export function sampleWindVector(weather) {
  const mps = weather.windSpeedKts / 1.94384, rad = degToRad(weather.windDirDeg);
  return [Math.sin(rad) * mps, 0, -Math.cos(rad) * mps];
}

export function getWeatherLighting(weather) {
  const m = weather.stormMix;
  const mix3 = (a, b) => [lerp(a[0], b[0], m), lerp(a[1], b[1], m), lerp(a[2], b[2], m)];
  return {
    stormMix: m,
    sunDir: norm3(mix3([-0.14, 0.21, -0.967], [-0.40, 0.14, -0.905])),
    zenithColor: mix3([0.14, 0.41, 0.72], [0.06, 0.09, 0.21]),
    midSkyColor: mix3([0.45, 0.74, 0.87], [0.18, 0.21, 0.34]),
    horizonColor: mix3([1.0, 0.69, 0.42], [0.76, 0.39, 0.26]),
    sunColor: mix3([1.0, 0.86, 0.62], [0.95, 0.56, 0.34]),
    skyAmbient: mix3([0.38, 0.52, 0.68], [0.22, 0.27, 0.40]),
    shallowWater: mix3([0.11, 0.72, 0.73], [0.09, 0.36, 0.45]),
    deepWater: mix3([0.04, 0.24, 0.44], [0.04, 0.12, 0.24]),
    lightning: weather.lightningFlash,
    waveAmp: weather.waveAmp,
  };
}
