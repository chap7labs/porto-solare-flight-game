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
uniform float uStormMix;
uniform float uTime;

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
  if (abs(vLocalPos.x) > 0.65) {
    baseCol *= 1.0 + sin(vLocalPos.x * 18.0) * 0.055;
  } else if (vLocalPos.z < -0.6) {
    float seam = smoothstep(0.92, 0.99, abs(sin(vLocalPos.z * 9.0))) * 0.08;
    float centerSeam = exp(-abs(vLocalPos.x) * 42.0) * 0.06;
    baseCol *= (1.0 - seam - centerSeam);
  }
  vec3 col = baseCol * (ambient + uSunColor * (diff + celBoost) * mix(1.14, 0.74, uStormMix) * cavityAo);
  col += uSunColor * (spec + wingSheen);
  col = mix(col, skyRefl, fresnel * mix(0.16, 0.34, glossMask));

  float stormTop = smoothstep(0.15, 0.85, N.y) * uStormMix;
  vec3 rimColor = mix(uSunColor, vec3(0.68, 0.86, 1.0), clamp(uStormMix * 0.75 + stormTop * 0.25, 0.0, 1.0));
  col += rimColor * fresnel * mix(0.48, 0.76, uStormMix);
  col += vec3(0.55, 0.76, 1.0) * stormTop * 0.14;

  float dist = length(uCamPos - vWorldPos);
  float fog = 1.0 - exp(-dist * mix(0.00016, 0.00030, uStormMix));
  col = mix(col, uHorizonColor, clamp(fog, 0.0, 0.85));

  fragColor = vec4(col, 1.0);
}
