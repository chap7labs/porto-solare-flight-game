#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vMat;
out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizonColor;
uniform vec3 uSkyAmbient;
uniform vec3 uFirePos;
uniform float uFireIntensity;
uniform float uStormMix;
uniform float uLightning;
uniform float uTime;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = p * 2.07 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  if (vMat >= 1.5) {
    float pulse = 0.88 + 0.12 * sin(uTime * 3.5 + vWorldPos.x * 0.2);
    vec3 glow = vColor * mix(1.38, 2.05, uStormMix) * pulse;
    float fog = 1.0 - exp(-length(uCamPos - vWorldPos) * mix(0.00018, 0.00035, uStormMix));
    fragColor = vec4(mix(glow, uHorizonColor, clamp(fog * 0.65, 0.0, 0.72)), 1.0);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  float isRidge = step(0.60, vMat) * step(vMat, 0.70);
  float isGeo = step(vMat, 0.88);
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);
  float macro = fbm2(vWorldPos.xz * 0.0085);
  float crag = fbm2(vWorldPos.xz * 0.026 + vec2(macro * 2.6, vWorldPos.y * 0.015));
  float cliffTex = fbm2(vec2((vWorldPos.x + vWorldPos.z * 0.65) * 0.018 + macro * 1.8, vWorldPos.y * 0.055 + macro * 2.4));
  float gully = 1.0 - abs(fbm2(vWorldPos.xz * 0.012 + vec2(vWorldPos.y * 0.014, macro * 1.5)) * 2.0 - 1.0);
  gully = gully * gully;
  float canopy = fbm2(vWorldPos.xz * 0.11);
  float shrub = noise2(vWorldPos.xz * 0.36);

  vec3 base = vColor;
  if (isGeo > 0.5) {
    float rockMask = clamp((slope - 0.14) * 2.7 + isRidge * 0.72, 0.0, 1.0);
    vec3 sunTravertine = mix(vec3(0.88, 0.79, 0.64), vec3(0.52, 0.49, 0.50), uStormMix * 0.68);
    vec3 midKarst = mix(vec3(0.58, 0.54, 0.48), vec3(0.32, 0.33, 0.39), uStormMix * 0.75);
    vec3 shadowCrevice = mix(vec3(0.24, 0.31, 0.42), vec3(0.14, 0.17, 0.28), uStormMix);
    float rockVal = clamp(crag * 0.52 + cliffTex * 0.34 + gully * 0.28 - 0.12, 0.0, 1.0);
    vec3 rockCol = mix(shadowCrevice, midKarst, smoothstep(0.15, 0.55, rockVal));
    rockCol = mix(rockCol, sunTravertine, smoothstep(0.52, 0.88, rockVal) * mix(0.85, 0.62, isRidge));
    base = mix(base, rockCol, rockMask * mix(0.66, 0.80, isRidge));

    vec3 rockPerturb = vec3((crag - 0.5) * 0.48, (gully - 0.45) * 0.20, (cliffTex - 0.5) * 0.48);
    N = normalize(N + rockPerturb * rockMask * mix(0.55, 0.62, isRidge));

    float vegMask = smoothstep(0.46, 0.14, slope) * smoothstep(2.6, 8.0, vWorldPos.y) * (1.0 - isRidge * smoothstep(55.0, 130.0, vWorldPos.y));
    float ridgeFoothill = isRidge * smoothstep(115.0, 28.0, vWorldPos.y) * smoothstep(0.30, 0.68, macro) * 0.48;
    vec3 cypressCol = vec3(0.17, 0.34, 0.19);
    vec3 oliveCol = vec3(0.40, 0.50, 0.27);
    vec3 maquisCol = mix(cypressCol, oliveCol, clamp(canopy * 0.78 + shrub * 0.28, 0.0, 1.0));
    base = mix(base, maquisCol, clamp(vegMask * 0.58 * (1.0 - step(0.16, slope) * 0.42) + ridgeFoothill, 0.0, 0.72));

    if (isRidge < 0.5) {
      float shelf = smoothstep(5.5, 2.0, vWorldPos.y);
      base = mix(base, vec3(0.89, 0.82, 0.67), shelf * 0.45);
      base *= mix(0.54, 1.0, smoothstep(0.0, 2.4, vWorldPos.y));
    }
  }

  float ndotl = dot(N, L);
  float wrap = clamp((ndotl + 0.30) / 1.30, 0.0, 1.0);
  float cel = smoothstep(0.12, 0.30, ndotl) * 0.52 + smoothstep(0.50, 0.72, ndotl) * 0.48;
  float lightFactor = mix(wrap, cel, 0.36);

  float heightAo = clamp(0.70 + vWorldPos.y * 0.008, 0.68, 1.08);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 warmStoneAmb = mix(uSkyAmbient, vec3(0.74, 0.60, 0.45), (1.0 - uStormMix) * 0.55 * step(vMat, 0.49));
  vec3 ambient = mix(warmStoneAmb * 0.62, warmStoneAmb * 1.16, hemi) * heightAo;
  vec3 ridgeShadow = mix(vec3(0.22, 0.31, 0.47), vec3(0.18, 0.22, 0.34), uStormMix);
  vec3 ridgeSun = mix(uSunColor * 0.94, uSunColor * 0.54, uStormMix);
  ambient = mix(ambient, mix(ridgeShadow, ridgeSun, smoothstep(-0.25, 0.55, ndotl)), isRidge * 0.68);
  vec3 bounce = uHorizonColor * max(0.0, -N.y * 0.25 + 0.16) * 0.36;

  vec3 lit = base * (ambient + uSunColor * lightFactor * mix(1.18, 0.76, uStormMix) + bounce);

  if (uFireIntensity > 0.01) {
    float fireDist = length(vWorldPos - uFirePos);
    float flicker = 0.86 + 0.14 * sin(uTime * 11.0 + vWorldPos.x * 0.3);
    float pool = smoothstep(72.0, 8.0, fireDist) * uFireIntensity * flicker;
    float crack = smoothstep(0.66, 0.88, noise2(vWorldPos.xz * 0.28 + uTime * 0.15)) * smoothstep(42.0, 6.0, fireDist) * uFireIntensity;
    lit += vec3(1.0, 0.42, 0.08) * pool * 0.74 + vec3(1.0, 0.58, 0.12) * crack * 0.95;
  }

  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * max(ndotl, 0.0);
  lit += uSunColor * rim * 0.22 * (1.0 - uStormMix * 0.5);
  if (uLightning > 0.01) {
    float lSide = smoothstep(-260.0, 460.0, vWorldPos.x);
    lit += vec3(0.46, 0.66, 0.98) * uLightning * lSide * (isRidge * 0.22 + rim * 0.36);
  }

  float dist = length(uCamPos - vWorldPos);
  float fog = 1.0 - exp(-dist * mix(0.00021, 0.00043, uStormMix));
  float sunScatter = pow(max(dot(-V, L), 0.0), 4.0) * mix(0.32, 0.14, uStormMix);
  vec3 hazeCol = mix(mix(vec3(0.64, 0.74, 0.88), uHorizonColor, 0.62 + sunScatter), uHorizonColor, uStormMix * 0.5);
  float farHaze = isRidge * smoothstep(1400.0, 1960.0, -vWorldPos.z) * 0.26;
  vec3 finalCol = mix(lit, hazeCol, clamp(fog + farHaze, 0.0, 0.91));

  fragColor = vec4(finalCol, 1.0);
}
