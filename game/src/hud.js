import { clamp } from './math3d.js';
import { getActiveWaypoint } from './missions.js';
import { getCoastlineContours, getHarborRunway, getPapiColors, getSailboats, getWildfireSite } from './world.js';

function box(ctx, x, y, w, h, r, fill, stroke, lw = 1.2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function txt(ctx, s, x, y, fill, font, align = 'left') {
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.font = font;
  ctx.fillText(s, x, y);
}

function poly(ctx, pts, fill, stroke, lw = 2) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawBrassBezel(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.arc(cx + 2, cy + 4, r + 1.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fill();

  const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.18, cx, cy, r);
  grad.addColorStop(0, '#F2CB78');
  grad.addColorStop(0.65, '#9A7028');
  grad.addColorStop(1, '#3D2B0D');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.fillStyle = '#0D141D';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 5.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 224, 155, 0.24)';
  ctx.lineWidth = 1.0;
  ctx.stroke();
}

function drawArtificialHorizon(ctx, cx, cy, r, pitchRad, rollRad) {
  drawBrassBezel(ctx, cx, cy, r);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 5.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-rollRad);
  ctx.translate(0, clamp(pitchRad * 78, -r * 0.7, r * 0.7));

  ctx.fillStyle = '#2B72AA';
  ctx.fillRect(-r * 1.6, -r * 1.8, r * 3.2, r * 1.8);
  ctx.fillStyle = '#8F582D';
  ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.8);

  ctx.strokeStyle = '#FFF6E2';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();

  ctx.lineWidth = 1.3;
  for (const deg of [-20, -10, 10, 20]) {
    const py = -deg * 1.35, hw = Math.abs(deg) === 10 ? 17 : 10;
    ctx.beginPath();
    ctx.moveTo(-hw, py);
    ctx.lineTo(hw, py);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#FF9C38';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 6, cy); ctx.lineTo(cx, cy + 5.5); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx + 20, cy);
  ctx.stroke();
}

function drawAnalogGauge(ctx, cx, cy, r, label, valueText, unit, frac, accent = '#F5BA54') {
  drawBrassBezel(ctx, cx, cy, r);
  const startAng = Math.PI * 0.75, endAng = Math.PI * 2.25;
  const valAng = startAng + clamp(frac, 0, 1) * (endAng - startAng);

  ctx.strokeStyle = 'rgba(255, 248, 232, 0.82)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 8; i++) {
    const a = startAng + (i / 8) * (endAng - startAng), inner = i % 2 === 0 ? r - 15 : r - 11;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 5.5), cy + Math.sin(a) * (r - 5.5));
    ctx.stroke();
  }

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(valAng) * (r - 13), cy + Math.sin(valAng) * (r - 13));
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = '#E3B962';
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 242, 215, 0.14)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, Math.PI * 1.12, Math.PI * 1.56);
  ctx.stroke();

  txt(ctx, label, cx, cy - r * 0.34, '#CFD9E6', '800 10px monospace', 'center');
  txt(ctx, valueText, cx, cy + r * 0.44, '#FFFFFF', '800 19px monospace', 'center');
  txt(ctx, unit, cx, cy + r * 0.68, '#F5CA74', '800 10px monospace', 'center');
}

function drawCompassTape(ctx, width, headingDeg, mission) {
  const tapeW = 350, x0 = (width - tapeW) * 0.5, y0 = 14;
  box(ctx, x0, y0, tapeW, 38, 6, 'rgba(13, 20, 30, 0.84)', 'rgba(217, 164, 65, 0.54)', 1.2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 + 8, y0, tapeW - 16, 38);
  ctx.clip();
  const center = x0 + tapeW * 0.5, dirs = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = (Math.round(headingDeg / 5) * 5 + d + 360) % 360;
    const diff = ((deg - headingDeg + 540) % 360) - 180;
    const px = center + diff * 3.2, major = deg % 15 === 0;
    ctx.strokeStyle = major ? 'rgba(247,241,227,0.75)' : 'rgba(247,241,227,0.3)';
    ctx.beginPath();
    ctx.moveTo(px, y0 + 28);
    ctx.lineTo(px, y0 + (major ? 18 : 23));
    ctx.stroke();
    if (major) txt(ctx, dirs[deg] || String(deg).padStart(3, '0'), px, y0 + 14, dirs[deg] ? '#F5BA54' : '#DCE4EE', '700 11px monospace', 'center');
  }
  ctx.restore();

  box(ctx, center - 30, y0 + 30, 60, 22, 4, '#182230', '#F5BA54', 1.5);
  txt(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, center, y0 + 45, '#FFF8EB', '800 13px monospace', 'center');

  const ribW = 286, rx = width - ribW - 18;
  box(ctx, rx, y0, ribW, 48, 6, 'rgba(13, 20, 30, 0.85)', 'rgba(217, 164, 65, 0.52)', 1.2);
  const mm = String(Math.floor(mission.timerSec / 60)).padStart(2, '0');
  const ss = String(Math.floor(mission.timerSec % 60)).padStart(2, '0');
  txt(ctx, mission.activeMissionId.toUpperCase(), rx + 12, y0 + 18, '#F5BA54', '800 12px monospace', 'left');
  txt(ctx, `${mm} : ${ss}`, rx + ribW - 12, y0 + 18, '#FFE099', '800 12px monospace', 'right');
  txt(ctx, mission.statusBanner.slice(0, 34), rx + 12, y0 + 38, '#F7F1E3', '700 12px monospace', 'left');
}

function drawVerticalTape(ctx, x, y, w, h, label, unit, value, stepVal, pxPerUnit, subText, alignRight) {
  box(ctx, x, y, w, h, 6, 'rgba(11, 18, 28, 0.72)', 'rgba(217, 164, 65, 0.42)', 1.2);
  txt(ctx, `${label} ${unit}`, x + w * 0.5, y + 14, '#F5BA54', '800 10px monospace', 'center');

  const midY = y + h * 0.52;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 20, w - 4, h - 42);
  ctx.clip();
  const baseTick = Math.floor(value / stepVal) * stepVal;
  for (let off = -4; off <= 4; off++) {
    const v = baseTick + off * stepVal;
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    if (ty < y + 27 || ty > y + h - 25) continue;
    ctx.strokeStyle = 'rgba(247, 241, 227, 0.70)';
    ctx.beginPath();
    ctx.moveTo(alignRight ? x + 4 : x + w - 14, ty);
    ctx.lineTo(alignRight ? x + 14 : x + w - 4, ty);
    ctx.stroke();
    txt(ctx, String(v), alignRight ? x + w - 8 : x + 8, ty + 4, '#F3F7FC', '700 11px monospace', alignRight ? 'right' : 'left');
  }
  ctx.restore();

  box(ctx, x, midY - 13, w, 26, 4, '#15202E', '#F5BA54', 1.6);
  txt(ctx, String(Math.round(value)), x + w * 0.5, midY + 5, '#FFF8EB', '800 15px monospace', 'center');
  txt(ctx, subText, x + w * 0.5, y + h - 8, '#A8B6C8', '700 10px monospace', 'center');
}

function drawNauticalChart(ctx, x, y, size, ac, mission) {
  box(ctx, x, y, size, size, 8, 'rgba(10, 22, 36, 0.90)', 'rgba(217, 164, 65, 0.65)', 1.6);
  const mapPt = (wx, wz) => [x + ((wx + 600) / 1200) * size, y + 22 + ((wz + 1280) / 1520) * (size - 26)];

  const cx = x + size * 0.5, cy = y + 22 + (size - 26) * 0.5;
  ctx.strokeStyle = 'rgba(92, 166, 204, 0.18)';
  ctx.lineWidth = 1;
  for (const r of [24, 46, 66]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }

  ctx.fillStyle = 'rgba(84, 128, 76, 0.65)';
  ctx.strokeStyle = '#C9B483';
  ctx.lineWidth = 1.2;
  for (const contour of getCoastlineContours()) {
    ctx.beginPath();
    contour.forEach(([wx, wz], idx) => { const [px, py] = mapPt(wx, wz); idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const rwy = getHarborRunway(), [rx, ry] = mapPt(rwy.center[0], rwy.center[2]);
  ctx.strokeStyle = '#3CE5DF';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(rx - 4, ry + 18); ctx.lineTo(rx + 4, ry - 18); ctx.stroke();

  ctx.fillStyle = 'rgba(255, 246, 224, 0.72)';
  for (const sb of getSailboats()) { const [sx, sy] = mapPt(sb.pos[0], sb.pos[2]); ctx.fillRect(sx - 1, sy - 1, 2.2, 2.2); }

  if (mission.wildfireContainment < 99) {
    const wf = getWildfireSite(), [fx, fy] = mapPt(wf.center[0], wf.center[2]);
    ctx.beginPath(); ctx.arc(fx, fy, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#FF6A2B'; ctx.fill();
  }

  if (mission.activeMissionId === 'ring-run') {
    ctx.strokeStyle = 'rgba(245, 186, 84, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    mission.rings.forEach((rg, idx) => { const [px, py] = mapPt(rg.pos[0], rg.pos[2]); idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); });
    ctx.stroke();
    mission.rings.forEach((rg, idx) => {
      const [px, py] = mapPt(rg.pos[0], rg.pos[2]);
      ctx.beginPath(); ctx.arc(px, py, idx === mission.currentRingIndex ? 3.2 : 2.0, 0, Math.PI * 2);
      ctx.fillStyle = idx === mission.currentRingIndex ? '#FFE066' : '#F5BA54'; ctx.fill();
    });
  }

  const [ax, ay] = mapPt(ac.pos[0], ac.pos[2]);
  ctx.save();
  ctx.translate(clamp(ax, x + 10, x + size - 10), clamp(ay, y + 10, y + size - 10));
  ctx.rotate((ac.headingDeg * Math.PI) / 180);
  poly(ctx, [[0, -7], [5, 6], [0, 3], [-5, 6]], '#FF4D36', null, 0);
  ctx.restore();

  ctx.fillStyle = 'rgba(8, 16, 28, 0.98)';
  ctx.fillRect(x + 2, y + 2, size - 4, 20);
  ctx.strokeStyle = 'rgba(217, 164, 65, 0.45)';
  ctx.beginPath(); ctx.moveTo(x + 2, y + 22); ctx.lineTo(x + size - 2, y + 22); ctx.stroke();
  txt(ctx, 'NAV RADAR', x + size * 0.5, y + 16, '#F5CA74', '900 11px monospace', 'center');
}

function drawSystemsPanel(ctx, x, y, w, h, ac, weather) {
  box(ctx, x, y, w, h, 8, 'rgba(13, 20, 30, 0.84)', 'rgba(217, 164, 65, 0.5)', 1.3);
  const bars = [
    ['THR', ac.throttle, '#F5BA54', `${Math.round(ac.throttle * 100)}%`],
    ['FUEL', ac.fuel / 100, '#5AD17A', `${Math.round(ac.fuel)}%`],
    ['HULL', ac.hull / ac.hullMax, ac.hull < 40 ? '#FF5247' : '#65C4FF', `${Math.round(ac.hull)}%`],
    ['TANK', ac.waterTank / ac.waterTankMax, '#3AE6D4', `${Math.round((ac.waterTank / ac.waterTankMax) * 100)}%`],
  ];
  bars.forEach(([label, frac, col, val], i) => {
    const by = y + 13 + i * 24;
    txt(ctx, label, x + 10, by + 10, '#B8C4D4', '700 11px monospace', 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 52, by + 1, w - 102, 10);
    ctx.fillStyle = col;
    ctx.fillRect(x + 52, by + 1, (w - 102) * clamp(frac, 0, 1), 10);
    txt(ctx, val, x + w - 10, by + 10, '#FFF8EB', '700 11px monospace', 'right');
  });
  txt(ctx, ac.flapsDeg < 1 ? 'FLAPS UP' : `FLAPS ${Math.round(ac.flapsDeg)}°`, x + 10, y + h - 11, '#F5BA54', '800 11px monospace', 'left');
  txt(ctx, `${weather.stormMix > 0.4 ? 'XWIND' : 'WIND'} ${Math.round(weather.windSpeedKts)} KT`, x + w - 10, y + h - 11, weather.stormMix > 0.4 ? '#FF8F5A' : '#9FD8F2', '800 11px monospace', 'right');
}

function drawRadioStrip(ctx, width, height, mission, weather) {
  let msg = 'RADIO 118.4  |  PORTO SOLARE TWR  |  Savoia-24, cleared Porto Solare bay run - wind 085 at 8 kt';
  if (mission.activeMissionId === 'wildfire-drop') {
    msg = `RADIO 122.8  |  MONTE PINO FIRE  |  Savoia-24, water drop on target - ${Math.round(mission.wildfireContainment)}% contained`;
  } else if (weather.stormMix > 0.4) {
    msg = 'RADIO 118.4  |  PORTO SOLARE TWR  |  Cleared buoy RWY 35 - XWIND 18 kt, PAPI active';
  }
  const w = 540, x = (width - w) * 0.5, y = height - 38;
  box(ctx, x, y, w, 24, 5, 'rgba(11, 18, 28, 0.80)', 'rgba(217, 164, 65, 0.42)', 1.1);
  txt(ctx, msg, width * 0.5, y + 16, '#E8BE6E', '700 11px monospace', 'center');
}

function drawCockpitPanel(ctx, width, height, ac, weather, mission) {
  const cx = width * 0.5;

  // 1. Curved Biplane Upper Wing Underside (Top ~12-14%, center corridor clear) & X-Bracing Rigging
  const wingGrad = ctx.createLinearGradient(0, 0, 0, 96);
  wingGrad.addColorStop(0, '#9E1D15');
  wingGrad.addColorStop(0.65, '#72130E');
  wingGrad.addColorStop(1, '#4C0D0A');
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(width, 0); ctx.lineTo(width, 92);
  ctx.quadraticCurveTo(width * 0.78, 56, cx, 42);
  ctx.quadraticCurveTo(width * 0.22, 56, 0, 92);
  ctx.closePath();
  ctx.fillStyle = wingGrad;
  ctx.fill();
  poly(ctx, [[0, 0], [110, 0], [82, 76], [0, 92]], '#EAE0CA', '#C8983E', 1.4);
  poly(ctx, [[width, 0], [width - 110, 0], [width - 82, 76], [width, 92]], '#EAE0CA', '#C8983E', 1.4);
  ctx.strokeStyle = 'rgba(255, 224, 155, 0.22)';
  ctx.lineWidth = 1.3;
  for (let rx = 120; rx <= width - 120; rx += 65) {
    const edgeY = 42 + Math.pow(Math.abs(rx - cx) / cx, 1.35) * 44;
    ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx, edgeY); ctx.stroke();
  }
  ctx.strokeStyle = '#DFAA46';
  ctx.lineWidth = 2.0;
  ctx.beginPath(); ctx.moveTo(0, 92); ctx.quadraticCurveTo(width * 0.22, 56, cx, 42); ctx.quadraticCurveTo(width * 0.78, 56, width, 92); ctx.stroke();

  // Recessed 3D inner header rim depth beneath upper wing curve
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.78)';
  ctx.lineWidth = 7.0;
  ctx.beginPath(); ctx.moveTo(0, 96); ctx.quadraticCurveTo(width * 0.22, 60, cx, 46); ctx.quadraticCurveTo(width * 0.78, 60, width, 96); ctx.stroke();
  ctx.strokeStyle = 'rgba(223, 170, 70, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(0, 100); ctx.quadraticCurveTo(width * 0.22, 64, cx, 50); ctx.quadraticCurveTo(width * 0.78, 64, width, 100); ctx.stroke();

  // Outer X-bracing rigging wires crossing outer quadrants cleanly (center unobstructed)
  for (const [x0, y0, x1, y1] of [
    [22, 86, 224, 495], [224, 52, 22, 505],
    [width - 22, 86, width - 224, 495], [width - 224, 52, width - 22, 505],
  ]) {
    ctx.strokeStyle = '#2B313B'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 212, 146, 0.35)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(x0 + 1, y0); ctx.lineTo(x1 + 1, y1); ctx.stroke();
  }

  // 2. Dual-Face 3D Angled Mahogany & Brass Cabane Struts
  for (const side of [-1, 1]) {
    const topX = cx + side * 412, botX = cx + side * 504;
    poly(ctx, [[topX - side * 12, 46], [topX, 46], [botX, 520], [botX - side * 16, 520]], '#1F1109', null, 0);
    poly(ctx, [[topX - 10, 44], [topX + 10, 44], [botX + 14, 520], [botX - 14, 520]], '#4A2614', '#C5933B', 1.8);
    ctx.strokeStyle = 'rgba(255, 226, 165, 0.42)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(topX - side * 5, 46); ctx.lineTo(botX - side * 6, 516); ctx.stroke();
  }

  // 3. Vintage Brass Ring Reflector Gunsight
  const retX = cx, retY = 408;
  ctx.strokeStyle = '#B88934'; ctx.lineWidth = 3.0;
  ctx.beginPath(); ctx.arc(retX, retY, 21, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(retX - 8, retY + 21); ctx.lineTo(retX - 13, 492);
  ctx.moveTo(retX + 8, retY + 21); ctx.lineTo(retX + 13, 492); ctx.stroke();
  ctx.strokeStyle = 'rgba(118, 245, 205, 0.80)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(retX, retY, 14, 0, Math.PI * 2);
  ctx.moveTo(retX - 19, retY); ctx.lineTo(retX - 6, retY);
  ctx.moveTo(retX + 6, retY); ctx.lineTo(retX + 19, retY);
  ctx.moveTo(retX, retY - 17); ctx.lineTo(retX, retY - 6); ctx.stroke();

  // 4. Enclosed 3D Perspective Cockpit Sidewalls & Foreshortened Mechanical Consoles
  const wallGradL = ctx.createLinearGradient(0, 444, 248, 720);
  wallGradL.addColorStop(0, '#5E331A'); wallGradL.addColorStop(0.35, '#2A150B'); wallGradL.addColorStop(1, '#0B0E14');
  poly(ctx, [[0, 444], [176, 496], [256, 496], [250, 720], [0, 720]], wallGradL, '#A67A2E', 1.8);
  poly(ctx, [[0, 444], [176, 496], [176, 512], [0, 464]], '#6A381D', '#DFB158', 1.4);
  ctx.strokeStyle = 'rgba(232, 190, 110, 0.28)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(0, 488); ctx.lineTo(246, 536); ctx.moveTo(0, 690); ctx.lineTo(246, 706); ctx.stroke();

  // 3D Left Throttle & Water-Drop Quadrant (top plate + inner thickness cheek + cast shadow)
  poly(ctx, [[38, 544], [224, 558], [244, 694], [28, 678]], 'rgba(0, 0, 0, 0.56)', null, 0);
  poly(ctx, [[204, 548], [218, 558], [238, 688], [224, 678]], '#0B0E14', '#8A6322', 1.2);
  const quadGradL = ctx.createLinearGradient(20, 536, 224, 678);
  quadGradL.addColorStop(0, '#222A36'); quadGradL.addColorStop(1, '#11161E');
  poly(ctx, [[32, 536], [204, 548], [224, 678], [20, 666]], quadGradL, '#D6A448', 1.6);
  for (const [xTop, xBot, lbl, pct, c1, c2, activePip] of [
    [86, 106, 'THR', ac.throttle, '#4A5464', '#1A1F28', false],
    [148, 166, 'DROP', 0.88, '#F24D3C', '#9E1A12', ac.dropping],
  ]) {
    poly(ctx, [[xTop - 6, 554], [xTop + 6, 554], [xBot + 7, 646], [xBot - 7, 646]], '#06090D', '#75561F', 1.0);
    ctx.strokeStyle = 'rgba(245, 202, 116, 0.5)'; ctx.lineWidth = 1;
    for (let n = 0; n < 5; n++) {
      const f = n / 4, nx = xTop + (xBot - xTop) * f, ny = 562 + f * 76;
      ctx.beginPath(); ctx.moveTo(nx - 12, ny); ctx.lineTo(nx - 7, ny); ctx.stroke();
    }
    const px = xBot + (xTop - xBot) * pct, py = 640 - pct * 78;
    ctx.strokeStyle = 'rgba(0,0,0,0.58)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(xBot + 5, 643); ctx.lineTo(px + 6, py + 5); ctx.stroke();
    ctx.strokeStyle = '#DFB158'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(xBot, 640); ctx.lineTo(px, py); ctx.stroke();
    const gGrad = ctx.createLinearGradient(0, py - 9, 0, py + 9);
    gGrad.addColorStop(0, c1); gGrad.addColorStop(1, c2);
    box(ctx, px - 18, py - 9, 36, 18, 5, gGrad, '#F1CA78', 1.4);
    ctx.fillStyle = '#E5BA64';
    ctx.beginPath(); ctx.arc(px - 18, py, 3.8, 0, Math.PI * 2); ctx.arc(px + 18, py, 3.8, 0, Math.PI * 2); ctx.fill();
    if (activePip) {
      ctx.fillStyle = '#3CE5DF'; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    txt(ctx, lbl, xBot + 2, 663, '#F5CA74', '800 10px monospace', 'center');
  }

  // Enclosed 3D Right Cockpit Sidewall & Foreshortened Trim/Flap/Switch Console
  const wallGradR = ctx.createLinearGradient(width, 444, width - 248, 720);
  wallGradR.addColorStop(0, '#5E331A'); wallGradR.addColorStop(0.35, '#2A150B'); wallGradR.addColorStop(1, '#0B0E14');
  poly(ctx, [[width, 444], [width - 176, 496], [width - 256, 496], [width - 250, 720], [width, 720]], wallGradR, '#A67A2E', 1.8);
  poly(ctx, [[width, 444], [width - 176, 496], [width - 176, 512], [width, 464]], '#6A381D', '#DFB158', 1.4);
  ctx.strokeStyle = 'rgba(232, 190, 110, 0.28)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(width, 488); ctx.lineTo(width - 246, 536); ctx.moveTo(width, 690); ctx.lineTo(width - 246, 706); ctx.stroke();

  poly(ctx, [[width - 38, 544], [width - 224, 558], [width - 244, 694], [width - 28, 678]], 'rgba(0, 0, 0, 0.56)', null, 0);
  poly(ctx, [[width - 204, 548], [width - 218, 558], [width - 238, 688], [width - 224, 678]], '#0B0E14', '#8A6322', 1.2);
  const quadGradR = ctx.createLinearGradient(width - 20, 536, width - 224, 678);
  quadGradR.addColorStop(0, '#222A36'); quadGradR.addColorStop(1, '#11161E');
  poly(ctx, [[width - 32, 536], [width - 204, 548], [width - 224, 678], [width - 20, 666]], quadGradR, '#D6A448', 1.6);

  const wx = width - 166, wy = 602;
  ctx.fillStyle = '#06090D'; ctx.fillRect(wx - 16, wy - 42, 32, 84);
  ctx.fillStyle = '#2B180D'; ctx.beginPath(); ctx.ellipse(wx - 4, wy + 2, 13, 38, -0.06, 0, Math.PI * 2); ctx.fill();
  const wGrad = ctx.createLinearGradient(wx - 11, wy - 38, wx + 13, wy + 38);
  wGrad.addColorStop(0, '#D4A144'); wGrad.addColorStop(0.5, '#7A541C'); wGrad.addColorStop(1, '#3D270C');
  ctx.fillStyle = wGrad; ctx.strokeStyle = '#F2C974'; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.ellipse(wx + 2, wy, 12, 38, -0.06, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 226, 150, 0.55)'; ctx.lineWidth = 1.1;
  for (let sy = -28; sy <= 28; sy += 9) { ctx.beginPath(); ctx.moveTo(wx - 7, wy + sy); ctx.lineTo(wx + 11, wy + sy); ctx.stroke(); }

  for (let sw = 0; sw < 3; sw++) {
    const sx = width - 118 + sw * 26, sy = 578 + sw * 2;
    ctx.fillStyle = sw === 1 ? '#3CE5DF' : '#F5BA54'; ctx.beginPath(); ctx.arc(sx, sy - 16, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#B88934'; ctx.beginPath(); ctx.arc(sx, sy, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sx + 2, sy + 2); ctx.lineTo(sx + 6, sy + 12); ctx.stroke();
    ctx.strokeStyle = '#E8EEF5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 2, sy - 10); ctx.stroke();
  }
  poly(ctx, [[width - 122, 608], [width - 66, 604], [width - 62, 636], [width - 120, 640]], '#161C24', '#E3B962', 1.3);
  txt(ctx, `FLAP ${Math.round(ac.flapsDeg)}°`, width - 92, 626, '#F5CA74', '800 9px monospace', 'center');
  txt(ctx, 'TRIM', wx, 663, '#F5CA74', '800 10px monospace', 'center');
  txt(ctx, 'SWITCH', width - 94, 663, '#F5CA74', '800 10px monospace', 'center');

  // 5. Centered Curved Tobacco-Leather Glare-Shield, Cast Shadow & Mahogany Instrument Console
  const bayL = 258, bayR = width - 258;
  const dashGrad = ctx.createLinearGradient(0, 484, 0, height);
  dashGrad.addColorStop(0, '#5A2F17'); dashGrad.addColorStop(0.11, '#3D1E0E');
  dashGrad.addColorStop(0.14, '#090C11'); dashGrad.addColorStop(0.26, '#231914'); dashGrad.addColorStop(1, '#0C1118');
  poly(ctx, [[bayL + 16, 496], [cx, 482], [bayR - 16, 496], [bayR + 8, height], [bayL - 8, height]], dashGrad, '#CFA049', 2.4);

  const lipShadow = ctx.createLinearGradient(0, 504, 0, 520);
  lipShadow.addColorStop(0, 'rgba(0, 0, 0, 0.72)'); lipShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lipShadow;
  ctx.fillRect(bayL + 10, 504, bayR - bayL - 20, 16);

  ctx.strokeStyle = 'rgba(232, 190, 110, 0.40)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(bayL + 26, 504); ctx.quadraticCurveTo(cx, 488, bayR - 26, 504); ctx.stroke();
  ctx.setLineDash([]);
  for (const rx of [bayL + 14, bayR - 14]) {
    ctx.fillStyle = '#DFB158'; ctx.beginPath(); ctx.arc(rx, 520, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  const lamps = [
    { label: ac.dropping ? 'DROP ACTIVE' : 'SCOOP READY', on: ac.dropping || ac.scooping, col: '#3CE5DF' },
    { label: `FLAPS ${Math.round(ac.flapsDeg)}°`, on: ac.flapsDeg > 1, col: '#F5BA54' },
    { label: ac.stallWarning ? 'STALL WARN' : 'TRIM OK', on: ac.stallWarning, col: '#FF4B42' },
    { label: `FIRE ${Math.round(mission.wildfireContainment)}%`, on: true, col: '#FF9240' },
  ];
  lamps.forEach((lp, i) => {
    const lx = cx - 224 + i * 114, ly = 516;
    box(ctx, lx, ly, 104, 21, 4, 'rgba(14, 19, 27, 0.94)', lp.on ? lp.col : 'rgba(255,255,255,0.20)', 1.5);
    txt(ctx, lp.label, lx + 52, ly + 14, lp.on ? lp.col : '#7A8699', '800 11px monospace', 'center');
  });

  const dialY = 612;
  drawAnalogGauge(ctx, cx - 294, dialY + 6, 48, 'AIRSPEED', `${Math.round(ac.airspeedKts)}`, 'KTS', ac.airspeedKts / 160);
  for (const [a0, a1, arcCol] of [[1.10, 1.72, '#5AD17A'], [1.74, 2.02, '#F5BA54'], [2.04, 2.22, '#FF4B42']]) {
    ctx.strokeStyle = arcCol; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx - 294, dialY + 6, 41, Math.PI * a0, Math.PI * a1); ctx.stroke();
  }
  drawArtificialHorizon(ctx, cx - 178, dialY, 54, ac.pitch, ac.roll);
  drawAnalogGauge(ctx, cx - 60, dialY, 50, 'ALTITUDE', `${Math.round(ac.altitudeFt)}`, 'FT', ac.altitudeFt / 600, '#72E6C5');
  drawAnalogGauge(ctx, cx + 60, dialY, 50, 'HEADING', `${String(Math.round(ac.headingDeg)).padStart(3, '0')}°`, 'MAG', ac.headingDeg / 360, '#F5BA54');
  drawAnalogGauge(ctx, cx + 178, dialY, 48, 'WATER', `${Math.round((ac.waterTank / ac.waterTankMax) * 100)}%`, 'TANK', ac.waterTank / ac.waterTankMax, '#46E0F5');
  drawAnalogGauge(ctx, cx + 294, dialY + 6, 46, 'FUEL', `${Math.round(ac.fuel)}%`, 'AVGAS', ac.fuel / 100, '#6CE381');

  poly(ctx, [[cx - 12, height], [cx - 9, height - 48], [cx + 9, height - 48], [cx + 12, height]], '#3B2114', '#B88934', 1.6);
  ctx.fillStyle = '#B88934'; ctx.fillRect(cx - 10, height - 38, 20, 5);
  ctx.beginPath(); ctx.arc(cx, height - 52, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#1D222B'; ctx.fill(); ctx.strokeStyle = '#D7A548'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, height - 53, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#DF3628'; ctx.fill();

  if (weather.rainDensity > 0.1) drawRainStreaks(ctx, width, height, weather.time, weather.rainDensity);
}

function drawRainStreaks(ctx, width, height, time, density) {
  ctx.save();
  for (const [count, lw, alpha, sx, sy, dx, dy] of [
    [110, 1.0, 0.20 * density, 260, 560, -14, 24],
    [85, 1.8, 0.46 * density, 540, 1020, -34, 52],
  ]) {
    ctx.strokeStyle = `rgba(196, 222, 250, ${alpha})`;
    ctx.lineWidth = lw;
    for (let i = 0; i < Math.floor(count * density); i++) {
      const rx = ((Math.sin(i * 91.7 + lw) * 43758.5 + time * sx) % width + width) % width;
      const ry = ((Math.cos(i * 47.3 + lw) * 29311.1 + time * sy) % height + height) % height;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + dx, ry + dy); ctx.stroke();
    }
  }
  ctx.restore();
}

export function renderHud(ctx, width, height, state, projectPoint) {
  const { ac, weather, mission, cameraMode } = state;
  ctx.clearRect(0, 0, width, height);

  if (cameraMode === 'dock') {
    box(ctx, 22, 22, 332, 52, 8, 'rgba(13, 20, 30, 0.84)', 'rgba(217, 164, 65, 0.58)', 1.4);
    txt(ctx, 'PORTO SOLARE QUAY  |  SAVOIA S-24', 36, 44, '#F5BA54', '800 12px monospace', 'left');
    txt(ctx, `MOORED BERTH 02  •  HULL ${Math.round(ac.hull)}%  •  FUEL ${Math.round(ac.fuel)}%`, 36, 62, '#F7F1E3', '700 11px monospace', 'left');
    return;
  }

  if (weather.rainDensity > 0.15) drawRainStreaks(ctx, width, height, weather.time, weather.rainDensity);
  if (cameraMode === 'cockpit') drawCockpitPanel(ctx, width, height, ac, weather, mission);

  drawCompassTape(ctx, width, ac.headingDeg, mission);

  const wp = getActiveWaypoint(mission), proj = projectPoint(wp.pos, width, height);
  if (proj.visible) {
    const distM = Math.round(Math.hypot(ac.pos[0] - wp.pos[0], ac.pos[1] - wp.pos[1], ac.pos[2] - wp.pos[2]));
    const bx = clamp(proj.x, 96, width - 96);
    const by = cameraMode === 'cockpit' ? Math.min(clamp(proj.y - 60, 72, height - 260), 392) : clamp(proj.y - 54, 72, height - 220);
    box(ctx, bx - 62, by - 11, 124, 20, 4, 'rgba(13, 20, 30, 0.86)', 'rgba(245, 186, 84, 0.74)', 1.2);
    txt(ctx, `${wp.label} • ${distM}M`, bx, by + 3, '#FFE28E', '800 11px monospace', 'center');
  }

  box(ctx, 18, 14, 212, 46, 6, 'rgba(13, 20, 30, 0.84)', 'rgba(217, 164, 65, 0.50)', 1.2);
  txt(ctx, 'SAVOIA-SOLARE S-24', 30, 33, '#F5BA54', '800 12px monospace', 'left');
  const vsiSign = ac.vsiFpm >= 0 ? '+' : '';
  txt(ctx, `I-SOLA  |  VSI ${vsiSign}${Math.round(ac.vsiFpm)} FPM`, 30, 50, ac.stallWarning ? '#FF554A' : '#DCE4EE', '700 11px monospace', 'left');

  if (weather.stormMix > 0.45) {
    const papi = getPapiColors(ac.pos, getHarborRunway());
    box(ctx, 18, 68, 162, 42, 6, 'rgba(13, 20, 30, 0.84)', 'rgba(217, 164, 65, 0.5)', 1.2);
    txt(ctx, 'PAPI GLIDE SLOPE', 28, 84, '#F5BA54', '800 11px monospace', 'left');
    papi.forEach((c, idx) => {
      ctx.beginPath(); ctx.arc(38 + idx * 24, 98, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = c === 'white' ? '#FFF8E6' : '#FF473A'; ctx.fill();
    });
  }

  if (cameraMode === 'cockpit') return;

  drawVerticalTape(ctx, 18, 195, 66, 212, 'IAS', 'KT', ac.airspeedKts, 10, 2.2, `AOA ${ac.aoaDeg.toFixed(1)}°`, false);
  drawVerticalTape(ctx, width - 84, 195, 66, 212, 'ALT', 'FT', ac.altitudeFt, 25, 1.0, `AGL ${Math.round(ac.altitudeFt)}`, true);
  drawArtificialHorizon(ctx, 74, height - 80, 54, ac.pitch, ac.roll);
  drawSystemsPanel(ctx, 142, height - 144, 184, 126, ac, weather);
  drawRadioStrip(ctx, width, height, mission, weather);
  drawNauticalChart(ctx, width - 166, height - 166, 148, ac, mission);

  if (ac.crashed) {
    box(ctx, width * 0.5 - 230, height * 0.42, 460, 74, 8, 'rgba(32, 10, 12, 0.88)', '#FF5A4E', 1.5);
    txt(ctx, 'AIRFRAME DAMAGED - PRESS R TO RELAUNCH', width * 0.5, height * 0.42 + 30, '#FF7B70', '800 16px monospace', 'center');
    txt(ctx, ac.crashReason, width * 0.5, height * 0.42 + 54, '#F7F1E3', '700 12px monospace', 'center');
  }
}
