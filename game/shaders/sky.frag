#version 300 es
precision highp float;

in vec2 vNdc;
out vec4 fragColor;

uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uZenithColor;
uniform vec3 uMidSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform float uStormMix;
uniform float uLightning;
uniform float uTime;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = p * 2.05 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec4 nearPt = uInvViewProj * vec4(vNdc, -1.0, 1.0);
  vec4 farPt = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 ray = normalize(farPt.xyz / farPt.w - nearPt.xyz / nearPt.w);

  float h = clamp(ray.y, -0.15, 1.0);
  float horizonBand = exp(-max(h, 0.0) * mix(5.8, 4.4, uStormMix));
  float upperBand = smoothstep(0.02, 0.68, max(h, 0.0));

  vec3 col = mix(uMidSkyColor, uZenithColor, upperBand);
  col = mix(col, uHorizonColor, horizonBand);

  if (h < 0.0) {
    col = mix(uHorizonColor * 0.68, uZenithColor * 0.35, clamp(-h * 5.0, 0.0, 1.0));
  }

  vec3 sunDir = normalize(uSunDir);
  float sunCos = max(dot(ray, sunDir), 0.0);
  float mieGlow = pow(sunCos, mix(10.0, 14.0, uStormMix)) * mix(0.65, 0.42, uStormMix);
  float coreGlow = pow(sunCos, 96.0) * mix(0.75, 0.35, uStormMix);
  float sunDisc = smoothstep(0.9986, 0.9995, dot(ray, sunDir)) * mix(1.25, 0.45, uStormMix);
  col += uSunColor * (mieGlow + coreGlow + sunDisc);

  // High-altitude atmospheric cirrus wisps
  if (ray.y > 0.015) {
    vec2 cloudUv = ray.xz / (ray.y + 0.14) * 1.35 + vec2(uTime * 0.008, uTime * 0.004);
    float wisp = fbm(cloudUv * 2.2);
    float wispMask = smoothstep(0.48, 0.82, wisp) * smoothstep(0.015, 0.18, ray.y) * (1.0 - smoothstep(0.55, 0.95, ray.y));
    vec3 wispCol = mix(vec3(1.0, 0.87, 0.72), vec3(0.45, 0.43, 0.56), uStormMix);
    wispCol += uSunColor * pow(sunCos, 6.0) * 0.35;
    col = mix(col, wispCol, wispMask * mix(0.32, 0.55, uStormMix));
  }

  // Distant storm sheet lightning flash in twilight squall
  if (uLightning > 0.001) {
    float boltSide = smoothstep(-0.3, 0.7, ray.x * 0.7 + ray.z * 0.5);
    float flashGlow = uLightning * boltSide * exp(-abs(ray.y - 0.12) * 5.5);
    col += vec3(0.68, 0.78, 1.0) * flashGlow * 0.95;
  }

  fragColor = vec4(col, 1.0);
}
