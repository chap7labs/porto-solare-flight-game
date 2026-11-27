import { AIRCRAFT_SPEC, AIRFRAMES, FLAP_STAGES, MPS_TO_FPM, MPS_TO_KNOTS } from './config.js';
import { clamp, computeAircraftBasis, lerp, radToDeg, wrapDeg } from './math3d.js';
import { checkTerrainAndArchCollision, getHarborRunway, getThermals } from './world.js';
import { sampleWindVector } from './weather.js';

export function createAircraftState(upgrades = {}, airframeId = 'mail') {
  const hullLevel = upgrades['reinforced-floats'] || 0, tankLevel = upgrades['pressurized-tank'] || 0;
  const frame = AIRFRAMES.find((a) => a.id === airframeId) || AIRFRAMES[0];
  const hullMax = AIRCRAFT_SPEC.baseHullMax + hullLevel * 25 + frame.hullBonus;
  return {
    pos: [0, 38, -110], vel: [0, 0, -58], heading: 0, pitch: 0.02, roll: 0, speed: 58, throttle: 0.76,
    flapIndex: 0, flapsDeg: 0, fuel: 100, hull: hullMax, hullMax, airframeId: frame.id,
    waterTank: 0, waterTankMax: AIRCRAFT_SPEC.baseWaterCap + tankLevel * 40 + frame.tankBonus,
    propAngle: 0, scarfPhase: 0, aoaDeg: 2.5, vsiFpm: 0,
    airspeedKts: 58 * MPS_TO_KNOTS, altitudeFt: 38 * 3.28084, headingDeg: 0,
    stallWarning: false, onWater: false, scooping: false, dropping: false,
    crashed: false, crashReason: '', landed: false, lastLandingGrade: null,
    aileronInput: 0, elevatorInput: 0, rudderInput: 0,
    thrustMultiplier: (1 + (upgrades['radial-turbo'] || 0) * 0.18) * frame.thrustMul,
    scoopRateMultiplier: 1 + tankLevel * 0.35,
  };
}

export function stepAerodynamics(ac, input, weather, dt) {
  if (ac.crashed) return;
  const thrDelta = (input.throttleUp ? 1 : 0) - (input.throttleDown ? 1 : 0);
  if (thrDelta !== 0) ac.throttle = clamp(ac.throttle + thrDelta * dt * 0.52, 0, 1);
  if (ac.fuel <= 0) ac.throttle = 0;

  ac.flapsDeg = lerp(ac.flapsDeg, FLAP_STAGES[ac.flapIndex] || 0, Math.min(1, dt * 6));
  const flapFrac = ac.flapsDeg / 30, speedAuth = clamp(ac.speed / 24, 0.42, 1.15);
  ac.aileronInput = lerp(ac.aileronInput, input.roll, Math.min(1, dt * 9));
  ac.elevatorInput = lerp(ac.elevatorInput, input.pitch, Math.min(1, dt * 9));
  ac.rudderInput = lerp(ac.rudderInput, input.yaw, Math.min(1, dt * 8));

  ac.roll = clamp(ac.roll + ac.aileronInput * 1.95 * speedAuth * dt, -1.25, 1.25);
  if (Math.abs(input.roll) < 0.05) ac.roll = lerp(ac.roll, 0, Math.min(1, dt * 0.55));
  ac.pitch = clamp(ac.pitch + ac.elevatorInput * 1.15 * speedAuth * dt, -0.78, 0.78);
  ac.heading += (Math.sin(ac.roll) * (0.68 * (38 / Math.max(ac.speed, 22))) + ac.rudderInput * 0.62) * dt;

  const thrust = AIRCRAFT_SPEC.baseThrust * ac.thrustMultiplier * ac.throttle;
  const effectiveStall = AIRCRAFT_SPEC.stallSpeed - flapFrac * AIRCRAFT_SPEC.flapStallRelief;
  const dragCoeff = AIRCRAFT_SPEC.baseDrag + flapFrac * AIRCRAFT_SPEC.flapDrag;
  const drag = ac.speed * ac.speed * dragCoeff * 0.016 + Math.abs(Math.sin(ac.pitch)) * 0.5;
  ac.speed = clamp(ac.speed + (thrust - drag - AIRCRAFT_SPEC.gravity * Math.sin(ac.pitch)) * dt, 0, AIRCRAFT_SPEC.maxSpeed);

  const basis = computeAircraftBasis(ac.heading, ac.pitch, ac.roll);
  const stallFactor = clamp((ac.speed - effectiveStall * 0.75) / (effectiveStall * 0.65), 0.15, 1.0);
  const liftAccel = ac.speed * (AIRCRAFT_SPEC.wingLift + flapFrac * AIRCRAFT_SPEC.flapLift) * Math.cos(ac.roll) * 18.5;
  let verticalVel = basis.forward[1] * ac.speed + (liftAccel - AIRCRAFT_SPEC.gravity) * (1 - stallFactor * 0.72) * dt;

  for (const th of getThermals()) {
    const d = Math.hypot(ac.pos[0] - th.pos[0], ac.pos[2] - th.pos[2]);
    if (d < th.radius && ac.pos[1] < 160) verticalVel += th.lift * (1 - d / th.radius) * 0.65;
  }

  const wind = sampleWindVector(weather), windMix = ac.onWater ? 0.18 : 0.65;
  const vx = basis.forward[0] * ac.speed + wind[0] * windMix, vz = basis.forward[2] * ac.speed + wind[2] * windMix;
  ac.vel = [vx, verticalVel, vz];
  ac.pos[0] = clamp(ac.pos[0] + vx * dt, -1450, 1450);
  ac.pos[1] = Math.min(ac.pos[1] + verticalVel * dt, 420);
  ac.pos[2] = clamp(ac.pos[2] + vz * dt, -1750, 850);

  const waterSurface = 0.6 + Math.sin(ac.pos[0] * 0.05 + weather.time * 1.6) * weather.waveAmp * 0.35;
  if (ac.pos[1] <= waterSurface + 0.9) {
    const sinkFpm = -verticalVel * MPS_TO_FPM, bankDeg = Math.abs(radToDeg(ac.roll)), pitchDeg = radToDeg(ac.pitch);
    if (!ac.onWater && (sinkFpm > 680 || bankDeg > 28 || pitchDeg < -12)) {
      const dmg = Math.round(clamp((sinkFpm - 500) * 0.08 + bankDeg * 1.1, 18, 100));
      ac.hull = Math.max(0, ac.hull - dmg);
      if (ac.hull <= 0) {
        ac.crashed = true;
        ac.crashReason = `Hard water impact (${Math.round(sinkFpm)} FPM sink, ${bankDeg.toFixed(0)} deg bank)`;
      } else {
        ac.pos[1] = waterSurface + 2.2;
        ac.pitch = 0.11;
      }
    } else {
      ac.onWater = true;
      ac.pos[1] = waterSurface + 0.85;
      ac.roll = lerp(ac.roll, 0, Math.min(1, dt * 8));
      ac.pitch = lerp(ac.pitch, 0.04, Math.min(1, dt * 5));
      ac.speed = Math.max(0, ac.speed - dt * (ac.throttle < 0.2 ? 9.5 : 3.2));
      if (input.action && ac.speed > 18) {
        ac.scooping = true;
        ac.waterTank = Math.min(ac.waterTankMax, ac.waterTank + dt * 36 * ac.scoopRateMultiplier);
      } else {
        ac.scooping = false;
      }
      if (ac.speed < 19 && !ac.landed) {
        ac.lastLandingGrade = evaluateLandingGrade(ac, getHarborRunway(), sinkFpm, bankDeg, pitchDeg);
        if (ac.lastLandingGrade.inRunway) ac.landed = true;
      }
    }
  } else {
    ac.onWater = false;
    ac.scooping = false;
  }

  const hit = checkTerrainAndArchCollision(ac.pos);
  if (hit.hit) { ac.hull = 0; ac.crashed = true; ac.crashReason = hit.reason; }

  ac.fuel = Math.max(0, ac.fuel - (0.08 + ac.throttle * AIRCRAFT_SPEC.fuelBurnPerSec) * dt);
  ac.propAngle = (ac.propAngle + (18 + ac.throttle * 48) * dt) % (Math.PI * 2);
  ac.scarfPhase += (8 + ac.speed * 0.25) * dt;
  ac.airspeedKts = ac.speed * MPS_TO_KNOTS;
  ac.altitudeFt = Math.max(0, ac.pos[1] * 3.28084);
  ac.headingDeg = wrapDeg(radToDeg(ac.heading));
  ac.vsiFpm = verticalVel * MPS_TO_FPM;
  ac.aoaDeg = clamp(radToDeg(ac.pitch) + (effectiveStall / Math.max(ac.speed, 12)) * 4.5, -8, 22);
  ac.stallWarning = !ac.onWater && ac.airspeedKts < effectiveStall * MPS_TO_KNOTS + 4;
}

export function evaluateLandingGrade(ac, runway, sinkFpm = 110, bankDeg = 2.0, pitchDeg = 5.5) {
  const relX = ac.pos[0] - runway.center[0], relZ = ac.pos[2] - runway.center[2];
  const along = relX * runway.dir[0] + relZ * runway.dir[2], across = Math.abs(relX * runway.right[0] + relZ * runway.right[2]);
  const inRunway = Math.abs(along) < runway.length * 0.56 && across < runway.width * 0.8;
  const centerlinePct = Math.round(clamp(100 - (across / (runway.width * 0.5)) * 45, 45, 100));
  const flareScore = Math.max(0, 100 - Math.abs(pitchDeg - 6.0) * 10);
  const sinkScore = Math.max(0, 100 - Math.max(0, sinkFpm - 110) * 0.22);
  const total = (centerlinePct + flareScore + sinkScore + Math.max(0, 100 - bankDeg * 8)) * 0.25;
  const grade = !inRunway ? 'C' : total >= 88 ? 'S' : total >= 74 ? 'A' : 'B';
  return { grade, inRunway, flareDeg: Number(pitchDeg.toFixed(1)), sinkFpm: Math.round(sinkFpm), centerlinePct, bankDeg: Number(bankDeg.toFixed(1)) };
}
