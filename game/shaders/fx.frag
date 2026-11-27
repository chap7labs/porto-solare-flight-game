#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vQuadUv;
in vec3 vColor;
in float vAlpha;
out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizonColor;
uniform float uTime;
uniform float uStormMix;
uniform float uLightning;
uniform float uMode;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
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

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  if (uMode < 0.5) {
    vec3 N = normalize(vNormal);
    float ndotl = dot(N, L);
    float topMask = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 cloudTop = mix(vec3(0.99, 0.95, 0.87), vec3(0.24, 0.25, 0.38), uStormMix);
    vec3 cloudBot = mix(vec3(0.75, 0.69, 0.76), vec3(0.11, 0.11, 0.20), uStormMix);
    vec3 cloudCol = mix(cloudBot, cloudTop, smoothstep(-0.35, 0.55, ndotl) * 0.60 + topMask * 0.40);
    cloudCol += uSunColor * pow(max(dot(-V, L), 0.0), 5.0) * mix(0.24, 0.34, uStormMix);
    if (uLightning > 0.01) {
      float boltProx = exp(-length(vWorldPos.xz - vec2(235.0, -1180.0)) * 0.0028);
      cloudCol += vec3(0.62, 0.80, 1.0) * uLightning * boltProx * (0.38 + (1.0 - topMask) * 0.78);
    }
    float fog = 1.0 - exp(-length(uCamPos - vWorldPos) * 0.00018);
    fragColor = vec4(mix(cloudCol, uHorizonColor, clamp(fog, 0.0, 0.75)), vAlpha);
    return;
  }

  if (uMode < 1.5) {
    vec3 N = normalize(vNormal);
    float rim = 1.0 - abs(dot(N, V));
    float pulse = 0.92 + 0.08 * sin(uTime * 4.0 + vWorldPos.y * 0.15);
    fragColor = vec4(vColor * (0.95 + rim * 0.42) * pulse, clamp(vAlpha, 0.0, 1.0));
    return;
  }

  vec2 uv = vQuadUv;

  if (uMode >= 2.5 && uMode < 3.5) {
    float t = clamp((uv.y + 1.0) * 0.5, 0.0, 1.0);
    float sway = sin(uTime * 11.0 + uv.y * 4.5 + vWorldPos.x * 0.4) * 0.18 * t;
    float halfW = mix(0.78, 0.06, pow(t, 0.75));
    float dx = (uv.x - sway) / max(halfW, 0.04);
    float dy = (t - 0.32) / 0.68;
    float shape = 1.0 - (dx * dx + dy * dy * 0.95);
    float turb = (noise2(uv * 3.8 + vec2(vWorldPos.z * 0.1, -uTime * 4.5)) - 0.45) * 0.38;
    float mask = smoothstep(0.05, 0.85, shape + turb * (1.0 - t * 0.5));
    if (mask < 0.02) discard;
    vec3 coreCol = mix(vec3(1.0, 0.88, 0.35), vec3(1.0, 0.38, 0.04), clamp(t * 0.85 + abs(dx) * 0.45, 0.0, 1.0));
    coreCol = mix(coreCol, vec3(0.78, 0.10, 0.02), smoothstep(0.55, 1.0, t + abs(dx) * 0.3));
    fragColor = vec4(coreCol * vColor, vAlpha * mask * 0.82);
    return;
  }

  if (uMode >= 3.5) {
    float t = clamp((uv.y + 1.0) * 0.5, 0.0, 1.0);
    float widthTap = mix(1.0, 0.44, t);
    float dx = uv.x / widthTap;
    float s1 = noise2(vec2(uv.x * 10.0 + vWorldPos.x * 0.05, uv.y * 1.6 + uTime * 11.0));
    float s2 = noise2(vec2(uv.x * 22.0 - vWorldPos.z * 0.04, uv.y * 2.8 + uTime * 14.0));
    float s3 = noise2(vec2(uv.x * 36.0 + vWorldPos.y * 0.06, uv.y * 4.0 + uTime * 17.0));
    float streak = pow(clamp(s1 * 0.44 + s2 * 0.36 + s3 * 0.24, 0.0, 1.0), 1.60);
    float spray = smoothstep(0.35, -0.88, uv.y) * 0.22;
    float sideFade = smoothstep(1.0, 0.42, abs(dx) + (0.5 - s1) * 0.24);
    float env = sideFade * smoothstep(-1.0, -0.52, uv.y) * smoothstep(1.0, 0.28, uv.y);
    float alpha = vAlpha * env * clamp(0.06 + streak * 0.66 + spray * 0.70, 0.0, 0.64);
    if (alpha < 0.03) discard;
    vec3 wCol = mix(vec3(0.60, 0.88, 0.98), vec3(0.92, 0.97, 1.0), clamp(streak * 0.88, 0.0, 1.0));
    fragColor = vec4(wCol * vColor, alpha);
    return;
  }

  float r = length(uv);
  if (r > 1.0) discard;
  float n1 = noise2(uv * 2.6 + vec2(vWorldPos.x * 0.06, uTime * 1.1));
  float n2 = noise2(uv * 5.4 - vec2(uTime * 1.4, vWorldPos.y * 0.08));
  float wisp = (n1 * 0.65 + n2 * 0.35) * 0.30;
  float radial = pow(smoothstep(1.0, 0.04, r - wisp * (1.0 - r)), 1.35);
  float alpha = vAlpha * radial;
  if (alpha < 0.01) discard;
  fragColor = vec4(vColor, alpha);
}
