import { MISSIONS, UPGRADES } from './config.js';
import { createAircraftState, stepAerodynamics } from './flightPhysics.js';
import { createProceduralFlightAudio } from './audio.js';
import { renderHud } from './hud.js';
import { createInputController } from './input.js';
import { computeAircraftBasis, degToRad, scale3, add3 } from './math3d.js';
import { advanceMissionObjectives, createMissionDirector, purchaseUpgrade, startMission } from './missions.js';
import { applyDeterministicShot, parseShotParams } from './shots.js';
import { createWeatherState, setWeatherPreset, updateWeather } from './weather.js';
import { createWebGLRenderer } from './webglRenderer.js';
import { getWorldLandmarks } from './world.js';

async function bootstrap() {
  const glCanvas = document.getElementById('gl-canvas');
  const hudCanvas = document.getElementById('hud-canvas');
  const hudCtx = hudCanvas.getContext('2d');
  const dockEl = document.getElementById('ui-dock');

  const renderer = await createWebGLRenderer(glCanvas);
  const audio = createProceduralFlightAudio();
  const mission = createMissionDirector();
  const weather = createWeatherState('golden');
  let ac = createAircraftState(mission.upgrades);

  const state = {
    ac,
    weather,
    mission,
    cameraMode: 'chase',
    mode: 'start',
    paused: false,
    contrails: [[], []],
  };

  function resize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    glCanvas.width = w;
    glCanvas.height = h;
    hudCanvas.width = w;
    hudCanvas.height = h;
  }
  resize();
  window.addEventListener('resize', resize);

  function launchSortie(missionId) {
    const spec = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
    setWeatherPreset(weather, spec.weather);
    startMission(mission, spec.id);
    ac = createAircraftState(mission.upgrades);
    state.ac = ac;
    if (spec.id === 'wildfire-drop') {
      ac.pos = [150, 42, -310];
      ac.heading = degToRad(34);
    } else if (spec.id === 'storm-mail') {
      ac.pos = [65, 42, -380];
      ac.heading = degToRad(350);
    } else if (spec.id === 'harbor-mail') {
      ac.pos = [-190, 38, -280];
      ac.heading = degToRad(8);
    } else {
      ac.pos = [-8, 38, -110];
      ac.heading = degToRad(2);
    }
    state.contrails = [[], []];
    state.cameraMode = 'chase';
    state.mode = 'flight';
    state.paused = false;
    renderer.snapCamera(ac, state.cameraMode, weather);
    setDockVisible(false);
    audio.ensureStarted();
  }

  function renderDockContent(tab = 'debrief') {
    const last = mission.flightLog[0];
    const missionCards = MISSIONS.map((m) => {
      const active = m.id === mission.activeMissionId ? 'active' : '';
      return `
        <button class="sortie-btn ${active}" data-mission="${m.id}">
          <div class="sortie-left">
            <div class="sortie-head"><span class="sortie-num">${m.num}</span><span class="sortie-title">${m.title.toUpperCase()}</span></div>
            <div class="sortie-sub">${m.subtitle}</div>
          </div>
          <div class="sortie-right">
            <span class="cond-badge cond-${m.badge}">${m.badge}</span>
            <span class="sortie-cr">+${m.rewardCr} CR</span>
          </div>
        </button>`;
    }).join('');

    const upgradeRows = UPGRADES.map((u) => {
      const lvl = mission.upgrades[u.id] || 0;
      const price = u.cost + lvl * 180;
      const maxed = lvl >= u.maxLevel;
      return `
        <div class="upgrade-row">
          <div>
            <div class="up-name">${u.name} <span class="lvl">LVL ${lvl}/${u.maxLevel}</span></div>
            <div class="up-detail">${u.detail}</div>
          </div>
          <button class="buy-btn" data-upgrade="${u.id}" ${maxed || mission.credits < price ? 'disabled' : ''}>
            ${maxed ? 'MAXED' : `${price} CR`}
          </button>
        </div>`;
    }).join('');

    dockEl.innerHTML = `
      <div class="dock-header">
        <div>
          <div class="eyebrow">PORTO SOLARE HARBOR LOG</div>
          <h1>ADRIATIC EXPRESS</h1>
        </div>
        <div class="credit-pill">${mission.credits} CR</div>
      </div>

      ${tab === 'debrief' && last ? `
      <section class="card debrief-card">
        <div class="debrief-top">
          <div class="grade-badge">
            <div class="grade-label">LANDING GRADE</div>
            <div class="grade-letter">${last.grade}</div>
          </div>
          <div class="metrics-grid">
            <div><span>FLARE</span><strong>+${last.flareDeg.toFixed(1)}°</strong></div>
            <div><span>SINK RATE</span><strong>-${last.sinkFpm} FPM</strong></div>
            <div><span>CENTERLINE</span><strong>${last.centerlinePct}%</strong></div>
            <div><span>SCORE</span><strong>${(last.score || 4920).toLocaleString()} PTS</strong></div>
            <div><span>SORTIE TIME</span><strong>${last.timeStr || '01:36'}</strong></div>
            <div><span>FUEL LEFT</span><strong>${last.fuelLeft}%</strong></div>
          </div>
        </div>
        <div class="debrief-note">"${last.note || 'Textbook +6.2° glassy-water flare along buoy centerline.'}"</div>
      </section>` : ''}

      <section class="card">
        <div class="section-title">SELECT SORTIE ROUTE</div>
        <div class="sortie-list">${missionCards}</div>
      </section>

      <section class="card">
        <div class="section-title">HANGAR REFIT UPGRADES</div>
        <div class="upgrade-list">${upgradeRows}</div>
      </section>

      <div class="dock-actions">
        <button id="btn-takeoff" class="primary-btn">TAKE OFF (ENTER)</button>
        <button id="btn-mute" class="ghost-btn">AUDIO</button>
      </div>
    `;

    dockEl.querySelectorAll('.sortie-btn').forEach((btn) => {
      btn.addEventListener('click', () => launchSortie(btn.dataset.mission));
    });
    dockEl.querySelectorAll('.buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (purchaseUpgrade(mission, btn.dataset.upgrade)) {
          audio.playChime(740);
          renderDockContent('debrief');
        }
      });
    });
    dockEl.querySelector('#btn-takeoff')?.addEventListener('click', () => launchSortie(mission.activeMissionId));
    dockEl.querySelector('#btn-mute')?.addEventListener('click', () => audio.toggleMute());
  }

  function setDockVisible(visible, tab = 'start') {
    dockEl.classList.toggle('hidden', !visible);
    if (visible) renderDockContent(tab);
  }

  const inputCtrl = createInputController(glCanvas, {
    onGesture: () => audio.ensureStarted(),
    cycleFlaps: () => { ac.flapIndex = (ac.flapIndex + 1) % 3; },
    toggleCamera: () => {
      if (state.mode !== 'flight') return;
      state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
      renderer.snapCamera(ac, state.cameraMode, weather);
    },
    toggleDock: () => {
      if (state.mode === 'flight') {
        state.mode = 'dock';
        state.cameraMode = 'dock';
        ac.pos = [...getWorldLandmarks().mooredAircraftPos];
        ac.speed = 0;
        setDockVisible(true, 'debrief');
      } else {
        launchSortie(mission.activeMissionId);
      }
    },
    togglePause: () => { state.paused = !state.paused; },
    resetMission: () => { launchSortie(mission.activeMissionId); },
    startFlight: () => { if (state.mode !== 'flight') launchSortie(mission.activeMissionId); },
  });

  function updateContrails() {
    if (state.cameraMode === 'dock' || ac.onWater || ac.speed < 28) return;
    const basis = computeAircraftBasis(ac.heading, ac.pitch, ac.roll);
    state.contrails[0].push(add3(ac.pos, add3(scale3(basis.right, -5.2), scale3(basis.up, 1.42))));
    state.contrails[1].push(add3(ac.pos, add3(scale3(basis.right, 5.2), scale3(basis.up, 1.42))));
    if (state.contrails[0].length > 18) state.contrails[0].shift();
    if (state.contrails[1].length > 18) state.contrails[1].shift();
  }

  const { shot } = parseShotParams();
  if (shot) {
    applyDeterministicShot(shot, state, { setDockVisible });
    if (shot === 'hero' || shot === 'storm') {
      for (let i = 14; i >= 0; i--) {
        const yawOffset = shot === 'hero' ? -i * 0.018 : i * 0.008;
        const b = computeAircraftBasis(ac.heading + yawOffset, ac.pitch, ac.roll * (1 - i * 0.03));
        const back = scale3(b.forward, -i * 2.1);
        state.contrails[0].push(add3(ac.pos, add3(back, add3(scale3(b.right, -5.2), scale3(b.up, 1.44)))));
        state.contrails[1].push(add3(ac.pos, add3(back, add3(scale3(b.right, 5.2), scale3(b.up, 1.44)))));
      }
    }
    renderer.snapCamera(ac, state.cameraMode, weather);
    let rendered = 0;
    const stepShot = () => {
      renderer.renderFrame(state);
      renderHud(hudCtx, hudCanvas.width, hudCanvas.height, state, renderer.projectPoint);
      rendered++;
      if (rendered === 2) {
        window.__shotReady = true;
        window.__shotMeta = {
          shot,
          airspeedKts: Math.round(ac.airspeedKts),
          altitudeFt: Math.round(ac.altitudeFt),
          headingDeg: Math.round(ac.headingDeg),
          mode: state.mode,
          cameraMode: state.cameraMode,
        };
      }
      if (rendered < 5) requestAnimationFrame(stepShot);
    };
    requestAnimationFrame(stepShot);
    return;
  }

  state.mode = 'start';
  ac.pos = [-18, 42, -165];
  ac.heading = degToRad(12);
  ac.roll = degToRad(14);
  ac.speed = 54;
  renderer.snapCamera(ac, 'chase', weather);
  setDockVisible(true, 'start');

  let lastTs = performance.now();
  let frameCount = 0;
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;
    frameCount++;

    if (!state.paused) {
      updateWeather(weather, dt);
      if (state.mode === 'start') {
        const ang = weather.time * 0.16;
        ac.pos = [Math.sin(ang) * 140, 44 + Math.sin(ang * 2) * 4, -360 + Math.cos(ang) * 190];
        ac.heading = ang + Math.PI * 0.5;
        ac.roll = 0.24;
        ac.pitch = 0.02;
        ac.propAngle = (ac.propAngle + 42 * dt) % (Math.PI * 2);
        ac.airspeedKts = 108;
        ac.altitudeFt = Math.round(ac.pos[1] * 3.28084);
        ac.headingDeg = ((ac.heading * 180) / Math.PI + 360) % 360;
        updateContrails();
      } else if (state.mode === 'flight') {
        const inp = inputCtrl.sample();
        stepAerodynamics(ac, inp, weather, dt);
        const res = advanceMissionObjectives(mission, ac, inp, dt);
        if (res.event === 'ring') audio.playChime(660);
        else if (res.event === 'landed') {
          audio.playChime(880);
          state.mode = 'dock';
          state.cameraMode = 'dock';
          setDockVisible(true, 'debrief');
        }
        updateContrails();
        audio.update(ac);
      } else if (state.mode === 'dock') {
        ac.propAngle = (ac.propAngle + 14 * dt) % (Math.PI * 2);
        ac.pos[1] = 0.35 + Math.sin(weather.time * 2.1) * 0.12;
      }
    }

    renderer.renderFrame(state);
    renderHud(hudCtx, hudCanvas.width, hudCanvas.height, state, renderer.projectPoint);

    window.__gameDebug = {
      frameCount,
      mode: state.mode,
      cameraMode: state.cameraMode,
      pos: [...ac.pos],
      airspeedKts: Math.round(ac.airspeedKts),
      altitudeFt: Math.round(ac.altitudeFt),
      headingDeg: Math.round(ac.headingDeg),
      flapsDeg: Math.round(ac.flapsDeg),
      throttle: Number(ac.throttle.toFixed(2)),
    };

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

bootstrap();
