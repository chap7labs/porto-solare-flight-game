#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vColor;
in float vMat;
out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizonColor;
uniform vec3 uSkyAmbient;
uniform vec3 uLiveryPrimary;
uniform vec3 uLiveryTrim;
uniform float uStormMix;
uniform float uLightning;
uniform float uTime;

int glyphRow(int ch, int y) {
  if (ch == 0) { int r[7] = int[7](31, 4, 4, 4, 4, 4, 31); return r[y]; }
  if (ch == 1) { int r[7] = int[7](0, 0, 0, 31, 0, 0, 0); return r[y]; }
  if (ch == 2) { int r[7] = int[7](15, 16, 16, 14, 1, 1, 30); return r[y]; }
  if (ch == 3) { int r[7] = int[7](14, 17, 17, 17, 17, 17, 14); return r[y]; }
  if (ch == 4) { int r[7] = int[7](16, 16, 16, 16, 16, 16, 31); return r[y]; }
  int r[7] = int[7](14, 17, 17, 31, 17, 17, 17); return r[y];
}

float sampleWingReg(vec2 p) {
  float ux = (p.x + 3.55) / 2.80, vz = (p.y + 1.12) / 0.60;
  if (ux < 0.0 || ux > 1.0 || vz < 0.0 || vz > 1.0) return 0.0;
  float cellX = ux * 6.0;
  int idx = int(floor(cellX));
  float lx = fract(cellX);
  if (lx < 0.14 || lx > 0.86) return 0.0;
  int gx = clamp(int(floor(((lx - 0.14) / 0.72) * 5.0)), 0, 4);
  int gy = clamp(int(floor(vz * 7.0)), 0, 6);
  int ch = idx == 0 ? 0 : idx == 1 ? 1 : idx == 2 ? 2 : idx == 3 ? 3 : idx == 4 ? 4 : 5;
  int rowBits = glyphRow(ch, gy);
  return float((rowBits >> (4 - gx)) & 1);
}

void main() {
  if (vMat >= 1.5) {
    float blink = vMat > 2.5 ? (0.80 + 0.20 * sin(uTime * 7.0)) : 1.0;
    fragColor = vec4(vColor * 2.1 * blink, 1.0);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 H = normalize(L + V);

  float ndotl = dot(N, L);
  float diff = clamp((ndotl + 0.32) / 1.32, 0.0, 1.0);
  float celBoost = smoothstep(0.10, 0.38, ndotl) * 0.24;

  float glossMask = clamp(vMat, 0.0, 1.0);
  float cavityAo = mix(0.68, 1.0, smoothstep(0.25, 0.85, glossMask));
  float spec = pow(max(dot(N, H), 0.0), mix(20.0, 76.0, glossMask)) * mix(0.24, 0.95, glossMask);
  float wingSheen = smoothstep(0.4, 0.95, N.y) * glossMask * 0.14 * (1.0 - uStormMix * 0.5);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  vec3 skyRefl = mix(uHorizonColor, uSkyAmbient, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 ambient = uSkyAmbient * mix(0.65, 1.04, 0.5 + 0.5 * N.y) * cavityAo;

  vec3 baseCol = vColor;
  if (vColor.r > 0.72 && vColor.g < 0.28 && vColor.b < 0.24) baseCol = uLiveryPrimary;
  float paintMask = 0.0;
  if (vLocalPos.y > 1.32 && N.y > 0.65) {
    float reg = sampleWingReg(vLocalPos.xz);
    baseCol = mix(baseCol, uLiveryTrim, reg);
    float rDist = length(vLocalPos.xz - vec2(2.22, -0.82));
    if (rDist < 0.46) {
      paintMask = 1.0;
      if (rDist > 0.35) baseCol = vec3(0.11, 0.21, 0.36);
      else if (rDist > 0.21) baseCol = uLiveryTrim;
      else if (rDist > 0.12) baseCol = vec3(0.84, 0.19, 0.14);
      else baseCol = vec3(0.96, 0.78, 0.26);
    }
    paintMask = max(paintMask, reg);
  }

  float ribSheen = 0.0;
  if (abs(vLocalPos.x) > 0.58) {
    float rp = vLocalPos.x * 22.0, rib = cos(rp);
    if (abs(N.y) > 0.5) N = normalize(N + vec3(sin(rp) * 0.09, 0.0, 0.0));
    baseCol *= 0.96 + rib * 0.055;
    ribSheen = pow(max(dot(N, H), 0.0), 40.0) * (0.5 + 0.5 * rib) * 0.16 * (1.0 - uStormMix * 0.65);
  } else if (vLocalPos.z < -0.6) {
    float seam = smoothstep(0.92, 0.99, abs(sin(vLocalPos.z * 9.0))) * 0.08;
    float centerSeam = exp(-abs(vLocalPos.x) * 42.0) * 0.06;
    baseCol *= (1.0 - seam - centerSeam);
  }

  vec3 col = baseCol * (ambient * mix(1.0, 0.80, uStormMix) + uSunColor * (diff + celBoost) * mix(1.14, 0.78, uStormMix) * cavityAo);
  col += uSunColor * (spec + wingSheen + ribSheen) * (1.0 - paintMask * 0.55) * (1.0 - uStormMix * 0.45);
  col = mix(col, skyRefl, fresnel * mix(0.16, 0.28, glossMask) * (1.0 - uStormMix * 0.55));

  float edgeRim = pow(1.0 - max(dot(N, V), 0.0), 4.2);
  vec3 rimColor = mix(uSunColor, vec3(0.76, 0.90, 1.0), uStormMix * 0.85);
  col += rimColor * mix(fresnel * 0.48, edgeRim * 0.78, uStormMix);
  if (uLightning > 0.01) {
    col += vec3(0.78, 0.92, 1.0) * uLightning * edgeRim * 0.85;
  }

  float fog = 1.0 - exp(-length(uCamPos - vWorldPos) * mix(0.00016, 0.00030, uStormMix));
  fragColor = vec4(mix(col, uHorizonColor, clamp(fog, 0.0, 0.85)), 1.0);
}
