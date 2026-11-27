import { clamp } from './math3d.js';
import { getActiveWaypoint } from './missions.js';
import { getCoastlineContours, getHarborRunway, getPapiColors, getSailboats, getWildfireSite } from './world.js';

function box(ctx, x, y, w, h, r, fill, stroke, lw = 1.2) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function txt(ctx, s, x, y, fill, font, align = 'left') {
  ctx.textAlign = align; ctx.fillStyle = fill; ctx.font = font; ctx.fillText(s, x, y);
}

function poly(ctx, pts, fill, stroke, lw = 1.2) {
  ctx.beginPath(); pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawBezel(ctx, cx, cy, r, mode = 0) {
  ctx.beginPath(); ctx.arc(cx + 2, cy + 4, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  const g = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.16, cx, cy, r);
  g.addColorStop(0, mode > 0 ? '#F0CC7A' : '#D9B15E');
  g.addColorStop(0.62, mode > 0 ? '#9A7028' : '#7C5920');
  g.addColorStop(1, mode > 0 ? '#33220B' : '#2C1E09');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  if (mode === 1) {
    const fg = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.1, cx, cy, r - 4);
    fg.addColorStop(0, '#FFFDF5'); fg.addColorStop(0.68, '#F3E7CE'); fg.addColorStop(1, '#DECFA9');
    ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = 'rgba(22,18,14,0.55)'; ctx.lineWidth = 2.6; ctx.stroke();
  } else {
    ctx.fillStyle = '#090E15'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 3.2; ctx.stroke();
  }
}

function drawGlassGlare(ctx, cx, cy, r) {
  const gl = ctx.createLinearGradient(0, cy - r + 5, 0, cy);
  gl.addColorStop(0, 'rgba(255,248,230,0.16)'); gl.addColorStop(1, 'rgba(255,248,230,0)');
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, Math.PI, Math.PI * 2); ctx.fillStyle = gl; ctx.fill();
}

function drawHorizon(ctx, cx, cy, r, pitchRad, rollRad, mode = 0) {
  drawBezel(ctx, cx, cy, r, mode);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5.5, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-rollRad); ctx.translate(0, clamp(pitchRad * 78, -r * 0.7, r * 0.7));
  ctx.fillStyle = mode > 0 ? '#2C82C9' : '#2569A1'; ctx.fillRect(-r * 1.6, -r * 1.8, r * 3.2, r * 1.8);
  ctx.fillStyle = mode > 0 ? '#9B5B28' : '#7B4922'; ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.8);
  ctx.strokeStyle = '#FFF6E2'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  ctx.lineWidth = 1.2;
  for (const d of [-20, -10, 10, 20]) {
    const py = -d * 1.35, hw = Math.abs(d) === 10 ? 16 : 9;
    ctx.beginPath(); ctx.moveTo(-hw, py); ctx.lineTo(hw, py); ctx.stroke();
  }
  ctx.restore();
  drawGlassGlare(ctx, cx, cy, r);
  if (mode > 0) {
    box(ctx, cx - 13, cy - r + 7, 26, 11, 3, 'rgba(10,16,24,0.82)', null, 0);
    txt(ctx, 'ATT', cx, cy - r + 15.5, '#FFF8EB', '800 8.5px monospace', 'center');
  }
  ctx.strokeStyle = '#FF9C38'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx - 19, cy); ctx.lineTo(cx - 6, cy); ctx.lineTo(cx, cy + 5); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx + 19, cy); ctx.stroke();
}

function drawDial(ctx, cx, cy, r, label, valText, unit, frac, accent = '#F5BA54', ivory = false, arcs = null) {
  drawBezel(ctx, cx, cy, r, ivory ? 1 : 0);
  const sA = Math.PI * 0.75, eA = Math.PI * 2.25, vA = sA + clamp(frac, 0, 1) * (eA - sA);
  if (arcs) for (const [a0, a1, c] of arcs) {
    ctx.strokeStyle = c; ctx.lineWidth = ivory ? 3.6 : 2.4; ctx.beginPath(); ctx.arc(cx, cy, r - 7.5, Math.PI * a0, Math.PI * a1); ctx.stroke();
  }
  ctx.strokeStyle = ivory ? '#1C2430' : 'rgba(255,248,232,0.82)';
  for (let i = 0; i <= 8; i++) {
    const a = sA + (i / 8) * (eA - sA), inn = i % 2 === 0 ? r - 14 : r - 10;
    ctx.lineWidth = ivory ? (i % 2 === 0 ? 1.8 : 1.2) : 1.5;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * inn, cy + Math.sin(a) * inn); ctx.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5)); ctx.stroke();
  }
  if (ivory) {
    ctx.strokeStyle = 'rgba(16,22,32,0.28)'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(cx + 1.5, cy + 1.5); ctx.lineTo(cx + 1.5 + Math.cos(vA) * (r - 12), cy + 1.5 + Math.sin(vA) * (r - 12)); ctx.stroke();
  }
  ctx.strokeStyle = accent; ctx.lineWidth = ivory ? 2.8 : 3.0;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(vA) * (r - 12), cy + Math.sin(vA) * (r - 12)); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, ivory ? 5.0 : 4.2, 0, Math.PI * 2); ctx.fillStyle = ivory ? '#141C28' : '#E3B962'; ctx.fill();
  drawGlassGlare(ctx, cx, cy, r);
  txt(ctx, label, cx, cy - r * 0.34, ivory ? '#263446' : '#CFD9E6', '800 9.5px monospace', 'center');
  txt(ctx, valText, cx, cy + r * 0.42, ivory ? '#111824' : '#FFF8EB', ivory ? '900 17.5px monospace' : '800 17px monospace', 'center');
  txt(ctx, unit, cx, cy + r * 0.68, ivory ? '#3D4E63' : '#F5CA74', '800 9.5px monospace', 'center');
}

function drawCompassTape(ctx, width, headingDeg, mission, storm = false) {
  const tapeW = 350, x0 = (width - tapeW) * 0.5, y0 = 14, bd = storm ? 'rgba(245,198,96,0.74)' : 'rgba(217,164,65,0.54)', lw = storm ? 1.4 : 1.2;
  box(ctx, x0, y0, tapeW, 38, 6, 'rgba(13,20,30,0.84)', bd, lw);
  ctx.save(); ctx.beginPath(); ctx.rect(x0 + 8, y0, tapeW - 16, 38); ctx.clip();
  const center = x0 + tapeW * 0.5, dirs = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = (Math.round(headingDeg / 5) * 5 + d + 360) % 360, diff = ((deg - headingDeg + 540) % 360) - 180, px = center + diff * 3.2, maj = deg % 15 === 0;
    ctx.strokeStyle = maj ? 'rgba(247,241,227,0.75)' : 'rgba(247,241,227,0.3)';
    ctx.beginPath(); ctx.moveTo(px, y0 + 28); ctx.lineTo(px, y0 + (maj ? 18 : 23)); ctx.stroke();
    if (maj) txt(ctx, dirs[deg] || String(deg).padStart(3, '0'), px, y0 + 14, dirs[deg] ? '#F5BA54' : '#DCE4EE', '700 11px monospace', 'center');
  }
  ctx.restore();
  box(ctx, center - 30, y0 + 30, 60, 22, 4, '#182230', '#F5BA54', 1.5);
  txt(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, center, y0 + 45, '#FFF8EB', '800 13px monospace', 'center');

  const ribW = 286, rx = width - ribW - 18;
  box(ctx, rx, y0, ribW, 48, 6, 'rgba(13,20,30,0.85)', bd, lw);
  const mm = String(Math.floor(mission.timerSec / 60)).padStart(2, '0'), ss = String(Math.floor(mission.timerSec % 60)).padStart(2, '0');
  txt(ctx, mission.activeMissionId.toUpperCase(), rx + 12, y0 + 18, '#F5BA54', '800 12px monospace', 'left');
  txt(ctx, `${mm} : ${ss}`, rx + ribW - 12, y0 + 18, '#FFE099', '800 12px monospace', 'right');
  txt(ctx, mission.statusBanner.slice(0, 34), rx + 12, y0 + 38, '#F7F1E3', '700 12px monospace', 'left');
}

function drawVerticalTape(ctx, x, y, w, h, label, unit, value, stepVal, pxPerUnit, subText, alignRight, storm = false) {
  box(ctx, x, y, w, h, 6, 'rgba(11,20,32,0.66)', storm ? 'rgba(245,198,96,0.62)' : 'rgba(217,164,65,0.38)', storm ? 1.3 : 1.1);
  txt(ctx, `${label} ${unit}`, x + w * 0.5, y + 14, '#F5BA54', '800 9.5px monospace', 'center');
  const midY = y + h * 0.52;
  ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 20, w - 4, h - 42); ctx.clip();
  const baseTick = Math.floor(value / stepVal) * stepVal;
  for (let off = -4; off <= 4; off++) {
    const v = baseTick + off * stepVal;
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    if (ty < y + 27 || ty > y + h - 25) continue;
    ctx.strokeStyle = 'rgba(247,241,227,0.70)';
    ctx.beginPath(); ctx.moveTo(alignRight ? x + 4 : x + w - 12, ty); ctx.lineTo(alignRight ? x + 12 : x + w - 4, ty); ctx.stroke();
    txt(ctx, String(v), alignRight ? x + w - 6 : x + 6, ty + 4, '#F3F7FC', '700 10.5px monospace', alignRight ? 'right' : 'left');
  }
  ctx.restore();
  box(ctx, x, midY - 12, w, 24, 4, '#132030', '#F5BA54', 1.5);
  txt(ctx, String(Math.round(value)), x + w * 0.5, midY + 5, '#FFF8EB', '800 14.5px monospace', 'center');
  txt(ctx, subText, x + w * 0.5, y + h - 8, '#B8C6D8', '700 9.5px monospace', 'center');
}

function drawMapContents(ctx, x, y, w, h, ac, mission) {
  const mapPt = (wx, wz) => [x + ((wx + 600) / 1200) * w, y + ((wz + 1280) / 1520) * h];
  const cx = x + w * 0.5, cy = y + h * 0.5;
  ctx.strokeStyle = 'rgba(60,229,223,0.16)'; ctx.lineWidth = 1;
  for (const r of [22, 44, 66]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }

  ctx.fillStyle = 'rgba(72,138,88,0.58)'; ctx.strokeStyle = 'rgba(136,214,178,0.68)'; ctx.lineWidth = 1.1;
  for (const contour of getCoastlineContours()) {
    ctx.beginPath(); contour.forEach(([wx, wz], idx) => { const [px, py] = mapPt(wx, wz); idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); });
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const rwy = getHarborRunway(), [rx, ry] = mapPt(rwy.center[0], rwy.center[2]);
  ctx.strokeStyle = '#3CE5DF'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(rx - 4, ry + 16); ctx.lineTo(rx + 4, ry - 16); ctx.stroke();

  if (mission.wildfireContainment < 99) {
    const wf = getWildfireSite(), [fx, fy] = mapPt(wf.center[0], wf.center[2]);
    ctx.strokeStyle = 'rgba(255,106,43,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(fx, fy, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(fx, fy, 4, 0, Math.PI * 2); ctx.fillStyle = '#FF6A2B'; ctx.fill();
    const [sx, sy] = mapPt(ac.pos[0], ac.pos[2]);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = '#3CE5DF'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(fx, fy); ctx.stroke(); ctx.setLineDash([]);
  }
  if (mission.activeMissionId === 'ring-run') {
    ctx.strokeStyle = 'rgba(245,186,84,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); mission.rings.forEach((rg, idx) => { const [px, py] = mapPt(rg.pos[0], rg.pos[2]); idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }); ctx.stroke();
    mission.rings.forEach((rg, idx) => {
      const [px, py] = mapPt(rg.pos[0], rg.pos[2]);
      ctx.beginPath(); ctx.arc(px, py, idx === mission.currentRingIndex ? 3.2 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle = idx === mission.currentRingIndex ? '#FFE066' : '#F5BA54'; ctx.fill();
    });
  }
  const [ax, ay] = mapPt(ac.pos[0], ac.pos[2]);
  ctx.save(); ctx.translate(clamp(ax, x + 8, x + w - 8), clamp(ay, y + 8, y + h - 8)); ctx.rotate((ac.headingDeg * Math.PI) / 180);
  poly(ctx, [[0, -6], [4.5, 5], [0, 2.5], [-4.5, 5]], '#FF4D36', '#FFF8EB', 0.8);
  ctx.restore();
}

function drawNauticalChart(ctx, x, y, size, ac, mission, storm = false) {
  box(ctx, x, y, size, size, 8, 'rgba(9,20,34,0.92)', storm ? 'rgba(245,198,96,0.82)' : 'rgba(217,164,65,0.62)', storm ? 1.6 : 1.5);
  drawMapContents(ctx, x, y + 22, size, size - 24, ac, mission);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + 2, y + 22, size - 4, 18);
  ctx.fillStyle = 'rgba(8,16,28,0.98)'; ctx.fillRect(x + 2, y + 2, size - 4, 20);
  txt(ctx, 'NAV RADAR', x + size * 0.5, y + 16, '#F5CA74', '900 11px monospace', 'center');
}

function drawSystemsPanel(ctx, x, y, w, h, ac, weather, storm = false) {
  box(ctx, x, y, w, h, 8, 'rgba(11,18,28,0.88)', storm ? 'rgba(245,198,96,0.72)' : 'rgba(217,164,65,0.52)', storm ? 1.5 : 1.3);
  const sheen = ctx.createLinearGradient(0, y, 0, y + 36);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  box(ctx, x + 1, y + 1, w - 2, 36, 7, sheen, null, 0);
  const bars = [['THR', ac.throttle, '#F5BA54', `${Math.round(ac.throttle * 100)}%`], ['FUEL', ac.fuel / 100, '#5AD17A', `${Math.round(ac.fuel)}%`], ['HULL', ac.hull / ac.hullMax, ac.hull < 40 ? '#FF5247' : '#65C4FF', `${Math.round(ac.hull)}%`], ['TANK', ac.waterTank / ac.waterTankMax, '#3AE6D4', `${Math.round((ac.waterTank / ac.waterTankMax) * 100)}%`]];
  bars.forEach(([lbl, frac, col, val], i) => {
    const by = y + 13 + i * 24;
    txt(ctx, lbl, x + 10, by + 10, '#B8C4D4', '700 11px monospace', 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 52, by + 1, w - 102, 10);
    ctx.fillStyle = col; ctx.fillRect(x + 52, by + 1, (w - 102) * clamp(frac, 0, 1), 10);
    txt(ctx, val, x + w - 10, by + 10, '#FFF8EB', '700 11px monospace', 'right');
  });
  txt(ctx, ac.flapsDeg < 1 ? 'FLAPS UP' : `FLAPS ${Math.round(ac.flapsDeg)}°`, x + 10, y + h - 11, '#F5BA54', '800 11px monospace', 'left');
  txt(ctx, `${weather.stormMix > 0.4 ? 'XWIND' : 'WIND'} ${Math.round(weather.windSpeedKts)} KT`, x + w - 10, y + h - 11, weather.stormMix > 0.4 ? '#FF8F5A' : '#9FD8F2', '800 11px monospace', 'right');
}

function drawRadioStrip(ctx, width, height, mission, weather) {
  let msg = 'RADIO 118.4  |  PORTO SOLARE TWR  |  Cleared bay run - wind 085 at 8 kt';
  if (mission.activeMissionId === 'wildfire-drop' || mission.activeMissionId === 'dawn-scoop') msg = `RADIO 122.8  |  MONTE PINO FIRE  |  Savoia-24, water drop on target - ${Math.round(mission.wildfireContainment)}% contained`;
  else if (weather.stormMix > 0.4) msg = 'RADIO 118.4  |  PORTO SOLARE TWR  |  Cleared buoy RWY 35 - XWIND 18 kt, PAPI active';
  const w = 508, x = (width - w) * 0.5, y = height - 38;
  box(ctx, x, y, w, 24, 5, 'rgba(11,20,32,0.78)', 'rgba(217,164,65,0.42)', 1.1);
  txt(ctx, msg, width * 0.5, y + 16, '#EDF4FB', '700 10.5px monospace', 'center');
}

function drawCockpitPanel(ctx, width, height, ac, weather, mission) {
  const cx = width * 0.5;
  const wingG = ctx.createLinearGradient(0, 0, 0, 96);
  wingG.addColorStop(0, '#991C14'); wingG.addColorStop(0.7, '#64110C'); wingG.addColorStop(1, '#300907');
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(width, 0); ctx.lineTo(width, 92);
  ctx.quadraticCurveTo(width * 0.78, 56, cx, 42); ctx.quadraticCurveTo(width * 0.22, 56, 0, 92); ctx.closePath();
  ctx.fillStyle = wingG; ctx.fill();
  poly(ctx, [[0, 0], [108, 0], [80, 76], [0, 92]], '#DFD4BC', null, 0);
  poly(ctx, [[width, 0], [width - 108, 0], [width - 80, 76], [width, 92]], '#DFD4BC', null, 0);
  ctx.strokeStyle = 'rgba(255,220,175,0.14)'; ctx.lineWidth = 1.1;
  for (let rx = 120; rx <= width - 120; rx += 68) {
    const ey = 42 + Math.pow(Math.abs(rx - cx) / cx, 1.35) * 44;
    ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx, ey); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(18,12,10,0.75)'; ctx.lineWidth = 6.5;
  ctx.beginPath(); ctx.moveTo(0, 95); ctx.quadraticCurveTo(width * 0.22, 59, cx, 45); ctx.quadraticCurveTo(width * 0.78, 59, width, 95); ctx.stroke();

  for (const [x0, y0, x1, y1] of [[22, 86, 224, 495], [224, 52, 22, 505], [width - 22, 86, width - 224, 495], [width - 224, 52, width - 22, 505]]) {
    ctx.strokeStyle = 'rgba(34,40,48,0.88)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  for (const s of [-1, 1]) {
    const tX = cx + s * 412, bX = cx + s * 504;
    const pilG = ctx.createLinearGradient(tX - 16, 44, bX + 16, 520);
    pilG.addColorStop(0, '#252C38'); pilG.addColorStop(0.5, '#171C24'); pilG.addColorStop(1, '#0C0F14');
    poly(ctx, [[tX - 11, 44], [tX + 11, 44], [bX + 15, 520], [bX - 15, 520]], pilG, 'rgba(255,224,175,0.14)', 0.9);
  }

  const retX = cx, retY = 408;
  ctx.strokeStyle = '#9D7530'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(retX, retY, 20, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(retX - 8, retY + 20); ctx.lineTo(retX - 12, 488); ctx.moveTo(retX + 8, retY + 20); ctx.lineTo(retX + 12, 488); ctx.stroke();
  ctx.strokeStyle = 'rgba(118,245,205,0.78)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(retX, retY, 13, 0, Math.PI * 2);
  ctx.moveTo(retX - 18, retY); ctx.lineTo(retX - 5, retY); ctx.moveTo(retX + 5, retY); ctx.lineTo(retX + 18, retY); ctx.moveTo(retX, retY - 16); ctx.lineTo(retX, retY - 5); ctx.stroke();

  for (const s of [-1, 1]) {
    const sx = s < 0 ? 0 : width, dir = -s;
    const wg = ctx.createLinearGradient(sx, 448, sx + dir * 215, 720);
    wg.addColorStop(0, '#3E2A20'); wg.addColorStop(0.45, '#211919'); wg.addColorStop(1, '#10141C');
    poly(ctx, [[sx, 448], [sx + dir * 165, 496], [sx + dir * 215, 496], [sx + dir * 210, 720], [sx, 720]], wg, 'rgba(255,224,175,0.16)', 0.8);
    poly(ctx, [[sx, 448], [sx + dir * 165, 496], [sx + dir * 165, 509], [sx, 464]], '#4D3326', null, 0);
  }

  poly(ctx, [[26, 542], [174, 554], [186, 688], [18, 676]], 'rgba(0,0,0,0.55)', null, 0);
  const qL = ctx.createLinearGradient(20, 536, 174, 678); qL.addColorStop(0, '#272F3C'); qL.addColorStop(1, '#141A24');
  poly(ctx, [[22, 536], [168, 548], [180, 676], [14, 666]], qL, 'rgba(255,224,175,0.18)', 0.9);
  for (const [xt, xb, lbl, pct, c1, c2, pip] of [[66, 82, 'THR', ac.throttle, '#5B677A', '#222833', false], [122, 136, 'DROP', 0.88, '#DF3828', '#8E1710', ac.dropping]]) {
    poly(ctx, [[xt - 5, 554], [xt + 5, 554], [xb + 6, 644], [xb - 6, 644]], '#070A0F', null, 0);
    const px = xb + (xt - xb) * pct, py = 638 - pct * 76;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(xb + 4, 642); ctx.lineTo(px + 5, py + 4); ctx.stroke();
    ctx.strokeStyle = '#AAB4C2'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(xb, 639); ctx.lineTo(px, py); ctx.stroke();
    const gG = ctx.createLinearGradient(0, py - 8, 0, py + 8); gG.addColorStop(0, c1); gG.addColorStop(1, c2);
    box(ctx, px - 15, py - 8, 30, 16, 4, gG, 'rgba(255,255,255,0.22)', 0.8);
    if (pip) { ctx.fillStyle = '#3CE5DF'; ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill(); }
    txt(ctx, lbl, xb + 2, 661, '#D2DCE8', '800 9.5px monospace', 'center');
  }

  poly(ctx, [[width - 26, 542], [width - 174, 554], [width - 186, 688], [width - 18, 676]], 'rgba(0,0,0,0.55)', null, 0);
  const qR = ctx.createLinearGradient(width - 20, 536, width - 174, 678); qR.addColorStop(0, '#272F3C'); qR.addColorStop(1, '#141A24');
  poly(ctx, [[width - 22, 536], [width - 168, 548], [width - 180, 676], [width - 14, 666]], qR, 'rgba(255,224,175,0.18)', 0.9);
  const wx = width - 140, wy = 602;
  ctx.fillStyle = '#070A0F'; ctx.fillRect(wx - 13, wy - 40, 26, 80);
  const wG = ctx.createLinearGradient(wx - 10, wy - 36, wx + 10, wy + 36); wG.addColorStop(0, '#AD8338'); wG.addColorStop(0.5, '#6B4E1C'); wG.addColorStop(1, '#33220B');
  ctx.fillStyle = wG; ctx.beginPath(); ctx.ellipse(wx + 2, wy, 10, 35, -0.05, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,168,0.34)'; ctx.lineWidth = 1;
  for (let sy = -24; sy <= 24; sy += 8) { ctx.beginPath(); ctx.moveTo(wx - 6, wy + sy); ctx.lineTo(wx + 9, wy + sy); ctx.stroke(); }
  for (let sw = 0; sw < 3; sw++) {
    const sx = width - 102 + sw * 22, sy = 578 + sw * 2;
    ctx.fillStyle = sw === 1 ? '#3CE5DF' : '#F5BA54'; ctx.beginPath(); ctx.arc(sx, sy - 15, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7A8594'; ctx.beginPath(); ctx.arc(sx, sy, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#E6EEF8'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 2, sy - 9); ctx.stroke();
  }
  box(ctx, width - 108, 608, 52, 24, 4, '#111720', 'rgba(255,255,255,0.18)', 0.9);
  txt(ctx, `FLAP ${Math.round(ac.flapsDeg)}°`, width - 82, 624, '#F5CA74', '800 9px monospace', 'center');
  txt(ctx, 'TRIM', wx, 661, '#D2DCE8', '800 9.5px monospace', 'center');
  txt(ctx, 'SWITCH', width - 80, 661, '#D2DCE8', '800 9.5px monospace', 'center');

  const bayL = 186, bayR = width - 186;
  const dashG = ctx.createLinearGradient(0, 480, 0, height);
  dashG.addColorStop(0, '#452D20'); dashG.addColorStop(0.11, '#2B1D16'); dashG.addColorStop(0.16, '#1A222D'); dashG.addColorStop(1, '#101620');
  poly(ctx, [[bayL + 12, 496], [cx, 480], [bayR - 12, 496], [bayR + 8, height], [bayL - 8, height]], dashG, 'rgba(232,190,108,0.34)', 1.1);
  const backWash = ctx.createRadialGradient(500, 608, 40, 500, 608, 360);
  backWash.addColorStop(0, 'rgba(245,196,108,0.18)'); backWash.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = backWash; ctx.fillRect(bayL, 520, bayR - bayL, height - 520);
  const lipS = ctx.createLinearGradient(0, 500, 0, 520); lipS.addColorStop(0, 'rgba(0,0,0,0.68)'); lipS.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lipS; ctx.fillRect(bayL + 8, 500, bayR - bayL - 16, 20);

  const lamps = [
    [ac.dropping ? 'DROP ACTIVE' : 'SCOOP READY', ac.dropping || ac.scooping, '#3CE5DF'],
    [`FLAPS ${Math.round(ac.flapsDeg)}°`, ac.flapsDeg > 1, '#F5BA54'],
    [ac.stallWarning ? 'STALL WARN' : 'TRIM OK', ac.stallWarning, '#FF4B42'],
    [`FIRE ${Math.round(mission.wildfireContainment)}%`, true, '#FF9240'],
  ];
  lamps.forEach(([lbl, on, col], i) => {
    const lx = cx - 224 + i * 114, ly = 505;
    box(ctx, lx, ly, 104, 19, 3, 'rgba(8,13,20,0.96)', on ? col : 'rgba(255,255,255,0.14)', 1.1);
    txt(ctx, lbl, lx + 52, ly + 13, on ? col : '#8694A8', '800 10.5px monospace', 'center');
  });

  const dialY = 598, airArcs = [[1.02, 1.72, '#1D9B4A'], [1.74, 2.02, '#D98A16'], [2.04, 2.24, '#D62B20']];
  drawDial(ctx, 242, dialY + 3, 49, 'IAS', `${Math.round(ac.airspeedKts)}`, 'KTS', ac.airspeedKts / 160, '#C81F17', true, airArcs);
  drawHorizon(ctx, 343, dialY, 51, ac.pitch, ac.roll, 2);
  drawDial(ctx, 444, dialY, 50, 'ALT', `${Math.round(ac.altitudeFt)}`, 'FT', ac.altitudeFt / 600, '#141C28', true, [[0.80, 1.95, '#1D9876']]);
  drawDial(ctx, 545, dialY, 50, 'HDG', `${String(Math.round(ac.headingDeg)).padStart(3, '0')}°`, 'MAG', ac.headingDeg / 360, '#C81F17', true, [[0.85, 2.15, '#D88B14']]);
  drawDial(ctx, 646, dialY, 49, 'H2O', `${Math.round((ac.waterTank / ac.waterTankMax) * 100)}%`, 'TANK', ac.waterTank / ac.waterTankMax, '#0B6E8C', true, [[0.78, 2.18, '#0BA3C4']]);
  drawDial(ctx, 747, dialY + 3, 49, 'FUEL', `${Math.round(ac.fuel)}%`, 'AVGAS', ac.fuel / 100, '#141C28', true, [[0.78, 1.15, '#D62B20'], [1.18, 1.75, '#D88B14'], [1.78, 2.22, '#229A48']]);
  [242, 343, 444, 545, 646, 747].forEach((dx, i) => txt(ctx, ['IAS', 'ATT', 'ALT', 'HDG', 'H2O', 'FUEL'][i], dx, 667, '#FFF8EB', '800 10.5px monospace', 'center'));

  const mx = 856, my = 528, mw = 218, mh = 160;
  box(ctx, mx, my, mw, mh, 7, '#121822', 'rgba(245,210,136,0.28)', 1.2);
  box(ctx, mx + 7, my + 20, mw - 14, mh - 40, 4, '#061524', 'rgba(60,229,223,0.48)', 1.0);
  ctx.save(); ctx.beginPath(); ctx.rect(mx + 8, my + 21, mw - 16, mh - 42); ctx.clip();
  drawMapContents(ctx, mx + 8, my + 21, mw - 16, mh - 42, ac, mission);
  ctx.restore();
  txt(ctx, 'ADRIATIC GPS • TGT 87M', mx + 10, my + 14, '#3CE5DF', '800 9.5px monospace', 'left');
  txt(ctx, '10KT', mx + mw - 10, my + 14, '#FFE08A', '800 9.5px monospace', 'right');
  txt(ctx, 'MAP   DROP   WPT   RNG', mx + mw * 0.5, my + mh - 7, '#AAB8CA', '700 9px monospace', 'center');

  if (weather.rainDensity > 0.1) drawRainStreaks(ctx, width, height, weather.time, weather.rainDensity);
}

function drawRainStreaks(ctx, width, height, time, density) {
  ctx.save();
  for (const [cnt, lw, a, sx, sy, dx, dy] of [[110, 1.0, 0.20 * density, 260, 560, -14, 24], [85, 1.8, 0.46 * density, 540, 1020, -34, 52]]) {
    ctx.strokeStyle = `rgba(196,222,250,${a})`; ctx.lineWidth = lw;
    for (let i = 0; i < Math.floor(cnt * density); i++) {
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
    box(ctx, 22, 22, 332, 52, 8, 'rgba(13,20,30,0.84)', 'rgba(217,164,65,0.58)', 1.4);
    txt(ctx, 'PORTO SOLARE QUAY  |  SAVOIA S-24', 36, 44, '#F5BA54', '800 12px monospace', 'left');
    txt(ctx, `MOORED BERTH 02  •  HULL ${Math.round(ac.hull)}%  •  FUEL ${Math.round(ac.fuel)}%`, 36, 62, '#F7F1E3', '700 11px monospace', 'left');
    return;
  }

  const storm = weather.stormMix > 0.45;
  if (weather.rainDensity > 0.15) drawRainStreaks(ctx, width, height, weather.time, weather.rainDensity);
  if (cameraMode === 'cockpit') drawCockpitPanel(ctx, width, height, ac, weather, mission);

  drawCompassTape(ctx, width, ac.headingDeg, mission, storm);

  const wp = getActiveWaypoint(mission), proj = projectPoint(wp.pos, width, height);
  if (proj.visible) {
    const distM = Math.round(Math.hypot(ac.pos[0] - wp.pos[0], ac.pos[1] - wp.pos[1], ac.pos[2] - wp.pos[2]));
    const bx = clamp(proj.x, 96, width - 96);
    const by = cameraMode === 'cockpit' ? Math.min(clamp(proj.y - 60, 72, height - 260), 392) : clamp(proj.y - 54, 72, height - 220);
    if (cameraMode === 'chase' && mission.combo >= 2 && mission.activeMissionId === 'ring-run') {
      box(ctx, bx - 98, by - 40, 196, 22, 5, 'rgba(11,29,46,0.90)', 'rgba(136,228,238,0.68)', 1.3);
      const ptsStr = `+${mission.lastRingPts || 450}`, restStr = `  •  SEA-ARCH x${mission.combo} COMBO`;
      ctx.font = '900 10.5px monospace';
      const wPts = ctx.measureText(ptsStr).width, wTot = wPts + ctx.measureText(restStr).width, sx = bx - wTot * 0.5;
      txt(ctx, ptsStr, sx, by - 25, '#FFD666', '900 10.5px monospace', 'left');
      txt(ctx, restStr, sx + wPts, by - 25, '#F4FAFF', '900 10.5px monospace', 'left');
    }
    box(ctx, bx - 62, by - 11, 124, 20, 4, 'rgba(11,29,46,0.90)', 'rgba(136,228,238,0.62)', 1.2);
    txt(ctx, `${wp.label} • ${distM}M`, bx, by + 3, '#F4FAFF', '800 11px monospace', 'center');
  }

  box(ctx, 18, 14, 212, 46, 6, 'rgba(13,20,30,0.84)', storm ? 'rgba(245,198,96,0.74)' : 'rgba(217,164,65,0.50)', storm ? 1.4 : 1.2);
  txt(ctx, 'SAVOIA-SOLARE S-24', 30, 33, '#F5BA54', '800 12px monospace', 'left');
  txt(ctx, `I-SOLA  |  VSI ${ac.vsiFpm >= 0 ? '+' : ''}${Math.round(ac.vsiFpm)} FPM`, 30, 50, ac.stallWarning ? '#FF554A' : '#EBF2FA', '700 11px monospace', 'left');

  if (storm) {
    const papi = getPapiColors(ac.pos, getHarborRunway());
    box(ctx, 18, 68, 162, 42, 6, 'rgba(13,20,30,0.86)', 'rgba(245,198,96,0.74)', 1.4);
    txt(ctx, 'PAPI GLIDE SLOPE', 28, 84, '#FFD074', '800 11px monospace', 'left');
    papi.forEach((c, idx) => { ctx.beginPath(); ctx.arc(38 + idx * 24, 98, 5.8, 0, Math.PI * 2); ctx.fillStyle = c === 'white' ? '#FFF8E6' : '#FF473A'; ctx.fill(); });
  }

  if (cameraMode === 'cockpit') return;

  drawVerticalTape(ctx, 16, 198, 56, 204, 'IAS', 'KT', ac.airspeedKts, 10, 2.2, `AOA ${ac.aoaDeg.toFixed(1)}°`, false, storm);
  drawVerticalTape(ctx, width - 72, 198, 56, 204, 'ALT', 'FT', ac.altitudeFt, 25, 1.0, `AGL ${Math.round(ac.altitudeFt)}`, true, storm);
  drawHorizon(ctx, 74, height - 80, 54, ac.pitch, ac.roll, 0);
  drawSystemsPanel(ctx, 142, height - 144, 184, 126, ac, weather, storm);
  drawRadioStrip(ctx, width, height, mission, weather);
  drawNauticalChart(ctx, width - 166, height - 166, 148, ac, mission, storm);

  if (ac.crashed) {
    box(ctx, width * 0.5 - 230, height * 0.42, 460, 74, 8, 'rgba(32,10,12,0.88)', '#FF5A4E', 1.5);
    txt(ctx, 'AIRFRAME DAMAGED - PRESS R TO RELAUNCH', width * 0.5, height * 0.42 + 30, '#FF7B70', '800 16px monospace', 'center');
    txt(ctx, ac.crashReason, width * 0.5, height * 0.42 + 54, '#F7F1E3', '700 12px monospace', 'center');
  }
}
