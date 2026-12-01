// "Película" procedural: atardecer sobre dunas que se desplazan lentamente.
export const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const screenFragment = /* glsl */ `
uniform float uTime;
varying vec2 vUv;

float dune(float x, float base, float amp, float freq, float speed) {
  return base + amp * (sin(x * freq + uTime * speed) * 0.6 + sin(x * freq * 2.3 - uTime * speed * 0.7) * 0.4);
}

void main() {
  vec2 uv = vUv;
  float t = uTime;

  // cielo
  vec3 top = vec3(0.10, 0.12, 0.35);
  vec3 mid = vec3(0.85, 0.32, 0.30);
  vec3 low = vec3(1.00, 0.70, 0.38);
  vec3 col = mix(low, mid, smoothstep(0.30, 0.62, uv.y));
  col = mix(col, top, smoothstep(0.58, 1.0, uv.y));

  // sol
  vec2 sp = vec2(0.5 + 0.06 * sin(t * 0.05), 0.40 + 0.03 * sin(t * 0.11));
  float d = length((uv - sp) * vec2(2.33, 1.0));
  col += vec3(1.0, 0.85, 0.55) * smoothstep(0.11, 0.095, d);
  col += vec3(1.0, 0.55, 0.30) * exp(-d * 6.0) * 0.6;

  // dunas (3 capas con parallax)
  float x = uv.x;
  float d1 = dune(x, 0.36, 0.035, 5.0, 0.05);
  float d2 = dune(x + 3.1, 0.27, 0.045, 3.6, 0.09);
  float d3 = dune(x + 7.7, 0.15, 0.06, 2.4, 0.16);
  col = mix(col, vec3(0.55, 0.22, 0.20), smoothstep(d1 + 0.004, d1, uv.y));
  col = mix(col, vec3(0.30, 0.11, 0.13), smoothstep(d2 + 0.004, d2, uv.y));
  col = mix(col, vec3(0.10, 0.04, 0.07), smoothstep(d3 + 0.004, d3, uv.y));

  // grano + viñeta
  float grain = fract(sin(dot(uv * 431.0 + t, vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) * 0.035;
  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * 0.9;

  gl_FragColor = vec4(col * 1.15, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
