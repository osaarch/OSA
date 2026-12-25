import { useMemo } from 'react'
import { BackSide, Color, ShaderMaterial, Vector3 } from 'three'

const vertex = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always at the far plane
}`

const fragment = /* glsl */ `
uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunCol; uniform vec3 uSunDir; uniform float uGlow;
uniform float uClouds; uniform float uStars; uniform float uTime;
varying vec3 vDir;
#define OCT ${typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 3 : 5}
float sh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh(i), sh(i + vec2(1.0, 0.0)), f.x), mix(sh(i + vec2(0.0, 1.0)), sh(i + vec2(1.0, 1.0)), f.x), f.y); }
float sf(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < OCT; i++){ s += a * sn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; } return s; }
float dither(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  float t = pow(h, 0.5);
  vec3 col = mix(uHorizon, uZenith, t);
  float sd = max(dot(d, uSunDir), 0.0);
  float band = 1.0 - smoothstep(0.0, 0.55, h);
  col += uSunCol * uGlow * (pow(sd, 6.0) * 0.30 * (0.45 + band) + pow(sd, 90.0) * 0.55 + pow(sd, 900.0) * 3.0);
  // long, thin high cloud, drawn out by the wind and lit from the side of the sun
  if (uClouds > 0.001 && d.y > 0.004) {
    vec2 p = d.xz / (d.y + 0.16);
    vec2 q = vec2(dot(p, vec2(0.86, 0.5)) * 0.55, dot(p, vec2(-0.5, 0.86)) * 1.7) + uTime * vec2(0.006, 0.0015);
    vec2 w = vec2(sf(q * 0.9 + 5.0), sf(q * 0.9 + 11.0));
    float c = sf(q + w * 0.8);
    float c2 = sf(q + w * 0.8 + normalize(uSunDir.xz + 1e-3) * 0.16);
    float m = smoothstep(0.40, 0.68, c) * smoothstep(0.004, 0.12, d.y) * (1.0 - 0.45 * smoothstep(0.5, 1.0, d.y));
    float lit = clamp(0.55 + (c - c2) * 3.2, 0.0, 1.0);
    vec3 shade = mix(uHorizon * 0.80, uZenith * 0.86, 0.45);
    vec3 warm = uHorizon * 1.02 + uSunCol * (0.10 + 0.55 * pow(sd, 5.0)) * uGlow;
    col = mix(col, mix(shade, warm, lit), m * 0.85 * uClouds);
  }
  // stars, thinner toward the horizon; a few of them breathe
  if (uStars > 0.001 && d.y > 0.0) {
    vec3 a = abs(d); vec2 f = a.y > max(a.x, a.z) ? d.xz / a.y : (a.x > a.z ? vec2(d.z, d.y) / a.x : vec2(d.x, d.y) / a.z);
    f = f * 120.0 + (a.y > max(a.x, a.z) ? 0.0 : a.x > a.z ? 300.0 : 600.0);
    vec2 id = floor(f); float r = sh(id + 0.5);
    vec2 o = vec2(sh(id + 7.1), sh(id + 3.3)) * 0.7 + 0.15;
    float pt = 1.0 - smoothstep(0.0, 0.05 + 0.09 * sh(id + 9.0), length(fract(f) - o));
    float tw = 0.75 + 0.25 * sin(uTime * (1.0 + 2.0 * sh(id + 5.0)) + r * 60.0);
    col += vec3(0.95, 0.93, 0.9) * pt * step(0.86, r) * tw * (0.25 + 0.75 * sh(id + 2.0)) * smoothstep(0.01, 0.14, d.y) * uStars * 1.4;
  }
  col += (dither(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function createSkyMaterial() {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      uHorizon: { value: new Color('#eadcc0') },
      uZenith: { value: new Color('#cdb48c') },
      uSunCol: { value: new Color('#fff0d4') },
      uSunDir: { value: new Vector3(0, 0.5, 0.8).normalize() },
      uGlow: { value: 1 },
      uClouds: { value: 0 },
      uStars: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  })
}

export default function Sky({ meshRef, materialRef }) {
  const material = useMemo(() => createSkyMaterial(), [])
  if (materialRef) materialRef.current = material
  return (
    <mesh ref={meshRef} material={material} renderOrder={-1000} frustumCulled={false} scale={4800}>
      <sphereGeometry args={[1, 48, 28]} />
    </mesh>
  )
}
