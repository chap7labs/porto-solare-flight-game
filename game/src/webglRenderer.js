import { add3, computeAircraftBasis, cross3, mat4FromBasis, mat4Identity, mat4Invert, mat4LookAt, mat4Multiply, mat4Perspective, norm3, projectWorldToScreen, scale3, sub3 } from './math3d.js';
import { buildBiplaneSeaplaneMesh, buildBuoyRunwayMesh, buildCloudLayerMesh, buildCockpitNoseMesh, buildDistantMountainsMesh, buildForestMesh, buildHarborVillageMesh, buildOceanMesh, buildPropBlurMesh, buildPropellerMesh, buildSailboatsMesh, buildSeaArchMesh, buildTerrainMesh, MeshBuilder } from './meshes.js';
import { getWildfireSite, getWorldLandmarks } from './world.js';
import { getWeatherLighting } from './weather.js';

function compileShader(gl, type, source, path) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile error (${path}): ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function linkProgram(gl, vertSrc, fragSrc, name) {
  const prog = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc, `${name}.vert`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc, `${name}.frag`);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program link error (${name}): ${gl.getProgramInfoLog(prog)}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

function uploadMesh(gl, data) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const bindAttr = (loc, arr, size) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  bindAttr(0, data.positions, 3);
  bindAttr(1, data.normals, 3);
  bindAttr(2, data.colors, 3);
  bindAttr(3, data.mats, 1);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: data.indices.length };
}

function createDynamicFxBuffer(gl) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const makeBuf = (loc, size) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  const posBuf = makeBuf(0, 3), normBuf = makeBuf(1, 3), colBuf = makeBuf(2, 3), alphaBuf = makeBuf(3, 1);
  const ibo = gl.createBuffer();
  gl.bindVertexArray(null);
  return { vao, posBuf, normBuf, colBuf, alphaBuf, ibo };
}

function updateDynamicFxBuffer(gl, dyn, arrays) {
  gl.bindVertexArray(dyn.vao);
  const upload = (buf, arr) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); };
  upload(dyn.posBuf, arrays.positions);
  upload(dyn.normBuf, arrays.normals);
  upload(dyn.colBuf, arrays.colors);
  upload(dyn.alphaBuf, arrays.mats);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dyn.ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, arrays.indices, gl.DYNAMIC_DRAW);
  gl.bindVertexArray(null);
  return arrays.indices.length;
}

export async function createWebGLRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2 context unavailable');

  const shaderNames = ['sky', 'ocean', 'terrain', 'aircraft', 'fx'];
  const sources = await Promise.all(
    shaderNames.flatMap((n) => [fetch(`./shaders/${n}.vert`).then((r) => r.text()), fetch(`./shaders/${n}.frag`).then((r) => r.text())])
  );
  const programs = {};
  shaderNames.forEach((n, i) => { programs[n] = linkProgram(gl, sources[i * 2], sources[i * 2 + 1], n); });

  const staticMeshes = {
    mountains: uploadMesh(gl, buildDistantMountainsMesh()),
    terrain: uploadMesh(gl, buildTerrainMesh()),
    seaArch: uploadMesh(gl, buildSeaArchMesh()),
    village: uploadMesh(gl, buildHarborVillageMesh()),
    sailboats: uploadMesh(gl, buildSailboatsMesh()),
    forest: uploadMesh(gl, buildForestMesh()),
    buoys: uploadMesh(gl, buildBuoyRunwayMesh()),
    ocean: uploadMesh(gl, buildOceanMesh()),
    aircraft: uploadMesh(gl, buildBiplaneSeaplaneMesh()),
    propeller: uploadMesh(gl, buildPropellerMesh()),
    propBlur: uploadMesh(gl, buildPropBlurMesh()),
    cockpitNose: uploadMesh(gl, buildCockpitNoseMesh()),
    clouds: uploadMesh(gl, buildCloudLayerMesh()),
  };

  const skyVao = gl.createVertexArray();
  const dynFx = createDynamicFxBuffer(gl);
  const camState = { pos: [0, 44, -85], target: [0, 38, -140], initialized: false, lastViewProj: mat4Identity() };

  const setVec3 = (prog, name, v) => { const l = gl.getUniformLocation(prog, name); if (l) gl.uniform3f(l, v[0], v[1], v[2]); };
  const setFloat = (prog, name, x) => { const l = gl.getUniformLocation(prog, name); if (l) gl.uniform1f(l, x); };
  const setMat4 = (prog, name, m) => { const l = gl.getUniformLocation(prog, name); if (l) gl.uniformMatrix4fv(l, false, m); };

  function setSceneUniforms(prog, viewProj, model, cam, light, time) {
    gl.useProgram(prog);
    setMat4(prog, 'uViewProj', viewProj);
    setMat4(prog, 'uModel', model);
    setVec3(prog, 'uCamPos', cam.eye);
    setVec3(prog, 'uSunDir', light.sunDir);
    setVec3(prog, 'uSunColor', light.sunColor);
    setVec3(prog, 'uHorizonColor', light.horizonColor);
    setVec3(prog, 'uSkyAmbient', light.skyAmbient);
    setFloat(prog, 'uStormMix', light.stormMix);
    setFloat(prog, 'uTime', time);
  }

  function computeCamera(ac, cameraMode) {
    const basis = computeAircraftBasis(ac.heading, ac.pitch, ac.roll);
    if (cameraMode === 'cockpit') {
      const eye = add3(ac.pos, add3(scale3(basis.up, 1.16), scale3(basis.forward, 0.04)));
      const target = add3(eye, add3(scale3(basis.forward, 65), scale3(basis.up, -11.4)));
      return { eye, target, up: basis.up, fov: (62 * Math.PI) / 180 };
    }
    if (cameraMode === 'dock') {
      return { eye: [-69.5, 4.0, -764.5], target: [-93.5, 3.8, -746.5], up: [0, 1, 0], fov: (52 * Math.PI) / 180 };
    }
    const desiredEye = add3(ac.pos, add3(scale3(basis.forward, -15.4), add3(scale3(basis.up, 4.6), [0, 1.1, 0])));
    desiredEye[1] = Math.max(2.6, desiredEye[1]);
    const desiredTarget = add3(ac.pos, add3(scale3(basis.forward, 26), scale3(basis.up, 1.2)));
    if (!camState.initialized || cameraMode === 'snap') {
      camState.pos = [...desiredEye];
      camState.target = [...desiredTarget];
      camState.initialized = true;
    } else {
      for (let i = 0; i < 3; i++) {
        camState.pos[i] += (desiredEye[i] - camState.pos[i]) * 0.14;
        camState.target[i] += (desiredTarget[i] - camState.target[i]) * 0.14;
      }
    }
    return { eye: camState.pos, target: camState.target, up: norm3([basis.up[0] * 0.08, 1, basis.up[2] * 0.08]), fov: (60 * Math.PI) / 180 };
  }

  function snapCamera(ac, cameraMode) {
    camState.initialized = false;
    computeCamera(ac, cameraMode);
  }

  function addVolumetricCone(builder, tip, end, r0, r1, color, a0, a1, sides = 10) {
    const axis = sub3(end, tip), len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len < 1e-3) return;
    const dir = [axis[0] / len, axis[1] / len, axis[2] / len];
    const u = norm3(cross3(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const v = norm3(cross3(dir, u));
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2, t1 = ((i + 1) / sides) * Math.PI * 2;
      const o0 = [u[0] * Math.cos(t0) + v[0] * Math.sin(t0), u[1] * Math.cos(t0) + v[1] * Math.sin(t0), u[2] * Math.cos(t0) + v[2] * Math.sin(t0)];
      const o1 = [u[0] * Math.cos(t1) + v[0] * Math.sin(t1), u[1] * Math.cos(t1) + v[1] * Math.sin(t1), u[2] * Math.cos(t1) + v[2] * Math.sin(t1)];
      const n = norm3(o0);
      const i0 = builder.pushVertex(add3(tip, scale3(o0, r0)), n, color, a0);
      const i1 = builder.pushVertex(add3(tip, scale3(o1, r0)), n, color, a0);
      const i2 = builder.pushVertex(add3(end, scale3(o1, r1)), n, color, a1);
      const i3 = builder.pushVertex(add3(end, scale3(o0, r1)), n, color, a1);
      builder.indices.push(i0, i1, i2, i0, i2, i3);
    }
  }

  function addVaporRibbon(builder, trail, camPos, minW, maxW, color, maxAlpha) {
    if (trail.length < 2) return;
    const n = trail.length, verts = [];
    for (let i = 0; i < n; i++) {
      const p = trail[i], prev = trail[Math.max(0, i - 1)], next = trail[Math.min(n - 1, i + 1)];
      const tan = norm3(sub3(next, prev)), toCam = norm3(sub3(camPos, p)), side = norm3(cross3(tan, toCam));
      const t = i / (n - 1), w = (minW + (1 - t) * (maxW - minW)) * 0.5, off = scale3(side, w);
      verts.push([builder.pushVertex(sub3(p, off), toCam, color, t * t * maxAlpha), builder.pushVertex(add3(p, off), toCam, color, t * t * maxAlpha)]);
    }
    for (let i = 0; i < n - 1; i++) {
      const [aL, aR] = verts[i], [bL, bR] = verts[i + 1];
      builder.indices.push(aL, aR, bR, aL, bR, bL);
    }
  }

  function addBillboardQuad(builder, center, camRight, camUp, sizeW, sizeH, color, alpha) {
    const rx = scale3(camRight, sizeW * 0.5), uy = scale3(camUp, sizeH * 0.5);
    const i0 = builder.pushVertex(sub3(sub3(center, rx), uy), [-1, -1, 0], color, alpha);
    const i1 = builder.pushVertex(sub3(add3(center, rx), uy), [1, -1, 0], color, alpha);
    const i2 = builder.pushVertex(add3(add3(center, rx), uy), [1, 1, 0], color, alpha);
    const i3 = builder.pushVertex(add3(sub3(center, rx), uy), [-1, 1, 0], color, alpha);
    builder.indices.push(i0, i1, i2, i0, i2, i3);
  }

  function buildRingGeometry(builder, center, dir, radius, color, alpha, isActive) {
    const f = norm3(dir), r = norm3(cross3(f, Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u = norm3(cross3(r, f));
    const segs = 28, tube = isActive ? 1.05 : 0.72;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      builder.addBeam(
        add3(center, add3(scale3(r, Math.cos(a0) * radius), scale3(u, Math.sin(a0) * radius))),
        add3(center, add3(scale3(r, Math.cos(a1) * radius), scale3(u, Math.sin(a1) * radius))),
        tube, color, alpha, 5
      );
    }
    if (isActive) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        builder.addBeam(
          add3(center, add3(scale3(r, Math.cos(a) * (radius - 0.6)), scale3(u, Math.sin(a) * (radius - 0.6)))),
          add3(center, add3(scale3(r, Math.cos(a) * (radius - 3.2)), scale3(u, Math.sin(a) * (radius - 3.2)))),
          0.42, [1.0, 0.92, 0.65], 0.9, 4
        );
      }
    }
  }

  function renderFrame(state) {
    const { ac, weather, mission, cameraMode, contrails } = state;
    const width = canvas.width, height = canvas.height;
    gl.viewport(0, 0, width, height);

    const light = getWeatherLighting(weather);
    const cam = computeCamera(ac, cameraMode);
    const camForward = norm3(sub3(cam.target, cam.eye)), camRight = norm3(cross3(camForward, cam.up)), camUp = norm3(cross3(camRight, camForward));
    const proj = mat4Perspective(cam.fov, width / height, 0.35, 3800);
    const viewProj = mat4Multiply(proj, mat4LookAt(cam.eye, cam.target, cam.up));
    camState.lastViewProj = viewProj;

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // 1. Sky
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const pSky = programs.sky;
    gl.useProgram(pSky);
    setMat4(pSky, 'uInvViewProj', mat4Invert(viewProj));
    setVec3(pSky, 'uCamPos', cam.eye);
    setVec3(pSky, 'uSunDir', light.sunDir);
    setVec3(pSky, 'uZenithColor', light.zenithColor);
    setVec3(pSky, 'uMidSkyColor', light.midSkyColor);
    setVec3(pSky, 'uHorizonColor', light.horizonColor);
    setVec3(pSky, 'uSunColor', light.sunColor);
    setFloat(pSky, 'uStormMix', light.stormMix);
    setFloat(pSky, 'uLightning', light.lightning);
    setFloat(pSky, 'uTime', weather.time);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // 2. Terrain & Landmarks
    const wf = getWildfireSite(), lm = getWorldLandmarks();
    const pTer = programs.terrain;
    setSceneUniforms(pTer, viewProj, mat4Identity(), cam, light, weather.time);
    setVec3(pTer, 'uFirePos', wf.center);
    setFloat(pTer, 'uFireIntensity', mission.wildfireContainment < 99 ? 1.0 : 0.0);
    for (const key of ['mountains', 'terrain', 'seaArch', 'village', 'sailboats', 'forest', 'buoys']) {
      gl.bindVertexArray(staticMeshes[key].vao);
      gl.drawElements(gl.TRIANGLES, staticMeshes[key].count, gl.UNSIGNED_INT, 0);
    }

    // 3. Ocean
    const pOcean = programs.ocean;
    gl.useProgram(pOcean);
    setMat4(pOcean, 'uViewProj', viewProj);
    setVec3(pOcean, 'uCamPos', cam.eye);
    setVec3(pOcean, 'uSunDir', light.sunDir);
    setVec3(pOcean, 'uSunColor', light.sunColor);
    setVec3(pOcean, 'uHorizonColor', light.horizonColor);
    setVec3(pOcean, 'uZenithColor', light.zenithColor);
    setVec3(pOcean, 'uShallowColor', light.shallowWater);
    setVec3(pOcean, 'uDeepColor', light.deepWater);
    setVec3(pOcean, 'uBeaconPos', lm.lighthouse);
    setVec3(pOcean, 'uRunwayCenter', [25, 0, -820]);
    setVec3(pOcean, 'uRunwayDir', [-0.1736, 0, -0.9848]);
    setVec3(pOcean, 'uAircraftPos', ac.pos);
    setFloat(pOcean, 'uAircraftOnWater', ac.onWater ? 1.0 : 0.0);
    setFloat(pOcean, 'uTime', weather.time);
    setFloat(pOcean, 'uWaveAmp', light.waveAmp);
    setFloat(pOcean, 'uStormMix', light.stormMix);
    setFloat(pOcean, 'uLightning', light.lightning);
    gl.bindVertexArray(staticMeshes.ocean.vao);
    gl.drawElements(gl.TRIANGLES, staticMeshes.ocean.count, gl.UNSIGNED_INT, 0);

    // 4. Aircraft
    const basis = computeAircraftBasis(ac.heading, ac.pitch, ac.roll);
    const acModel = mat4FromBasis(ac.pos, basis.right, basis.up, basis.forward);
    const pAir = programs.aircraft;
    setSceneUniforms(pAir, viewProj, acModel, cam, light, weather.time);
    const bodyMesh = cameraMode === 'cockpit' ? staticMeshes.cockpitNose : staticMeshes.aircraft;
    gl.bindVertexArray(bodyMesh.vao);
    gl.drawElements(gl.TRIANGLES, bodyMesh.count, gl.UNSIGNED_INT, 0);

    const propSpin = mat4Identity(), cs = Math.cos(ac.propAngle), sn = Math.sin(ac.propAngle);
    propSpin[0] = cs; propSpin[1] = sn; propSpin[4] = -sn; propSpin[5] = cs;
    propSpin[13] = 0.08; propSpin[14] = -2.48;
    if (cameraMode !== 'cockpit') {
      setMat4(pAir, 'uModel', mat4Multiply(acModel, propSpin));
      gl.bindVertexArray(staticMeshes.propeller.vao);
      gl.drawElements(gl.TRIANGLES, staticMeshes.propeller.count, gl.UNSIGNED_INT, 0);
    }

    // 5. Clouds, Rings, Vapor Ribbons, Lightning
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    const pFx = programs.fx;
    setSceneUniforms(pFx, viewProj, mat4Identity(), cam, light, weather.time);
    setFloat(pFx, 'uMode', 0.0);
    gl.bindVertexArray(staticMeshes.clouds.vao);
    gl.drawElements(gl.TRIANGLES, staticMeshes.clouds.count, gl.UNSIGNED_INT, 0);

    if (cameraMode !== 'cockpit') {
      setFloat(pFx, 'uMode', 1.0);
      setMat4(pFx, 'uModel', mat4Multiply(acModel, propSpin));
      gl.bindVertexArray(staticMeshes.propBlur.vao);
      gl.drawElements(gl.TRIANGLES, staticMeshes.propBlur.count, gl.UNSIGNED_INT, 0);
      setMat4(pFx, 'uModel', mat4Identity());
    }

    const glowBuilder = new MeshBuilder();
    if (mission.activeMissionId === 'ring-run') {
      for (let i = mission.currentRingIndex; i < Math.min(mission.rings.length, mission.currentRingIndex + 4); i++) {
        const ring = mission.rings[i], isNext = i === mission.currentRingIndex;
        buildRingGeometry(glowBuilder, ring.pos, ring.dir, ring.radius, isNext ? [1.0, 0.80, 0.22] : [1.0, 0.72, 0.34], isNext ? 0.96 : 0.38, isNext);
      }
    }
    const [lx, ly, lz] = lm.lighthouse, beamAngle = 0.28 + weather.time * 0.14;
    const lanternPos = [lx, Math.max(7, ly - 2.0) + 42, lz];
    addVolumetricCone(glowBuilder, lanternPos, [lanternPos[0] + Math.cos(beamAngle) * 240, lanternPos[1] - 26, lanternPos[2] + Math.sin(beamAngle) * 240], 1.2, 21.0, [1.0, 0.92, 0.62], 0.14 + light.stormMix * 0.18, 0.0, 10);

    if (cameraMode === 'chase') {
      const vaporCol = light.stormMix > 0.4 ? [0.76, 0.84, 0.94] : [0.98, 0.96, 0.90];
      for (const trail of contrails) addVaporRibbon(glowBuilder, trail, cam.eye, 0.06, 0.26, vaporCol, light.stormMix > 0.4 ? 0.16 : 0.23);
    }
    if (light.stormMix > 0.5 && light.lightning > 0.2) {
      const bolt = [[240, 225, -1180], [218, 178, -1180], [248, 138, -1180], [212, 92, -1180], [232, 32, -1180]];
      for (let i = 0; i < bolt.length - 1; i++) glowBuilder.addBeam(bolt[i], bolt[i + 1], 2.1 - i * 0.22, [0.95, 0.98, 1.0], 0.98 * light.lightning, 4);
      glowBuilder.addBeam(bolt[1], [176, 134, -1180], 1.1, [0.85, 0.92, 1.0], 0.82 * light.lightning, 4);
      glowBuilder.addBeam(bolt[2], [288, 96, -1180], 1.1, [0.85, 0.92, 1.0], 0.82 * light.lightning, 4);
    }
    const glowCount = updateDynamicFxBuffer(gl, dynFx, glowBuilder.toArrays());
    if (glowCount > 0) {
      setFloat(pFx, 'uMode', 1.0);
      gl.bindVertexArray(dynFx.vao);
      gl.drawElements(gl.TRIANGLES, glowCount, gl.UNSIGNED_INT, 0);
    }

    // 6a. Anchored Smoke Plume, Steam, Water-Skim Spray & Halos (uMode = 2)
    const fireScale = Math.max(0.45, 1 - mission.wildfireContainment / 155);
    const smokeBuilder = new MeshBuilder();
    if (mission.wildfireContainment < 99) {
      for (let s = 0; s < 46; s++) {
        const u = s / 45, rise = 6 + u * 62;
        const driftX = Math.pow(u, 1.3) * 28 + Math.sin(u * 4.5 + weather.time * 0.6) * 4.5;
        const driftZ = -Math.pow(u, 1.2) * 10 + Math.cos(u * 3.8 + s * 0.4) * 3.5;
        const size = (20 + u * 34) * fireScale;
        const col = u < 0.28 ? [0.46, 0.25, 0.14] : [0.22, 0.22, 0.25];
        addBillboardQuad(smokeBuilder, [wf.center[0] + driftX, wf.center[1] + rise, wf.center[2] + driftZ], camRight, camUp, size, size * 0.88, col, 0.36 * (1 - u * 0.72));
      }
    }
    if (ac.dropping || mission.dropActiveTimer > 0) {
      for (let st = 0; st < 14; st++) {
        const a = (st / 14) * Math.PI * 2, rad = 4 + (st % 4) * 3.5;
        const spPos = [wf.center[0] - 2 + Math.cos(a) * rad, wf.center[1] + 5 + (st % 4) * 2.6, wf.center[2] + 2 + Math.sin(a) * rad];
        addBillboardQuad(smokeBuilder, spPos, camRight, camUp, 11 + (st % 3) * 3.5, 10 + (st % 3) * 3, [0.98, 0.99, 1.0], 0.48);
      }
    }
    if (ac.onWater && ac.speed > 10) {
      for (let w = 0; w < 10; w++) {
        const wp = add3(ac.pos, add3(scale3(basis.right, w % 2 === 0 ? -1.2 : 1.2), scale3(basis.forward, -2.5 - w * 1.6)));
        addBillboardQuad(smokeBuilder, [wp[0], 1.2 + w * 0.25, wp[2]], camRight, camUp, 3.2 + w * 0.6, 2.4 + w * 0.4, [0.94, 0.98, 1.0], 0.48);
      }
    }
    if (light.stormMix > 0.5 && light.lightning > 0.2) {
      addBillboardQuad(smokeBuilder, [235, 205, -1190], camRight, camUp, 230, 140, [0.85, 0.92, 1.0], 0.62 * light.lightning);
      addBillboardQuad(smokeBuilder, [225, 160, -1188], camRight, camUp, 175, 145, [0.80, 0.88, 1.0], 0.42 * light.lightning);
    }
    if (cameraMode === 'chase') {
      const pL = add3(ac.pos, add3(scale3(basis.right, -5.28), add3(scale3(basis.up, 1.48), scale3(basis.forward, 0.82))));
      const sL = add3(ac.pos, add3(scale3(basis.right, 5.28), add3(scale3(basis.up, 1.48), scale3(basis.forward, 0.82))));
      addBillboardQuad(smokeBuilder, pL, camRight, camUp, 0.88, 0.88, [1.0, 0.24, 0.18], 0.38);
      addBillboardQuad(smokeBuilder, sL, camRight, camUp, 0.88, 0.88, [0.22, 1.0, 0.50], 0.38);
    }
    const smokeCount = updateDynamicFxBuffer(gl, dynFx, smokeBuilder.toArrays());
    if (smokeCount > 0) {
      setFloat(pFx, 'uMode', 2.0);
      gl.bindVertexArray(dynFx.vao);
      gl.drawElements(gl.TRIANGLES, smokeCount, gl.UNSIGNED_INT, 0);
    }

    // 6b. Falling Water-Drop Curtain & Droplet Streaks directly onto Monte Pino fire core (uMode = 4)
    if (ac.dropping || mission.dropActiveTimer > 0) {
      const dropBuilder = new MeshBuilder();
      for (let d = 0; d < 34; d++) {
        const t = d / 33, lat = ((d % 7) - 3) * (1.8 + t * 2.4);
        const dropPos = [
          wf.center[0] - 14 + t * 12 + lat * 0.72,
          wf.center[1] + 26 - Math.pow(t, 1.2) * 22,
          wf.center[2] + 18 - t * 16 + lat * 0.58,
        ];
        const wCol = d % 2 === 0 ? [0.97, 0.99, 1.0] : [0.78, 0.95, 1.0];
        addBillboardQuad(dropBuilder, dropPos, camRight, camUp, 5.5 + t * 8.5, 11.0 + t * 10.0, wCol, 0.78 * (1 - t * 0.16));
      }
      for (let s = 0; s < 16; s++) {
        const t = (s + 0.5) / 16, lat = (s % 2 === 0 ? 1 : -1) * (6 + (s % 5) * 2.5);
        const dropPos = [
          wf.center[0] - 13 + t * 11 + lat * 0.75,
          wf.center[1] + 25 - t * 19,
          wf.center[2] + 17 - t * 15 + lat * 0.55,
        ];
        addBillboardQuad(dropBuilder, dropPos, camRight, camUp, 2.4, 9.5, [1.0, 1.0, 1.0], 0.82);
      }
      const dropCount = updateDynamicFxBuffer(gl, dynFx, dropBuilder.toArrays());
      if (dropCount > 0) {
        setFloat(pFx, 'uMode', 4.0);
        gl.bindVertexArray(dynFx.vao);
        gl.drawElements(gl.TRIANGLES, dropCount, gl.UNSIGNED_INT, 0);
      }
    }

    // 6c. Additive Tapered Wildfire Flame Tongues & Tightly Clustered Embers (uMode = 3)
    if (mission.wildfireContainment < 99) {
      const fireBuilder = new MeshBuilder();
      for (let f = 0; f < 34; f++) {
        const ang = (f / 34) * Math.PI * 2 + f * 0.65, rad = 6.5 + (f % 5) * 6.8;
        const fx = wf.center[0] + Math.cos(ang) * rad, fz = wf.center[2] + Math.sin(ang) * rad;
        const fy = wf.center[1] + 5.5 + (f % 4) * 2.4 + Math.sin(weather.time * 6.5 + f * 1.3) * 1.2;
        addBillboardQuad(fireBuilder, [fx, fy, fz], camRight, camUp, (5.5 + (f % 3) * 1.6) * fireScale, (13 + (f % 4) * 3.0) * fireScale, [1.0, 0.85, 0.62], 0.66);
      }
      for (let e = 0; e < 12; e++) {
        const rise = (weather.time * 12 + e * 2.5) % 16;
        const ex = wf.center[0] + Math.sin(e * 3.1 + rise * 0.16) * 16;
        const ey = wf.center[1] + 7 + rise;
        const ez = wf.center[2] + Math.cos(e * 2.7 + rise * 0.14) * 16;
        addBillboardQuad(fireBuilder, [ex, ey, ez], camRight, camUp, 1.0, 1.4, [1.0, 0.86, 0.36], 0.90);
      }
      const fireCount = updateDynamicFxBuffer(gl, dynFx, fireBuilder.toArrays());
      if (fireCount > 0) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        setFloat(pFx, 'uMode', 3.0);
        gl.bindVertexArray(dynFx.vao);
        gl.drawElements(gl.TRIANGLES, fireCount, gl.UNSIGNED_INT, 0);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  return {
    renderFrame,
    snapCamera,
    projectPoint: (worldPos, width, height) => projectWorldToScreen(worldPos, camState.lastViewProj, width, height),
  };
}
