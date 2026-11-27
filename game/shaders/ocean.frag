#version 300 es
precision highp float;

in vec3 vWorldPos;
in float vWaveH;
out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizonColor;
uniform vec3 uZenithColor;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uBeaconPos;
uniform vec3 uRunwayCenter;
uniform vec3 uRunwayDir;
uniform vec3 uAircraftPos;
uniform float uAircraftOnWater;
uniform float uTime;
uniform float uWaveAmp;
uniform float uStormMix;
uniform float uLightning;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.2);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

float shorelineDistance(vec2 p) {
  float dArchW = length(p - vec2(115.0, -330.0)) - 46.0, dArchE = length(p - vec2(235.0, -380.0)) - 48.0;
  float dHarbor = length((p - vec2(-325.0, -830.0)) * vec2(0.84, 1.12)) - 192.0;
  float dQuay = max(abs(p.x + 172.0) - 38.0, abs(p.y + 792.0) - 22.0), dPier = max(abs(p.x + 132.0) - 24.0, abs(p.y + 784.0) - 5.5);
  float dLight = length(p - vec2(-188.0, -545.0)) - 40.0, dPine = length((p - vec2(375.0, -620.0)) * vec2(0.95, 0.85)) - 205.0;
  float dSouth = length(p - vec2(-295.0, 185.0)) - 125.0, dEast = length(p - vec2(335.0, -105.0)) - 96.0;
  return min(min(min(dArchW, dArchE), min(dHarbor, min(dQuay, dPier))), min(min(dLight, dPine), min(dSouth, dEast)));
}

vec3 computeWaveNormal(vec2 p, float t, float dist) {
  float atten = 1.0 / (1.0 + dist * 0.00055);
  float sx = cos(p.x * 0.065 + p.y * 0.042 + t * 1.4) * 0.088 + cos(p.x * 0.14 - p.y * 0.11 + t * 2.0) * 0.058 + cos(p.x * 0.18 - p.y * 0.23 + t * 2.4) * 0.048;
  float sz = sin(p.x * 0.055 - p.y * 0.075 + t * 1.3) * 0.088 + sin(p.x * 0.12 + p.y * 0.16 - t * 1.8) * 0.058 + sin(p.x * 0.21 + p.y * 0.17 - t * 2.1) * 0.048;
  float r0 = noise2(p * 0.14 + vec2(t * 0.45, t * 0.32)), r1 = noise2(p * 0.42 + vec2(t * 0.85, -t * 0.52)), r2 = noise2(p * 0.95 + vec2(-t * 1.15, t * 0.78));
  float rx = (r0 - 0.5) * 0.12 + (r1 - 0.5) * 0.14 + (r2 - 0.5) * 0.09, rz = (r2 - 0.5) * 0.14 - (r1 - 0.5) * 0.09 + (r0 - 0.5) * 0.10;
  float scale = mix(0.95, 1.55, uStormMix) * max(uWaveAmp, 0.48) * atten;
  return normalize(vec3(-(sx + rx) * scale, 1.0, -(sz + rz) * scale));
}

void main() {
  vec3 viewVec = uCamPos - vWorldPos;
  float dist = length(viewVec);
  vec3 V = viewVec / max(dist, 0.001);
  vec3 N = computeWaveNormal(vWorldPos.xz, uTime, dist);
  vec3 L = normalize(uSunDir);

  float foamNoise = noise2(vWorldPos.xz * 0.28 + vec2(uTime * 0.32, -uTime * 0.24));
  float macroNoise = noise2(vWorldPos.xz * 0.055);
  float shore = shorelineDistance(vWorldPos.xz);
  float shoreD = shore + (foamNoise - 0.5) * 16.0 + (macroNoise - 0.5) * 24.0;
  float coveMask = 1.0 - smoothstep(-8.0, 56.0, shoreD);
  float midMask = 1.0 - smoothstep(28.0, 155.0, shoreD);

  vec3 shallowCol = mix(vec3(0.12, 0.78, 0.75), vec3(0.13, 0.48, 0.56), uStormMix);
  vec3 midCol = mix(vec3(0.07, 0.52, 0.65), vec3(0.09, 0.30, 0.43), uStormMix);
  vec3 waterBody = mix(uDeepColor, midCol, midMask);
  waterBody = mix(waterBody, shallowCol, coveMask);

  float waveFac = clamp((N.x * 0.6 + N.z * 0.8) * 1.4 + vWaveH * 0.35 + (macroNoise - 0.5) * 0.35, -1.0, 1.0);
  vec3 crestTint = mix(vec3(0.10, 0.62, 0.70), vec3(0.14, 0.34, 0.47), uStormMix);
  waterBody = mix(waterBody, crestTint, clamp(waveFac * 0.22 + 0.10, 0.0, 0.32));

  float ndotv = max(dot(N, V), 0.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);
  vec3 reflDir = reflect(-V, N);
  vec3 skyRefl = mix(uHorizonColor, uZenithColor, clamp(reflDir.y * 1.30, 0.0, 1.0));
  vec3 col = mix(waterBody, skyRefl, fresnel * mix(0.74, 0.85, uStormMix)) + vec3(0.025, 0.042, 0.068) * uStormMix;

  vec3 H = normalize(L + V);
  float ndoth = max(dot(N, H), 0.0);
  float specBroad = pow(ndoth, 36.0) * 0.22;
  float specMed = pow(ndoth, 130.0) * 0.42;
  float specGlint = pow(ndoth, 420.0) * 2.25;
  col += uSunColor * (specBroad + specMed + specGlint) * mix(1.0, 0.55, uStormMix);

  float shoreBand = smoothstep(11.0, 0.0, abs(shore - 1.5));
  float shoreWave = 0.5 + 0.5 * sin(shore * 0.72 - uTime * 2.6 + foamNoise * 3.2);
  float shoreFoam = shoreBand * smoothstep(0.36, 0.80, shoreWave * 0.6 + foamNoise * 0.55);
  float crestFoam = smoothstep(0.58, 1.12, vWaveH + foamNoise * 0.45) * mix(0.06, 0.38, uStormMix);

  vec2 boats[5];
  boats[0] = vec2(-128.0, -692.0); boats[1] = vec2(-96.0, -610.0); boats[2] = vec2(-82.0, -430.0); boats[3] = vec2(42.0, -475.0); boats[4] = vec2(-48.0, -798.0);
  for (int i = 0; i < 5; i++) {
    vec2 db = vWorldPos.xz - boats[i];
    float bShad = exp(-dot(db, db) * 0.025) * 0.36;
    float bRefl = exp(-dot(db - vec2(0.0, 4.0), db - vec2(0.0, 4.0)) * 0.022) * (0.4 + 0.6 * foamNoise);
    col *= (1.0 - bShad);
    col = mix(col, vec3(0.95, 0.90, 0.78), clamp(bRefl * 0.22 * (1.0 - uStormMix * 0.5), 0.0, 0.25));
  }

  float floatFoam = 0.0;
  if (uAircraftOnWater > 0.5) {
    vec2 dh = vWorldPos.xz - uAircraftPos.xz;
    float dPlane = length(dh);
    float deepHarbor = exp(-dPlane * 0.025) * 0.32;
    col = mix(col, vec3(0.05, 0.42, 0.56), deepHarbor * (1.0 - uStormMix));
    float contactShadow = exp(-dot(dh * vec2(0.32, 0.24), dh * vec2(0.32, 0.24)) * 0.42) * 0.56;
    col *= (1.0 - contactShadow);
    float reflMask = exp(-dot((dh - vec2(0.0, 2.0)) * vec2(0.38, 0.18), (dh - vec2(0.0, 2.0)) * vec2(0.38, 0.18))) * (0.5 + 0.5 * foamNoise);
    col = mix(col, vec3(0.76, 0.18, 0.13), clamp(reflMask * 0.36, 0.0, 0.40));
    floatFoam = exp(-abs(dPlane - 2.4) * 0.95) * smoothstep(0.28, 0.78, foamNoise) * 0.78;
  } else if (uAircraftPos.y < 140.0) {
    float altFade = exp(-max(0.0, uAircraftPos.y - 8.0) * 0.0085);
    vec2 shadowPos = uAircraftPos.xz - L.xz * min(uAircraftPos.y * 0.14, 9.0);
    vec2 sd = (vWorldPos.xz - shadowPos) * vec2(0.11, 0.17);
    float shadowMask = exp(-dot(sd, sd) * 1.15) * altFade * 0.46;
    col *= (1.0 - shadowMask);
    vec2 rd = (vWorldPos.xz - (uAircraftPos.xz + vec2(0.0, 2.0))) * vec2(0.13, 0.09);
    float planeRefl = exp(-dot(rd, rd) * 1.1) * altFade * (0.48 + 0.52 * foamNoise) * (1.0 - uStormMix * 0.45);
    col = mix(col, vec3(0.86, 0.34, 0.24), clamp(planeRefl * 0.26, 0.0, 0.28));
  }

  col = mix(col, vec3(0.96, 0.98, 1.0), clamp(shoreFoam * 0.82 + crestFoam + floatFoam, 0.0, 0.90));

  vec2 toRunway = vWorldPos.xz - uRunwayCenter.xz;
  float along = dot(toRunway, uRunwayDir.xz);
  float across = abs(dot(toRunway, vec2(-uRunwayDir.z, uRunwayDir.x)));
  if (abs(along) < 350.0 && across < 72.0) {
    float edgeGlow = exp(-abs(across - 32.0) * 0.14) * (0.45 + 0.55 * sin(along * 0.11 - uTime * 2.0));
    vec3 buoyCol = mix(vec3(1.0, 0.65, 0.25), vec3(0.28, 0.95, 0.72), step(0.0, dot(toRunway, vec2(-uRunwayDir.z, uRunwayDir.x))));
    col += buoyCol * edgeGlow * mix(0.14, 0.58, uStormMix);
  }

  float beaconDist = length(vWorldPos.xz - uBeaconPos.xz);
  col += vec3(1.0, 0.80, 0.42) * exp(-beaconDist * 0.014) * (0.5 + 0.5 * N.x) * mix(0.12, 0.44, uStormMix);

  if (uLightning > 0.01) {
    vec3 boltPos = vec3(226.0, 175.0, -1180.0);
    vec3 boltDir = normalize(boltPos - vWorldPos);
    float boltSpec = pow(max(dot(N, normalize(boltDir + V)), 0.0), 46.0);
    float strikeDist = length(vWorldPos.xz - vec2(226.0, -1180.0));
    float strikeHit = exp(-strikeDist * 0.011) * (0.7 + 0.3 * N.x);
    col += vec3(0.42, 0.62, 0.96) * uLightning * (fresnel * 0.42 + strikeHit * 1.15);
    col += vec3(0.88, 0.96, 1.0) * boltSpec * uLightning * 1.65;
  }

  float fog = 1.0 - exp(-dist * mix(0.00022, 0.00044, uStormMix));
  col = mix(col, uHorizonColor, clamp(fog, 0.0, 0.94));
  fragColor = vec4(col, 1.0);
}
