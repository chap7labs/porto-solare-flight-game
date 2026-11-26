import { MISSIONS, UPGRADES } from './config.js';
import { getHarborRunway, getMissionRings, getWildfireSite } from './world.js';

export function createMissionDirector() {
  return {
    activeMissionId: 'ring-run',
    credits: 860,
    upgrades: { 'radial-turbo': 1, 'reinforced-floats': 0, 'pressurized-tank': 0 },
    rings: getMissionRings().map((r, idx) => ({ ...r, index: idx + 1, cleared: false })),
    currentRingIndex: 0,
    combo: 1,
    timerSec: 180,
    elapsedSec: 0,
    wildfireContainment: 28,
    dropActiveTimer: 0,
    missionComplete: false,
    statusBanner: 'THREAD ARCO DI SOLARE RINGS',
    flightLog: [
      {
        mission: 'Sea-Arch Express',
        grade: 'S',
        flareDeg: 6.2,
        sinkFpm: 110,
        centerlinePct: 98,
        fuelLeft: 64,
        score: 4920,
        timeStr: '01:36',
        note: 'Textbook +6.2° glassy-water flare along buoy centerline.',
        rewardCr: 480,
      },
      {
        mission: 'Monte Pino Wildfire',
        grade: 'A',
        flareDeg: 5.1,
        sinkFpm: 155,
        centerlinePct: 91,
        fuelLeft: 58,
        score: 4240,
        timeStr: '02:08',
        note: 'Clean water-scoop run with swift ridge containment.',
        rewardCr: 540,
      },
    ],
  };
}

export function startMission(dir, missionId) {
  const spec = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
  dir.activeMissionId = spec.id;
  dir.rings = getMissionRings().map((r, idx) => ({ ...r, index: idx + 1, cleared: false }));
  dir.currentRingIndex = 0;
  dir.combo = 1;
  dir.timerSec = spec.timeLimit;
  dir.elapsedSec = 0;
  dir.wildfireContainment = missionId === 'wildfire-drop' ? 22 : 100;
  dir.dropActiveTimer = 0;
  dir.missionComplete = false;
  if (spec.id === 'ring-run') dir.statusBanner = 'FLY THROUGH SEA-ARCH RINGS';
  else if (spec.id === 'wildfire-drop') dir.statusBanner = 'SCOOP SEAWATER & DROP ON MONTE PINO';
  else if (spec.id === 'harbor-mail') dir.statusBanner = 'DELIVER QUAY MAIL TO HARBOR BUOY';
  else dir.statusBanner = 'FLY PAPI GLIDE SLOPE TO BUOY RUNWAY';
}

export function triggerWaterDrop(dir, ac, dt) {
  if (ac.onWater || ac.waterTank <= 0) {
    ac.dropping = false;
    return false;
  }
  ac.dropping = true;
  dir.dropActiveTimer = 0.25;
  ac.waterTank = Math.max(0, ac.waterTank - dt * 32);

  const fire = getWildfireSite();
  const horizDist = Math.hypot(ac.pos[0] - fire.center[0], ac.pos[2] - fire.center[2]);
  if (horizDist < fire.radius + 55 && ac.pos[1] < fire.center[1] + 95) {
    dir.wildfireContainment = Math.min(100, dir.wildfireContainment + dt * 42);
    dir.statusBanner = `WATER DROP ON TARGET • ${Math.round(dir.wildfireContainment)}%`;
    return true;
  }
  return false;
}

export function advanceMissionObjectives(dir, ac, input, dt) {
  if (dir.missionComplete || ac.crashed) return { event: null };
  dir.elapsedSec += dt;
  dir.timerSec = Math.max(0, dir.timerSec - dt);
  if (dir.dropActiveTimer > 0) dir.dropActiveTimer = Math.max(0, dir.dropActiveTimer - dt);

  let event = null;
  if (input.action && !ac.onWater && ac.waterTank > 0) {
    triggerWaterDrop(dir, ac, dt);
  } else {
    ac.dropping = false;
  }

  if (dir.activeMissionId === 'ring-run') {
    const ring = dir.rings[dir.currentRingIndex];
    if (ring) {
      const dist = Math.hypot(ac.pos[0] - ring.pos[0], ac.pos[1] - ring.pos[1], ac.pos[2] - ring.pos[2]);
      if (dist <= ring.radius + 5) {
        ring.cleared = true;
        dir.currentRingIndex++;
        dir.combo = Math.min(5, dir.combo + 1);
        event = 'ring';
        dir.statusBanner =
          dir.currentRingIndex >= dir.rings.length
            ? 'ALL RINGS CLEARED • LAND AT BUOYS'
            : `GATE ${dir.currentRingIndex} OF ${dir.rings.length} • x${dir.combo} COMBO`;
      }
    }
  }

  if (ac.landed && ac.lastLandingGrade) {
    const readyToFinish =
      (dir.activeMissionId === 'ring-run' && dir.currentRingIndex >= 3) ||
      (dir.activeMissionId === 'wildfire-drop' && dir.wildfireContainment >= 85) ||
      dir.activeMissionId === 'storm-mail' ||
      dir.activeMissionId === 'harbor-mail';

    if (readyToFinish) {
      dir.missionComplete = true;
      const spec = MISSIONS.find((m) => m.id === dir.activeMissionId) || MISSIONS[0];
      const gradeBonus = ac.lastLandingGrade.grade === 'S' ? 120 : ac.lastLandingGrade.grade === 'A' ? 60 : 0;
      const rewardCr = spec.rewardCr + gradeBonus + dir.combo * 20;
      const sec = Math.round(dir.elapsedSec);
      const timeStr = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      dir.credits += rewardCr;
      dir.flightLog.unshift({
        mission: spec.title,
        grade: ac.lastLandingGrade.grade,
        flareDeg: ac.lastLandingGrade.flareDeg,
        sinkFpm: ac.lastLandingGrade.sinkFpm,
        centerlinePct: ac.lastLandingGrade.centerlinePct,
        fuelLeft: Math.round(ac.fuel),
        score: Math.round(3600 + rewardCr * 2 + ac.lastLandingGrade.centerlinePct * 6),
        timeStr,
        note: `Touchdown at +${ac.lastLandingGrade.flareDeg.toFixed(1)}° flare on buoy centerline.`,
        rewardCr,
      });
      event = 'landed';
    }
  }

  return { event };
}

export function getActiveWaypoint(dir) {
  if (dir.activeMissionId === 'ring-run') {
    const nextRing = dir.rings[dir.currentRingIndex];
    if (nextRing) return { pos: nextRing.pos, label: 'NEXT RING' };
  }
  if (dir.activeMissionId === 'wildfire-drop' && dir.wildfireContainment < 95) {
    const fire = getWildfireSite();
    return { pos: [fire.center[0], fire.center[1] + 28, fire.center[2]], label: 'WILDFIRE' };
  }
  const runway = getHarborRunway();
  return { pos: [runway.center[0], 14, runway.center[2]], label: 'BUOY RWY' };
}

export function purchaseUpgrade(dir, upgradeId) {
  const spec = UPGRADES.find((u) => u.id === upgradeId);
  if (!spec) return false;
  const lvl = dir.upgrades[upgradeId] || 0;
  if (lvl >= spec.maxLevel) return false;
  const price = spec.cost + lvl * 180;
  if (dir.credits < price) return false;
  dir.credits -= price;
  dir.upgrades[upgradeId] = lvl + 1;
  return true;
}
