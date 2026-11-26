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
uniform float uTime;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  if (vMat >= 1.5) {
    float pulse = 0.88 + 0.12 * sin(uTime * 3.5 + vWorldPos.x * 0.2);
    vec3 glow = vColor * mix(1.38, 2.05, uStormMix) * pulse;
    float dist = length(uCamPos - vWorldPos);
    float fog = 1.0 - exp(-dist * mix(0.00018, 0.00035, uStormMix));
    fragColor = vec4(mix(glow, uHorizonColor, clamp(fog * 0.65, 0.0, 0.72)), 1.0);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  vec3 base = vColor;
  if (vMat < 0.5) {
    float cliffSlope = 1.0 - abs(N.y);
    float strata = sin(vWorldPos.y * 0.42 + sin(vWorldPos.x * 0.045 + vWorldPos.z * 0.045) * 1.8);
    float micro = (hash31(floor(vWorldPos * 0.45)) - 0.5) * 0.04;
    base *= 1.0 + cliffSlope * strata * 0.042 + micro;
    base = mix(base, base * vec3(1.06, 0.99, 0.90), cliffSlope * (1.0 - uStormMix) * 0.45);
    base *= mix(0.58, 1.0, smoothstep(0.0, 2.8, vWorldPos.y));
  }

  float ndotl = dot(N, L);
  float wrap = clamp((ndotl + 0.30) / 1.30, 0.0, 1.0);
  float cel = smoothstep(0.14, 0.28, ndotl) * 0.52 + smoothstep(0.52, 0.72, ndotl) * 0.48;
  float lightFactor = mix(wrap, cel, 0.38);

  float heightAo = clamp(0.72 + vWorldPos.y * 0.010, 0.70, 1.08);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 warmStoneAmb = mix(uSkyAmbient, vec3(0.74, 0.60, 0.45), (1.0 - uStormMix) * 0.58 * step(vMat, 0.49));
  float isRidge = step(0.60, vMat) * step(vMat, 0.70);

  vec3 ambient = mix(warmStoneAmb * 0.64, warmStoneAmb * 1.18, hemi) * heightAo;
  vec3 ridgeShadow = mix(vec3(0.22, 0.32, 0.48), vec3(0.15, 0.18, 0.30), uStormMix);
  vec3 ridgeSun = mix(uSunColor * 0.92, uSunColor * 0.55, uStormMix);
  ambient = mix(ambient, mix(ridgeShadow, ridgeSun, smoothstep(-0.22, 0.55, ndotl)), isRidge * 0.68);
  vec3 bounce = uHorizonColor * max(0.0, -N.y * 0.25 + 0.16) * 0.38;

  vec3 lit = base * (ambient + uSunColor * lightFactor * mix(1.18, 0.66, uStormMix) + bounce);

  // Warm orange-amber wildfire glow pool illuminating nearby terrain & trees
  if (uFireIntensity > 0.01) {
    float fireDist = length(vWorldPos - uFirePos);
    float flicker = 0.85 + 0.15 * sin(uTime * 11.0 + vWorldPos.x * 0.3);
    float pool = smoothstep(72.0, 8.0, fireDist) * uFireIntensity * flicker;
    lit += vec3(1.0, 0.40, 0.08) * pool * 0.72;
  }

  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * max(ndotl, 0.0);
  lit += uSunColor * rim * 0.20 * (1.0 - uStormMix * 0.5);

  float dist = length(uCamPos - vWorldPos);
  float fog = 1.0 - exp(-dist * mix(0.00022, 0.00044, uStormMix));
  float farHaze = isRidge * smoothstep(1450.0, 1950.0, -vWorldPos.z) * 0.28;
  vec3 finalCol = mix(lit, uHorizonColor, clamp(fog + farHaze, 0.0, 0.92));

  fragColor = vec4(finalCol, 1.0);
}
