function islandBlob(x, z, cx, cz, rx, rz, peak, ridgeFreq = 0.03) {
  const dx = (x - cx) / rx, dz = (z - cz) / rz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= 1.55) return -18;
  const falloff = Math.exp(-d2 * 2.15);
  const ridge = Math.sin(x * ridgeFreq + z * 0.021) * 0.14 + Math.cos(z * ridgeFreq * 1.3 - x * 0.017) * 0.11;
  return peak * falloff * (1 + ridge) - 8;
}

export function sampleTerrainHeight(x, z) {
  let h = -18;
  h = Math.max(
    h,
    islandBlob(x, z, -325, -830, 215, 170, 94, 0.025),
    islandBlob(x, z, -245, -670, 56, 48, 38, 0.052),
    islandBlob(x, z, -205, -792, 84, 68, 18, 0.01),
    islandBlob(x, z, -188, -545, 58, 54, 34, 0.045),
    islandBlob(x, z, -225, -575, 48, 44, 24, 0.05),
    islandBlob(x, z, 115, -330, 46, 44, 62, 0.058),
    islandBlob(x, z, 235, -380, 50, 46, 66, 0.054),
    islandBlob(x, z, 375, -620, 210, 190, 108, 0.028),
    islandBlob(x, z, 285, -510, 112, 100, 54, 0.034),
    islandBlob(x, z, 255, -565, 58, 50, 44, 0.055),
    islandBlob(x, z, -295, 185, 138, 120, 66, 0.035),
    islandBlob(x, z, 335, -105, 104, 92, 62, 0.045),
    islandBlob(x, z, -45, -1180, 160, 125, 76, 0.03)
  );
  const quayDist = Math.hypot((x + 190) / 48, (z + 792) / 42);
  if (quayDist < 1.0 && h > 2) h = Math.min(h, 4.2 + quayDist * 7.5);
  return h;
}

export function getSeaArchPortal() {
  return { center: [175, 30, -355], halfWidth: 52, crownClearance: 50, crownTop: 64, yaw: -0.35 };
}

export function getHarborRunway() {
  return {
    center: [25, 0, -820],
    dir: [-0.1736, 0, -0.9848],
    right: [0.9848, 0, -0.1736],
    length: 640,
    width: 64,
    headingDeg: 350,
    papiOrigin: [-42, 4.5, -1120],
  };
}

export function getWildfireSite() {
  return { center: [345, sampleTerrainHeight(345, -595), -595], radius: 58 };
}

export function getThermals() {
  return [
    { pos: [-110, 0, -455], radius: 42, lift: 7.5 },
    { pos: [145, 0, -395], radius: 42, lift: 7.5 },
    { pos: [215, 0, -685], radius: 45, lift: 8.2 },
    { pos: [-175, 0, -120], radius: 40, lift: 7.0 },
  ];
}

export function getWorldLandmarks() {
  return {
    lighthouse: [-188, sampleTerrainHeight(-188, -545), -545],
    harborQuay: [-172, 2.4, -792],
    mooredAircraftPos: [-86, 1.55, -752],
  };
}

export function getSailboats() {
  return [
    { pos: [-82, 0, -430], yaw: 0.42, scale: 1.15 },
    { pos: [42, 0, -475], yaw: -0.52, scale: 1.10 },
    { pos: [148, 0, -515], yaw: -0.70, scale: 1.05 },
    { pos: [-96, 0, -610], yaw: 0.22, scale: 1.20 },
    { pos: [-128, 0, -692], yaw: 0.48, scale: 0.95 },
    { pos: [-48, 0, -798], yaw: -0.35, scale: 1.10 },
    { pos: [110, 0, -830], yaw: 1.15, scale: 1.05 },
    { pos: [-22, 0, -960], yaw: -0.25, scale: 1.15 },
    { pos: [195, 0, -390], yaw: 0.85, scale: 0.95 },
    { pos: [-145, 0, -455], yaw: -0.20, scale: 1.05 },
  ];
}

export function getCoastlineContours() {
  return [
    [[-460, -930], [-310, -965], [-195, -900], [-145, -790], [-185, -695], [-150, -545], [-210, -510], [-255, -640], [-365, -720], [-470, -830]],
    [[210, -720], [340, -785], [495, -745], [535, -610], [450, -470], [310, -445], [225, -525], [195, -625]],
    [[80, -365], [142, -370], [154, -305], [90, -295]],
    [[196, -420], [272, -420], [278, -355], [208, -345]],
    [[-390, 120], [-285, 85], [-195, 165], [-235, 275], [-365, 255]],
    [[260, -165], [375, -175], [415, -90], [345, -35], [265, -75]],
    [[-165, -1240], [-35, -1285], [85, -1210], [55, -1105], [-110, -1095]],
  ];
}

export function getPapiColors(aircraftPos, runway) {
  const aimPoint = [runway.center[0] + runway.dir[0] * 60, 0, runway.center[2] + runway.dir[2] * 60];
  const horizDist = Math.max(40, Math.hypot(aircraftPos[0] - aimPoint[0], aircraftPos[2] - aimPoint[2]));
  const glideAngleDeg = (Math.atan2(Math.max(0.5, aircraftPos[1]), horizDist) * 180) / Math.PI;
  return [3.4, 4.1, 4.9, 5.6].map((t) => (glideAngleDeg > t ? 'white' : 'red'));
}

export function checkTerrainAndArchCollision(pos) {
  const groundH = sampleTerrainHeight(pos[0], pos[2]);
  if (pos[1] < groundH + 1.4 && groundH > 1.2) {
    return { hit: true, reason: 'Terrain impact with coastal ridge' };
  }
  const arch = getSeaArchPortal();
  const dx = pos[0] - arch.center[0], dz = pos[2] - arch.center[2];
  const cy = Math.cos(-arch.yaw), sy = Math.sin(-arch.yaw);
  const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
  if (Math.abs(lz) < 15) {
    const ax = Math.abs(lx);
    if (ax < 54 && pos[1] > 48 && pos[1] < 68) return { hit: true, reason: 'Struck Arco di Solare limestone span' };
    if (ax >= 54 && ax < 94 && pos[1] < 66) return { hit: true, reason: 'Clipped Sea Arch limestone buttress' };
  }
  return { hit: false, reason: '' };
}

export function getMissionRings() {
  return [
    { pos: [188, 34, -200], dir: [-0.28, 0.02, -0.96], radius: 22 },
    { pos: [175, 31, -355], dir: [-0.34, 0.02, -0.94], radius: 22 },
    { pos: [65, 42, -345], dir: [-0.72, 0.02, -0.69], radius: 21 },
    { pos: [-42, 44, -365], dir: [0.16, -0.04, -0.986], radius: 21 },
    { pos: [-6, 36, -545], dir: [0.20, -0.04, -0.979], radius: 21 },
    { pos: [34, 28, -735], dir: [0.06, -0.04, -0.997], radius: 21 },
    { pos: [26, 20, -920], dir: [-0.08, -0.04, -0.996], radius: 21 },
    { pos: [20, 18, -1085], dir: [-0.17, -0.04, 0.985], radius: 22 },
  ];
}
