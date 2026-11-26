#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;

uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uWaveAmp;

out vec3 vWorldPos;
out float vWaveH;

float waveHeight(vec2 p, float t) {
  float w1 = sin(p.x * 0.045 + p.y * 0.032 + t * 1.45);
  float w2 = cos(p.x * 0.072 - p.y * 0.058 + t * 1.85);
  float w3 = sin(p.x * 0.13 + p.y * 0.11 - t * 2.3);
  return (w1 * 0.5 + w2 * 0.32 + w3 * 0.18) * uWaveAmp;
}

void main() {
  vec3 world = vec3(aPos.x + uCamPos.x * 0.0, 0.0, aPos.z + uCamPos.z * 0.0);
  float h = waveHeight(world.xz, uTime);
  world.y = h;
  vWorldPos = world;
  vWaveH = h;
  gl_Position = uViewProj * vec4(world, 1.0);
}
