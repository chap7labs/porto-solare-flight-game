import { AIRFRAMES } from './config.js';
import { add3, computeAircraftBasis, cross3, mat4FromBasis, mat4Identity, mat4Invert, mat4LookAt, mat4Multiply, mat4Perspective, norm3, projectWorldToScreen, scale3, sub3 } from './math3d.js';
import { buildBiplaneSeaplaneMesh, buildBuoyRunwayMesh, buildCloudLayerMesh, buildCockpitNoseMesh, buildDistantMountainsMesh, buildForestMesh, buildHarborVillageMesh, buildOceanMesh, buildPropBlurMesh, buildPropellerMesh, buildSailboatsMesh, buildSeaArchMesh, buildTerrainMesh, MeshBuilder } from './meshes.js';
import { getWildfireSite, getWorldLandmarks } from './world.js';
import { getWeatherLighting } from './weather.js';

function compileShader(gl, type, source, path) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`Shader compile error (${path}): ${gl.getShaderInfoLog(shader)}`);
  return shader;
}

function linkProgram(gl, vertSrc, fragSrc, name) {
  const prog = gl.createProgram(), vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc, `${name}.vert`), fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc, `${name}.frag`);
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Program link error (${name}): ${gl.getProgramInfoLog(prog)}`);
  gl.deleteShader(vs); gl.deleteShader(fs);
  return prog;
}

function uploadMesh(gl, data) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  [data.positions, data.normals, data.colors, data.mats].forEach((arr, loc) => {
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, loc === 3 ? 1 : 3, gl.FLOAT, false, 0, 0);
  });
  const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: data.indices.length };
}

function createDynamicFxBuffer(gl) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const bufs = [3, 3, 3, 1].map((sz, loc) => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 0, 0);
    return b;
  });
  const ibo = gl.createBuffer(); gl.bindVertexArray(null);
  return { vao, bufs, ibo };
}

export async function createWebGLRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2 context unavailable');

  const shaderNames = ['sky', 'ocean', 'terrain', 'aircraft', 'fx'];
  const sources = await Promise.all(shaderNames.flatMap((n) => [fetch(`./shaders/${n}.vert`).then((r) => r.text()), fetch(`./shaders/${n}.frag`).then((r) => r.text())]));
  const programs = {};
  shaderNames.forEach((n, i) => { programs[n] = linkProgram(gl, sources[i * 2], sources[i * 2 + 1], n); });

  const staticMeshes = {
    mountains: uploadMesh(gl, buildDistantMountainsMesh()), terrain: uploadMesh(gl, buildTerrainMesh()), seaArch: uploadMesh(gl, buildSeaArchMesh()),
    village: uploadMesh(gl, buildHarborVillageMesh()), sailboats: uploadMesh(gl, buildSailboatsMesh()), forest: uploadMesh(gl, buildForestMesh()),
    buoys: uploadMesh(gl, buildBuoyRunwayMesh()), ocean: uploadMesh(gl, buildOceanMesh()), aircraft: uploadMesh(gl, buildBiplaneSeaplaneMesh()),
    propeller: uploadMesh(gl, buildPropellerMesh()), propBlur: uploadMesh(gl, buildPropBlurMesh()), cockpitNose: uploadMesh(gl, buildCockpitNoseMesh()),
    clouds: uploadMesh(gl, buildCloudLayerMesh()),
  };

  const skyVao = gl.createVertexArray(), dynFx = createDynamicFxBuffer(gl);
  const camState = { pos: [0, 44, -85], target: [0, 38, -140], initialized: false, lastViewProj: mat4Identity() };

  const setVec3 = (p, n, v) => { const l = gl.getUniformLocation(p, n); if (l) gl.uniform3f(l, v[0], v[1], v[2]); };
  const setFloat = (p, n, x) => { const l = gl.getUniformLocation(p, n); if (l) gl.uniform1f(l, x); };
  const setMat4 = (p, n, m) => { const l = gl.getUniformLocation(p, n); if (l) gl.uniformMatrix4fv(l, false, m); };

  function setSceneUniforms(p, viewProj, model, cam, light, time) {
    gl.useProgram(p);
    setMat4(p, 'uViewProj', viewProj); setMat4(p, 'uModel', model);
    setVec3(p, 'uCamPos', cam.eye); setVec3(p, 'uSunDir', light.sunDir); setVec3(p, 'uSunColor', light.sunColor);
    setVec3(p, 'uHorizonColor', light.horizonColor); setVec3(p, 'uSkyAmbient', light.skyAmbient);
    setFloat(p, 'uStormMix', light.stormMix); setFloat(p, 'uLightning', light.lightning); setFloat(p, 'uTime', time);
  }

  function drawDyn(builder, mode, additive = false) {
    const arr = builder.toArrays();
    if (!arr.indices.length) return;
    gl.bindVertexArray(dynFx.vao);
    [arr.positions, arr.normals, arr.colors, arr.mats].forEach((a, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, dynFx.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dynFx.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, arr.indices, gl.DYNAMIC_DRAW);
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    setFloat(programs.fx, 'uMode', mode); gl.drawElements(gl.TRIANGLES, arr.indices.length, gl.UNSIGNED_INT, 0);
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  function computeCamera(ac, cameraMode) {
    const basis = computeAircraftBasis(ac.heading, ac.pitch, ac.roll);
    if (cameraMode === 'cockpit') {
      const eye = add3(ac.pos, add3(scale3(basis.up, 1.16), scale3(basis.forward, 0.04)));
      return { eye, target: add3(eye, add3(scale3(basis.forward, 65), scale3(basis.up, -11.4))), up: basis.up, fov: (62 * Math.PI) / 180 };
    }
    if (cameraMode === 'dock') return { eye: [-69.5, 4.0, -764.5], target: [-93.5, 3.8, -746.5], up: [0, 1, 0], fov: (52 * Math.PI) / 180 };
    const dEye = add3(ac.pos, add3(scale3(basis.forward, -15.4), add3(scale3(basis.up, 4.6), [0, 1.1, 0])));
    dEye[1] = Math.max(2.6, dEye[1]);
    const dTgt = add3(ac.pos, add3(scale3(basis.forward, 26), scale3(basis.up, 1.2)));
    if (!camState.initialized || cameraMode === 'snap') {
      camState.pos = [...dEye]; camState.target = [...dTgt]; camState.initialized = true;
    } else {
      for (let i = 0; i < 3; i++) { camState.pos[i] += (dEye[i] - camState.pos[i]) * 0.14; camState.target[i] += (dTgt[i] - camState.target[i]) * 0.14; }
    }
    return { eye: camState.pos, target: camState.target, up: norm3([basis.up[0] * 0.08, 1, basis.up[2] * 0.08]), fov: (60 * Math.PI) / 180 };
  }

  function addVolumetricCone(b, tip, end, r0, r1, col, a0, a1, sides = 10) {
    const axis = sub3(end, tip), len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len < 1e-3) return;
    const dir = [axis[0] / len, axis[1] / len, axis[2] / len], u = norm3(cross3(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = norm3(cross3(dir, u));
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2, t1 = ((i + 1) / sides) * Math.PI * 2;
      const o0 = [u[0] * Math.cos(t0) + v[0] * Math.sin(t0), u[1] * Math.cos(t0) + v[1] * Math.sin(t0), u[2] * Math.cos(t0) + v[2] * Math.sin(t0)];
      const o1 = [u[0] * Math.cos(t1) + v[0] * Math.sin(t1), u[1] * Math.cos(t1) + v[1] * Math.sin(t1), u[2] * Math.cos(t1) + v[2] * Math.sin(t1)];
      const n = norm3(o0);
      b.indices.push(b.pushVertex(add3(tip, scale3(o0, r0)), n, col, a0), b.pushVertex(add3(tip, scale3(o1, r0)), n, col, a0), b.pushVertex(add3(end, scale3(o1, r1)), n, col, a1), b.pushVertex(add3(tip, scale3(o0, r0)), n, col, a0), b.pushVertex(add3(end, scale3(o1, r1)), n, col, a1), b.pushVertex(add3(end, scale3(o0, r1)), n, col, a1));
    }
  }

  function addVaporRibbon(b, trail, camPos, minW, maxW, col, maxA) {
    if (trail.length < 2) return;
    const n = trail.length, verts = [];
    for (let i = 0; i < n; i++) {
      const p = trail[i], tan = norm3(sub3(trail[Math.min(n - 1, i + 1)], trail[Math.max(0, i - 1)])), toC = norm3(sub3(camPos, p)), side = norm3(cross3(tan, toC)), t = i / (n - 1), off = scale3(side, (minW + (1 - t) * (maxW - minW)) * 0.5);
      verts.push([b.pushVertex(sub3(p, off), toC, col, t * t * maxA), b.pushVertex(add3(p, off), toC, col, t * t * maxA)]);
    }
    for (let i = 0; i < n - 1; i++) b.indices.push(verts[i][0], verts[i][1], verts[i + 1][1], verts[i][0], verts[i + 1][1], verts[i + 1][0]);
  }

  function addQuadSprite(b, c, r, u, w, h, col, a) {
    const rx = scale3(r, w * 0.5), uy = scale3(u, h * 0.5);
    const i0 = b.pushVertex(sub3(sub3(c, rx), uy), [-1, -1, 0], col, a), i1 = b.pushVertex(sub3(add3(c, rx), uy), [1, -1, 0], col, a);
    const i2 = b.pushVertex(add3(add3(c, rx), uy), [1, 1, 0], col, a), i3 = b.pushVertex(add3(sub3(c, rx), uy), [-1, 1, 0], col, a);
    b.indices.push(i0, i1, i2, i0, i2, i3);
  }

  function renderFrame(state) {
    const { ac, weather, mission, cameraMode, contrails } = state;
    const width = canvas.width, height = canvas.height;
    gl.viewport(0, 0, width, height);

    const light = getWeatherLighting(weather), cam = computeCamera(ac, cameraMode);
    const camF = norm3(sub3(cam.target, cam.eye)), camR = norm3(cross3(camF, cam.up)), camU = norm3(cross3(camR, camF));
    const viewProj = mat4Multiply(mat4Perspective(cam.fov, width / height, 0.35, 3800), mat4LookAt(cam.eye, cam.target, cam.up));
    camState.lastViewProj = viewProj;

    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.useProgram(programs.sky);
    setMat4(programs.sky, 'uInvViewProj', mat4Invert(viewProj));
    setVec3(programs.sky, 'uCamPos', cam.eye); setVec3(programs.sky, 'uSunDir', light.sunDir);
    setVec3(programs.sky, 'uZenithColor', light.zenithColor); setVec3(programs.sky, 'uMidSkyColor', light.midSkyColor);
    setVec3(programs.sky, 'uHorizonColor', light.horizonColor); setVec3(programs.sky, 'uSunColor', light.sunColor);
    setFloat(programs.sky, 'uStormMix', light.stormMix); setFloat(programs.sky, 'uLightning', light.lightning); setFloat(programs.sky, 'uTime', weather.time);
    gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true); gl.enable(gl.CULL_FACE);

    const wf = getWildfireSite(), lm = getWorldLandmarks();
    setSceneUniforms(programs.terrain, viewProj, mat4Identity(), cam, light, weather.time);
    setVec3(programs.terrain, 'uFirePos', wf.center);
    setFloat(programs.terrain, 'uFireIntensity', mission.wildfireContainment < 99 ? 1.0 : 0.0);
    for (const key of ['mountains', 'terrain', 'seaArch', 'village', 'sailboats', 'forest', 'buoys']) {
      gl.bindVertexArray(staticMeshes[key].vao); gl.drawElements(gl.TRIANGLES, staticMeshes[key].count, gl.UNSIGNED_INT, 0);
    }

    gl.useProgram(programs.ocean);
    setMat4(programs.ocean, 'uViewProj', viewProj);
    setVec3(programs.ocean, 'uCamPos', cam.eye); setVec3(programs.ocean, 'uSunDir', light.sunDir); setVec3(programs.ocean, 'uSunColor', light.sunColor);
    setVec3(programs.ocean, 'uHorizonColor', light.horizonColor); setVec3(programs.ocean, 'uZenithColor', light.zenithColor);
    setVec3(programs.ocean, 'uShallowColor', light.shallowWater); setVec3(programs.ocean, 'uDeepColor', light.deepWater);
    setVec3(programs.ocean, 'uBeaconPos', lm.lighthouse); setVec3(programs.ocean, 'uRunwayCenter', [25, 0, -820]); setVec3(programs.ocean, 'uRunwayDir', [-0.1736, 0, -0.9848]);
    setVec3(programs.ocean, 'uAircraftPos', ac.pos); setFloat(programs.ocean, 'uAircraftOnWater', ac.onWater ? 1.0 : 0.0);
    setFloat(programs.ocean, 'uTime', weather.time); setFloat(programs.ocean, 'uWaveAmp', light.waveAmp); setFloat(programs.ocean, 'uStormMix', light.stormMix); setFloat(programs.ocean, 'uLightning', light.lightning);
    gl.bindVertexArray(staticMeshes.ocean.vao); gl.drawElements(gl.TRIANGLES, staticMeshes.ocean.count, gl.UNSIGNED_INT, 0);

    const basis = computeAircraftBasis(ac.heading, ac.pitch, ac.roll), acModel = mat4FromBasis(ac.pos, basis.right, basis.up, basis.forward);
    const af = AIRFRAMES.find((a) => a.id === (ac.airframeId || mission.selectedAirframe)) || AIRFRAMES[0];
    setSceneUniforms(programs.aircraft, viewProj, acModel, cam, light, weather.time);
    setVec3(programs.aircraft, 'uLiveryPrimary', af.primary);
    setVec3(programs.aircraft, 'uLiveryTrim', af.trim);
    const body = cameraMode === 'cockpit' ? staticMeshes.cockpitNose : staticMeshes.aircraft;
    gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.count, gl.UNSIGNED_INT, 0);

    const propSpin = mat4Identity(), cs = Math.cos(ac.propAngle), sn = Math.sin(ac.propAngle);
    propSpin[0] = cs; propSpin[1] = sn; propSpin[4] = -sn; propSpin[5] = cs; propSpin[13] = 0.08; propSpin[14] = -2.48;
    if (cameraMode !== 'cockpit') {
      setMat4(programs.aircraft, 'uModel', mat4Multiply(acModel, propSpin));
      gl.bindVertexArray(staticMeshes.propeller.vao); gl.drawElements(gl.TRIANGLES, staticMeshes.propeller.count, gl.UNSIGNED_INT, 0);
    }

    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    setSceneUniforms(programs.fx, viewProj, mat4Identity(), cam, light, weather.time);
    setFloat(programs.fx, 'uMode', 0.0);
    gl.bindVertexArray(staticMeshes.clouds.vao); gl.drawElements(gl.TRIANGLES, staticMeshes.clouds.count, gl.UNSIGNED_INT, 0);

    if (cameraMode !== 'cockpit') {
      setFloat(programs.fx, 'uMode', 1.0);
      setMat4(programs.fx, 'uModel', mat4Multiply(acModel, propSpin));
      gl.bindVertexArray(staticMeshes.propBlur.vao); gl.drawElements(gl.TRIANGLES, staticMeshes.propBlur.count, gl.UNSIGNED_INT, 0);
      setMat4(programs.fx, 'uModel', mat4Identity());
    }

    const glowB = new MeshBuilder();
    if (mission.activeMissionId === 'ring-run') {
      for (let i = mission.currentRingIndex; i < Math.min(mission.rings.length, mission.currentRingIndex + 4); i++) {
        const rg = mission.rings[i], act = i === mission.currentRingIndex, f = norm3(rg.dir), r = norm3(cross3(f, Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u = norm3(cross3(r, f));
        for (let s = 0; s < 28; s++) {
          const a0 = (s / 28) * Math.PI * 2, a1 = ((s + 1) / 28) * Math.PI * 2;
          glowB.addBeam(add3(rg.pos, add3(scale3(r, Math.cos(a0) * rg.radius), scale3(u, Math.sin(a0) * rg.radius))), add3(rg.pos, add3(scale3(r, Math.cos(a1) * rg.radius), scale3(u, Math.sin(a1) * rg.radius))), act ? 1.05 : 0.72, act ? [1.0, 0.80, 0.22] : [1.0, 0.72, 0.34], act ? 0.96 : 0.38, 5);
        }
        if (act) for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          glowB.addBeam(add3(rg.pos, add3(scale3(r, Math.cos(a) * (rg.radius - 0.6)), scale3(u, Math.sin(a) * (rg.radius - 0.6)))), add3(rg.pos, add3(scale3(r, Math.cos(a) * (rg.radius - 3.2)), scale3(u, Math.sin(a) * (rg.radius - 3.2)))), 0.42, [1.0, 0.92, 0.65], 0.9, 4);
        }
      }
    }
    const [lx, ly, lz] = lm.lighthouse, beamA = 0.28 + weather.time * 0.14, lant = [lx, Math.max(7, ly - 2.0) + 42, lz];
    addVolumetricCone(glowB, lant, [lant[0] + Math.cos(beamA) * 240, lant[1] - 26, lant[2] + Math.sin(beamA) * 240], 1.2, 21.0, [1.0, 0.92, 0.62], 0.14 + light.stormMix * 0.18, 0.0, 10);
    if (cameraMode === 'chase') for (const tr of contrails) addVaporRibbon(glowB, tr, cam.eye, 0.06, 0.26, light.stormMix > 0.4 ? [0.76, 0.84, 0.94] : [0.98, 0.96, 0.90], light.stormMix > 0.4 ? 0.16 : 0.23);
    if (light.stormMix > 0.5 && light.lightning > 0.2) {
      const bolt = [[242, 228, -1180], [218, 182, -1180], [246, 142, -1180], [214, 96, -1180], [234, 46, -1180], [226, 2, -1180]];
      for (let i = 0; i < bolt.length - 1; i++) glowB.addBeam(bolt[i], bolt[i + 1], 1.9 - i * 0.20, [0.96, 0.99, 1.0], 0.98 * light.lightning, 4);
      glowB.addBeam(bolt[1], [174, 140, -1180], 0.95, [0.86, 0.94, 1.0], 0.84 * light.lightning, 4);
      glowB.addBeam([174, 140, -1180], [150, 102, -1180], 0.65, [0.80, 0.90, 1.0], 0.70 * light.lightning, 4);
      glowB.addBeam(bolt[2], [286, 108, -1180], 0.90, [0.86, 0.94, 1.0], 0.82 * light.lightning, 4);
      glowB.addBeam([286, 108, -1180], [312, 72, -1180], 0.60, [0.80, 0.90, 1.0], 0.66 * light.lightning, 4);
      glowB.addBeam(bolt[3], [186, 58, -1180], 0.70, [0.82, 0.92, 1.0], 0.72 * light.lightning, 4);
    }
    drawDyn(glowB, 1.0);

    const fireScale = Math.max(0.45, 1 - mission.wildfireContainment / 155), smokeB = new MeshBuilder();
    if (mission.wildfireContainment < 99) {
      for (let s = 0; s < 46; s++) {
        const u = s / 45, rise = 6 + u * 62, sz = (20 + u * 34) * fireScale;
        addQuadSprite(smokeB, [wf.center[0] + Math.pow(u, 1.3) * 28 + Math.sin(u * 4.5 + weather.time * 0.6) * 4.5, wf.center[1] + rise, wf.center[2] - Math.pow(u, 1.2) * 10 + Math.cos(u * 3.8 + s * 0.4) * 3.5], camR, camU, sz, sz * 0.88, u < 0.28 ? [0.46, 0.25, 0.14] : [0.22, 0.22, 0.25], 0.36 * (1 - u * 0.72));
      }
    }
    if (ac.dropping || mission.dropActiveTimer > 0) {
      for (let st = 0; st < 14; st++) {
        const a = (st / 14) * Math.PI * 2, rad = 4 + (st % 4) * 3.5;
        addQuadSprite(smokeB, [wf.center[0] - 2 + Math.cos(a) * rad, wf.center[1] + 5 + (st % 4) * 2.6, wf.center[2] + 2 + Math.sin(a) * rad], camR, camU, 10 + (st % 3) * 3.2, 9 + (st % 3) * 2.8, [0.97, 0.99, 1.0], 0.40);
      }
    }
    if (ac.onWater && ac.speed > 10) for (let w = 0; w < 10; w++) {
      const wp = add3(ac.pos, add3(scale3(basis.right, w % 2 === 0 ? -1.2 : 1.2), scale3(basis.forward, -2.5 - w * 1.6)));
      addQuadSprite(smokeB, [wp[0], 1.2 + w * 0.25, wp[2]], camR, camU, 3.2 + w * 0.6, 2.4 + w * 0.4, [0.94, 0.98, 1.0], 0.48);
    }
    if (light.stormMix > 0.5 && light.lightning > 0.2) {
      addQuadSprite(smokeB, [235, 218, -1190], camR, camU, 190, 56, [0.85, 0.92, 1.0], 0.34 * light.lightning);
      addQuadSprite(smokeB, [226, 6, -1178], camR, camU, 68, 24, [0.88, 0.96, 1.0], 0.65 * light.lightning);
    }
    if (cameraMode === 'chase') {
      addQuadSprite(smokeB, add3(ac.pos, add3(scale3(basis.right, -5.28), add3(scale3(basis.up, 1.48), scale3(basis.forward, 0.82)))), camR, camU, 0.88, 0.88, [1.0, 0.24, 0.18], 0.38);
      addQuadSprite(smokeB, add3(ac.pos, add3(scale3(basis.right, 5.28), add3(scale3(basis.up, 1.48), scale3(basis.forward, 0.82)))), camR, camU, 0.88, 0.88, [0.22, 1.0, 0.50], 0.38);
    }
    drawDyn(smokeB, 2.0);

    if (ac.dropping || mission.dropActiveTimer > 0) {
      const dropB = new MeshBuilder();
      for (let d = 0; d < 32; d++) {
        const t = d / 31, lat = ((d % 7) - 3) * (1.7 + t * 2.2);
        addQuadSprite(dropB, [wf.center[0] - 14 + t * 12 + lat * 0.72, wf.center[1] + 26 - Math.pow(t, 1.2) * 22, wf.center[2] + 18 - t * 16 + lat * 0.58], camR, camU, 3.6 + t * 7.8, 9.5 + t * 9.0, d % 2 === 0 ? [0.97, 0.99, 1.0] : [0.76, 0.94, 1.0], 0.48 * (1 - t * 0.26));
      }
      for (let s = 0; s < 18; s++) {
        const t = (s + 0.5) / 18, lat = (s % 2 === 0 ? 1 : -1) * (5 + (s % 5) * 2.4);
        addQuadSprite(dropB, [wf.center[0] - 13 + t * 11 + lat * 0.75, wf.center[1] + 25 - t * 19, wf.center[2] + 17 - t * 15 + lat * 0.55], camR, camU, 2.0, 8.8, [1.0, 1.0, 1.0], 0.56);
      }
      drawDyn(dropB, 4.0);
    }

    if (mission.wildfireContainment < 99) {
      const fireB = new MeshBuilder();
      for (let f = 0; f < 34; f++) {
        const ang = (f / 34) * Math.PI * 2 + f * 0.65, rad = 6.5 + (f % 5) * 6.8;
        addQuadSprite(fireB, [wf.center[0] + Math.cos(ang) * rad, wf.center[1] + 5.5 + (f % 4) * 2.4 + Math.sin(weather.time * 6.5 + f * 1.3) * 1.2, wf.center[2] + Math.sin(ang) * rad], camR, camU, (5.5 + (f % 3) * 1.6) * fireScale, (13 + (f % 4) * 3.0) * fireScale, [1.0, 0.85, 0.62], 0.66);
      }
      for (let e = 0; e < 12; e++) {
        const rise = (weather.time * 12 + e * 2.5) % 16;
        addQuadSprite(fireB, [wf.center[0] + Math.sin(e * 3.1 + rise * 0.16) * 16, wf.center[1] + 7 + rise, wf.center[2] + Math.cos(e * 2.7 + rise * 0.14) * 16], camR, camU, 1.0, 1.4, [1.0, 0.86, 0.36], 0.90);
      }
      drawDyn(fireB, 3.0, true);
    }

    gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  }

  return {
    renderFrame,
    snapCamera: (ac, cameraMode) => { camState.initialized = false; computeCamera(ac, cameraMode); },
    projectPoint: (worldPos, width, height) => projectWorldToScreen(worldPos, camState.lastViewProj, width, height),
  };
}
