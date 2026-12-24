import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { SU } from './materials'
import { peopleAtlas, ribbonTexture, rng, roofEdges, rowEdge, scatter } from './lifeData'
import flagUrl from '../../assets/stadium/flag-iraq.webp'

// ─────────────────────────────────────────────────────────────────────────────
//  THE LIFE OF THE STADIUM     a full house on a match night
//  · the crowd: one figure per seat, standing, clapping, jumping, with a wave that runs round the bowl
//  · a card display of the Iraqi flag across one of the stands
//  · Iraqi flags: hundreds waved in the stands, and tall ones on the plaza
//  · two teams, a referee and a ball on the pitch, goals with nets, the boards round it
//  · people walking on the promenade outside
//  · the light lines under the roof planes, and the light that rises out of the bowl
//  All instanced and animated in the shaders; the frame loop only writes the shared uniforms (SU).
// ─────────────────────────────────────────────────────────────────────────────

const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
const PITCH = { cx: -0.45, cz: 0, ax: 0.965, az: -0.2622, y: 0.78 } // the architect's own pitch outline
const PITCH_YAW = Math.atan2(-PITCH.az, PITCH.ax)

const LIGHT = /* glsl */ `
uniform float uTime; uniform float uCrowd; uniform float uFlood; uniform float uBlack; uniform float uNight;
uniform vec3 uAmb; uniform vec3 uKey; uniform vec3 uFogC; uniform float uFogD;
vec3 haze(vec3 c, float d){ float f = 1.0 - exp(-uFogD * uFogD * d * d); return mix(c, uFogC, f) * (1.0 - uBlack); }
`
const uniforms = (extra) => ({
  uTime: SU.uTime, uCrowd: SU.uCrowd, uFlood: SU.uFlood, uBlack: SU.uBlack, uNight: SU.uNight,
  uAmb: SU.uAmb, uKey: SU.uKey, uFogC: SU.uFogC, uFogD: SU.uFogD, ...extra,
})
const TAIL = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`

// ── people ───────────────────────────────────────────────────────────────────
const peopleVert = /* glsl */ `
attribute vec3 iPos; attribute vec4 iRnd; attribute vec3 iCol; attribute vec3 iWalk;
${LIGHT}
uniform float uWalk; uniform vec2 uCentre;
varying vec2 vUv; varying vec3 vCol; varying float vSkin; varying float vD; varying float vH; varying float vFlash; varying float vIn; varying float vCard;
float h1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
void main(){
  vec3 p = iPos;
  float seed = iRnd.x;
  float show = uWalk > 0.5 ? 1.0 : step(seed, uCrowd * 1.02);
  if (uWalk > 0.5) {
    float L = 26.0;
    float s = fract(uTime * iWalk.z / L + seed);
    p.xz += iWalk.xy * (s - 0.5) * L;
    show *= smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.95, 1.0, s));
  }
  vec3 toCam = cameraPosition - p;
  float d = length(toCam);
  vec3 dirC = toCam / max(d, 0.01);
  vec2 hz = normalize(dirC.xz + 1e-4);
  vec3 right = vec3(hz.y, 0.0, -hz.x);
  // seen from high above, the card leans back so the person keeps a body
  vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), cross(dirC, right), 0.75 * smoothstep(0.45, 0.95, dirC.y)));
  vec2 inward = normalize(uCentre - iPos.xz);
  float behind = uWalk > 0.5 ? step(0.0, -dot(iWalk.xy, hz) * sign(iWalk.z)) : step(0.12, -dot(inward, hz));
  // cheering: small jumps, and a wave that goes round the stands
  float ang = atan(iPos.z, iPos.x);
  float wave = pow(max(0.0, sin(ang * 1.0 - uTime * 0.9)), 14.0);
  float jump = abs(sin(uTime * (3.2 + iRnd.y * 2.6) + seed * 40.0)) * step(0.45, iRnd.y) * 0.16;
  float bob = uWalk > 0.5 ? abs(sin(uTime * 5.5 + seed * 30.0)) * 0.04 : jump + wave * 0.45;
  float size = 1.72 * (0.92 + 0.16 * iRnd.z);
  p += right * position.x * size * mix(0.5, 0.8, vCard) * show + up * position.y * size * show;
  p.y += bob * show;
  float pose = floor(iRnd.w); vCard = step(0.25, fract(iRnd.w));
  if (uWalk < 0.5 && wave > 0.35 && pose < 4.0) pose += 4.0; // arms go up as the wave passes
  vUv = vec2((pose + uv.x) / 8.0, (uv.y + (1.0 - behind)) * 0.5);
  vCol = iCol;
  vSkin = h1(seed * 7.0);
  vH = uv.y;
  vIn = 1.0 - uWalk;
  float tick = floor(uTime * 5.0 + seed * 9.0);
  vFlash = (1.0 - uWalk) * step(0.9988, h1(tick * 0.37 + seed * 113.0)) * uCrowd;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const peopleFrag = /* glsl */ `
uniform sampler2D uMap;
${LIGHT}
varying vec2 vUv; varying vec3 vCol; varying float vSkin; varying float vD; varying float vH; varying float vFlash; varying float vIn; varying float vCard;
void main(){
  vec4 t = texture2D(uMap, vUv);
  t = mix(t, vec4(1.0, 0.0, 0.0, 1.0), vCard * step(0.32, vH)); // the card held up
  // far away the figure is smaller than a pixel: keep it solid instead of letting it dissolve
  if (t.a < mix(0.5, 0.18, smoothstep(60.0, 260.0, vD))) discard;
  vec3 m = t.rgb / max(t.a, 0.2);
  vec3 skin = mix(vec3(0.50, 0.30, 0.19), vec3(0.72, 0.47, 0.32), vSkin);
  vec3 col = vCol * m.r + skin * m.g + vec3(0.03, 0.026, 0.028) * m.b * 1.4;
  float depth = mix(mix(0.30, 1.1, smoothstep(0.1, 0.85, vH)), 0.95, vCard * 0.8); // people stand in one another's shade
  vec3 lit = col * depth * (uAmb + uKey * mix(0.75, 0.32, vIn) + vec3(1.0, 0.96, 0.9) * uFlood * mix(0.16, 0.92, vIn));
  lit += vec3(1.0, 0.98, 0.95) * vFlash * 3.0 * smoothstep(0.6, 0.8, vH);
  gl_FragColor = vec4(haze(lit, vD), 1.0);
  ${TAIL}
}`

function peopleMesh(atlas, pts, colourOf, { walk = false, centre = [0, 0], seed = 1 } = {}) {
  const n = pts.length / 3
  const r = rng(seed)
  const base = new PlaneGeometry(1, 1)
  base.translate(0, 0.5, 0)
  const g = new InstancedBufferGeometry()
  g.index = base.index
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('uv', base.attributes.uv)
  const rnd = new Float32Array(n * 4)
  const col = new Float32Array(n * 3)
  const wk = new Float32Array(n * 3)
  const c = new Color()
  for (let i = 0; i < n; i++) {
    const x = pts[i * 3]
    const y = pts[i * 3 + 1]
    const z = pts[i * 3 + 2]
    const card = colourOf(x, y, z, r, c)
    rnd[i * 4] = r()
    rnd[i * 4 + 1] = r()
    rnd[i * 4 + 2] = r()
    const q = r()
    rnd[i * 4 + 3] = card ? 7.5 : walk ? Math.floor(r() * 4) : q < 0.52 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 4)
    col.set([c.r, c.g, c.b], i * 3)
    const a = r() * Math.PI * 2
    wk.set([Math.cos(a), Math.sin(a), 0.9 + r() * 0.6], i * 3)
  }
  g.setAttribute('iPos', new InstancedBufferAttribute(new Float32Array(pts), 3))
  g.setAttribute('iRnd', new InstancedBufferAttribute(rnd, 4))
  g.setAttribute('iCol', new InstancedBufferAttribute(col, 3))
  g.setAttribute('iWalk', new InstancedBufferAttribute(wk, 3))
  g.instanceCount = n
  const m = new ShaderMaterial({
    vertexShader: peopleVert,
    fragmentShader: peopleFrag,
    side: DoubleSide,
    uniforms: uniforms({ uMap: { value: atlas }, uWalk: { value: walk ? 1 : 0 }, uCentre: { value: { x: centre[0], y: centre[1] } } }),
  })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  mesh.name = walk ? 'walkers' : 'crowd'
  return mesh
}

const HOME = ['#e0101f', '#cf0d1b', '#e0101f', '#f4f2ee', '#ffffff', '#e8e6e1', '#c40c19', '#f6f4f0', '#e0101f', '#16161a', '#0b7a40', '#d40f1d', '#ffffff', '#24252b']
const STREET = ['#e8e4da', '#f2efe8', '#2a2c33', '#3a4a63', '#8b7a63', '#17181c', '#b8a88c', '#6b2b2b', '#c9c2b4', '#50604f']

// the flag, read back as colours: each spectator in the display holds up one point of it
function flagSampler(img) {
  const w = 240
  const h = 80
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data
  return (u, v, out) => {
    const i = (Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))) * 4
    out.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, SRGBColorSpace)
  }
}

// ── flags on poles ───────────────────────────────────────────────────────────
const flagVert = /* glsl */ `
attribute vec3 iPos; attribute vec4 iRnd; // x seed, y width (m), z pole length, w: 1 = held in the hand
${LIGHT}
varying vec2 vUv; varying float vD; varying float vShade; varying float vIn; varying float vPole;
attribute float aPole;
void main(){
  float w = iRnd.y; float seed = iRnd.x; float held = iRnd.w;
  float show = mix(1.0, step(seed, uCrowd * 1.02), held);
  float t = uTime * mix(1.6, 2.6, held) + seed * 60.0;
  // the pole swings in the hand; a mast stands still
  float sw = held * sin(uTime * (1.7 + seed) + seed * 50.0) * 0.55;
  vec3 toCam = cameraPosition - iPos;
  vec2 hz = normalize(toCam.xz + 1e-4);
  // the cloth flies on the wind, but always shows the camera most of its face
  vec2 wind = normalize(mix(vec2(0.94, -0.34), vec2(hz.y, -hz.x) * sign(dot(vec2(hz.y, -hz.x), vec2(0.94, -0.34))), 0.72));
  vec3 q;
  float L = iRnd.z;
  if (aPole > 0.5) {
    float th = mix(0.11, 0.022, held);
    q = vec3(0.0, position.y * L, 0.0) + vec3(hz.y, 0.0, -hz.x) * position.x * th;
    vShade = 1.0;
  } else {
    float u = uv.x; float h = w * 0.66;
    float k = u * (0.16 + 0.05 * sin(t * 0.7));
    float ph = u * 7.0 - t * 2.4;
    float dz = sin(ph) * k * w * 0.55 + sin(ph * 0.6 + uv.y * 2.0) * k * w * 0.25;
    q = vec3(wind.x * u * w, L - h * (1.0 - uv.y) - u * u * w * 0.10 + sin(ph * 0.8) * 0.03 * w * u, wind.y * u * w);
    q += vec3(-wind.y, 0.0, wind.x) * dz;
    vShade = 0.84 + 0.30 * cos(ph) * smoothstep(0.0, 0.3, u);
  }
  // swing about the hand
  vec3 side = vec3(hz.y, 0.0, -hz.x);
  q += side * q.y * sw; q.y *= 1.0 - 0.25 * sw * sw;
  vec4 mv = viewMatrix * vec4(iPos + q * show, 1.0);
  vD = -mv.z; vUv = uv; vIn = held; vPole = aPole;
  gl_Position = projectionMatrix * mv;
}`
const flagFrag = /* glsl */ `
uniform sampler2D uMap;
${LIGHT}
varying vec2 vUv; varying float vD; varying float vShade; varying float vIn; varying float vPole;
void main(){
  vec3 col = vPole > 0.5 ? vec3(0.55) : texture2D(uMap, vUv).rgb * vShade;
  vec3 lit = col * (uAmb * 1.1 + uKey * 0.8 + vec3(1.0, 0.97, 0.92) * uFlood * mix(0.62, 1.0, vIn));
  gl_FragColor = vec4(haze(lit, vD), 1.0);
  ${TAIL}
}`
function flagMesh(map, list) {
  const cloth = new PlaneGeometry(1, 1, 14, 5)
  const pole = new PlaneGeometry(1, 1, 1, 1)
  pole.translate(0, 0.5, 0)
  cloth.setAttribute('aPole', new BufferAttribute(new Float32Array(cloth.attributes.position.count), 1))
  pole.setAttribute('aPole', new BufferAttribute(new Float32Array(pole.attributes.position.count).fill(1), 1))
  const base = mergeGeometries([cloth, pole])
  const g = new InstancedBufferGeometry()
  g.index = base.index
  for (const k of ['position', 'uv', 'aPole']) g.setAttribute(k, base.attributes[k])
  g.setAttribute('iPos', new InstancedBufferAttribute(new Float32Array(list.flatMap((f) => f.p)), 3))
  g.setAttribute('iRnd', new InstancedBufferAttribute(new Float32Array(list.flatMap((f) => [f.s, f.w, f.l, f.held ? 1 : 0])), 4))
  g.instanceCount = list.length
  const m = new Mesh(g, new ShaderMaterial({ vertexShader: flagVert, fragmentShader: flagFrag, side: DoubleSide, uniforms: uniforms({ uMap: { value: map } }) }))
  m.frustumCulled = false
  m.name = 'flags'
  return m
}

// ── the teams ────────────────────────────────────────────────────────────────
// Positions are a pure function of time: a formation that leans toward the ball, and the ball travelling
// from player to player. x runs along the pitch.
const SHAPE = [[-49, 0], [-34, -20], [-37, -7], [-37, 7], [-34, 20], [-18, -14], [-20, 0], [-18, 14], [-3, -20], [0, 0], [-3, 20]]
const playVert = /* glsl */ `
attribute vec3 iPos; attribute vec4 iMove; attribute vec3 iShirt; attribute vec3 iShorts; // iMove: cos, sin, stride, seed
attribute vec2 aPart; // x: 0 skin 1 shirt 2 shorts 3 hair 4 socks · y: swing (−1 / 1 legs, −2 / 2 arms)
${LIGHT}
varying vec3 vN; varying vec3 vC; varying float vD;
void main(){
  vec3 p = position; vec3 n = normal;
  float run = iMove.z; float ph = uTime * 9.0 * (0.55 + 0.45 * run) + iMove.w * 40.0;
  float a = 0.0; float piv = 0.0;
  if (abs(aPart.y) > 0.5) {
    bool leg = abs(aPart.y) < 1.5;
    a = sin(ph) * sign(aPart.y) * (leg ? 0.85 : -0.7) * run; piv = leg ? 0.92 : 1.42;
    float c = cos(a), s = sin(a);
    float y = p.y - piv; p = vec3(p.x * c - y * s, piv + p.x * s + y * c, p.z); n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  }
  p.x += (p.y - 0.9) * 0.16 * run * step(0.9, p.y); // leaning into the run
  p.y += abs(cos(ph)) * 0.06 * run;
  p *= 1.22; // a touch larger than life, so the game can be read from the stands
  vec3 w = vec3(p.x * iMove.x - p.z * iMove.y, p.y, p.x * iMove.y + p.z * iMove.x) + iPos;
  vN = vec3(n.x * iMove.x - n.z * iMove.y, n.y, n.x * iMove.y + n.z * iMove.x);
  float k = aPart.x;
  vC = k < 0.5 ? vec3(0.58, 0.36, 0.23) : k < 1.5 ? iShirt : k < 2.5 ? iShorts : k < 3.5 ? vec3(0.03) : iShirt * 0.9;
  vec4 mv = viewMatrix * vec4(w, 1.0); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const playFrag = /* glsl */ `
${LIGHT}
varying vec3 vN; varying vec3 vC; varying float vD;
void main(){
  vec3 n = normalize(vN);
  float f = 0.45 + 0.35 * n.y + 0.3 * max(dot(n, normalize(vec3(0.6, 0.5, 0.6))), 0.0) + 0.2 * max(dot(n, normalize(vec3(-0.6, 0.5, -0.6))), 0.0);
  vec3 lit = vC * (uAmb + uKey * 0.6 * (0.5 + 0.5 * n.y) + vec3(1.0, 0.98, 0.94) * uFlood * 1.15 * f);
  gl_FragColor = vec4(haze(lit, vD), 1.0);
  ${TAIL}
}`
function playerGeometry() {
  const parts = []
  const add = (g, part, swing, x, y, z, sx = 1, sy = 1, sz = 1) => {
    g = g.index ? g.toNonIndexed() : g
    g.scale(sx, sy, sz)
    g.translate(x, y, z)
    const n = g.attributes.position.count
    const a = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) a.set([part, swing], i * 2)
    g.setAttribute('aPart', new Float32BufferAttribute(a, 2))
    g.deleteAttribute('uv')
    parts.push(g)
  }
  add(new CapsuleGeometry(0.17, 0.36, 3, 8), 1, 0, 0, 1.24, 0, 0.8, 1, 1.25)
  add(new CapsuleGeometry(0.17, 0.12, 2, 8), 2, 0, 0, 0.92, 0, 0.85, 0.8, 1.15)
  add(new SphereGeometry(0.115, 10, 8), 0, 0, 0.01, 1.68, 0, 1, 1.15, 0.95)
  add(new SphereGeometry(0.122, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), 3, 0, -0.01, 1.7, 0, 1, 1.1, 1)
  for (const s of [-1, 1]) {
    add(new CapsuleGeometry(0.085, 0.22, 2, 7), 2, s, 0, 0.74, s * 0.1)
    add(new CapsuleGeometry(0.062, 0.2, 2, 7), 0, s, 0, 0.5, s * 0.1)
    add(new CapsuleGeometry(0.058, 0.26, 2, 7), 4, s, 0, 0.24, s * 0.1)
    add(new BoxGeometry(0.24, 0.07, 0.09), 3, s, 0.05, 0.05, s * 0.1)
    add(new CapsuleGeometry(0.056, 0.2, 2, 6), 1, s * 2, 0, 1.36, s * 0.25)
    add(new CapsuleGeometry(0.043, 0.24, 2, 6), 0, s * 2, 0.04, 1.08, s * 0.27)
  }
  return mergeGeometries(parts)
}

const toWorld = (x, z) => [PITCH.cx + x * PITCH.ax - z * PITCH.az, PITCH.cz + x * PITCH.az + z * PITCH.ax]
const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}
function ballAt(t) {
  const step = 1.9
  const k = Math.floor(t / step)
  const f = t / step - k
  const at = (i) => [Math.sin(i * 1.37) * 34 + (hash(i) - 0.5) * 18, Math.sin(i * 2.11 + 1) * 20 + (hash(i + 9) - 0.5) * 12]
  const a = at(k)
  const b = at(k + 1)
  const e = f * f * (3 - 2 * f)
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, 0.12 + Math.sin(Math.PI * f) * (hash(k + 3) > 0.6 ? 5 : 0.4)]
}
function playerAt(i, t) {
  const b = ballAt(t)
  const bl = [(ballAt(t - 1.6)[0] + b[0]) / 2, (ballAt(t - 1.6)[1] + b[1]) / 2]
  if (i === 22) return [bl[0] * 0.8 - 7 + Math.sin(t * 0.4) * 3, bl[1] * 0.7 + 6 + Math.cos(t * 0.33) * 3] // the referee
  const team = i < 11 ? 1 : -1
  const [sx, sz] = SHAPE[i % 11]
  const keeper = i % 11 === 0
  const hx = team * sx + (keeper ? bl[0] * 0.03 : bl[0] * 0.42)
  const hz = team * sz + (keeper ? bl[1] * 0.14 : bl[1] * 0.35)
  const wob = keeper ? 0.7 : 3.2
  let x = hx + Math.sin(t * (0.5 + hash(i) * 0.4) + i * 2.3) * wob
  let z = hz + Math.cos(t * (0.45 + hash(i + 40) * 0.4) + i * 1.1) * wob
  const d = Math.hypot(bl[0] - x, bl[1] - z)
  if (!keeper && d < 16) {
    const k = (1 - d / 16) * 0.75
    x += (bl[0] - x) * k
    z += (bl[1] - z) * k
  }
  return [Math.max(-52, Math.min(52, x)), Math.max(-33, Math.min(33, z))]
}

function teams() {
  const g0 = playerGeometry()
  const g = new InstancedBufferGeometry()
  for (const k of ['position', 'normal', 'aPart']) g.setAttribute(k, g0.attributes[k])
  const N = 23
  const pos = new InstancedBufferAttribute(new Float32Array(N * 3), 3)
  const mov = new InstancedBufferAttribute(new Float32Array(N * 4), 4)
  const shirt = new Float32Array(N * 3)
  const shorts = new Float32Array(N * 3)
  const c = new Color()
  for (let i = 0; i < N; i++) {
    const kit = i === 22 ? ['#d9d21c', '#111114'] : i % 11 === 0 ? (i < 11 ? ['#1f7ad6', '#1f7ad6'] : ['#e58a16', '#111114']) : i < 11 ? ['#f7f7f5', '#f7f7f5'] : ['#c9101d', '#8d0a14']
    c.set(kit[0])
    shirt.set([c.r, c.g, c.b], i * 3)
    c.set(kit[1])
    shorts.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('iPos', pos)
  g.setAttribute('iMove', mov)
  g.setAttribute('iShirt', new InstancedBufferAttribute(shirt, 3))
  g.setAttribute('iShorts', new InstancedBufferAttribute(shorts, 3))
  g.instanceCount = N
  const mesh = new Mesh(g, new ShaderMaterial({ vertexShader: playVert, fragmentShader: playFrag, uniforms: uniforms({}) }))
  mesh.frustumCulled = false
  mesh.name = 'teams'
  const ball = new Mesh(new SphereGeometry(0.17, 12, 10), new ShaderMaterial({
    uniforms: uniforms({}),
    vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normal; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${LIGHT} varying vec3 vN; varying float vD; void main(){ gl_FragColor = vec4(haze(vec3(0.95) * (uAmb + uKey * 0.6 + uFlood * (0.8 + 0.4 * vN.y)), vD), 1.0); ${TAIL} }`,
  }))
  ball.frustumCulled = false
  mesh.add(ball)
  const update = (t) => {
    t += 40
    for (let i = 0; i < N; i++) {
      const a = playerAt(i, t)
      const b = playerAt(i, t + 0.25)
      const [x, z] = toWorld(a[0], a[1])
      const [x2, z2] = toWorld(b[0], b[1])
      const v = Math.hypot(x2 - x, z2 - z) / 0.25
      const l = Math.max(1e-3, v * 0.25)
      pos.setXYZ(i, x, PITCH.y, z)
      mov.setXYZW(i, (x2 - x) / l, (z2 - z) / l, Math.min(1, v / 5), hash(i + 5))
    }
    pos.needsUpdate = mov.needsUpdate = true
    const q = ballAt(t)
    const [bx, bz] = toWorld(q[0], q[1])
    ball.position.set(bx, PITCH.y + q[2], bz)
  }
  update(0)
  return { mesh, update }
}

// ── goals, boards, ribbon ────────────────────────────────────────────────────
const flatFrag = (body) => `${LIGHT} uniform sampler2D uMap; varying vec2 vUv; varying float vD; void main(){ vec4 c = vec4(1.0); ${body} gl_FragColor = vec4(haze(c.rgb, vD), c.a); ${TAIL} }`
const flatVert = `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`

function goals() {
  const g = new Group()
  const white = new ShaderMaterial({ uniforms: uniforms({ uMap: { value: null } }), vertexShader: flatVert, fragmentShader: flatFrag('c.rgb = vec3(0.92) * (uAmb + uKey * 0.6 + uFlood * 1.1);') })
  const net = new ShaderMaterial({
    uniforms: uniforms({ uMap: { value: null } }), vertexShader: flatVert, side: DoubleSide, transparent: true, depthWrite: false,
    fragmentShader: flatFrag('vec2 q = abs(fract(vUv * vec2(46.0, 16.0)) - 0.5); float l = smoothstep(0.40, 0.48, max(q.x, q.y)); c = vec4(vec3(0.85) * (uAmb + uFlood), 0.12 + 0.4 * l);'),
  })
  const frame = mergeGeometries([
    new BoxGeometry(0.14, 2.5, 0.14).translate(0, 1.25, -3.66),
    new BoxGeometry(0.14, 2.5, 0.14).translate(0, 1.25, 3.66),
    new BoxGeometry(0.14, 0.14, 7.46).translate(0, 2.5, 0),
  ])
  for (const s of [-1, 1]) {
    const one = new Group()
    one.add(new Mesh(frame, white))
    const back = new Mesh(new PlaneGeometry(7.3, 3.1), net)
    back.rotation.set(0, Math.PI / 2, 0)
    back.position.set(1.5, 1.2, 0)
    back.rotateX(-0.45)
    one.add(back)
    const [x, z] = toWorld(s * 52.5, 0)
    one.position.set(x, PITCH.y, z)
    one.rotation.y = PITCH_YAW + (s > 0 ? 0 : Math.PI)
    g.add(one)
  }
  return g
}

function boards(tex) {
  const t = tex.clone()
  t.wrapS = RepeatWrapping
  const m = new ShaderMaterial({ uniforms: uniforms({ uMap: { value: t } }), side: DoubleSide, vertexShader: flatVert, fragmentShader: flatFrag('vec2 q = vec2(gl_FrontFacing ? vUv.x : 1.0 - vUv.x, vUv.y); q.x = q.x * 4.0 + uTime * 0.03; c.rgb = texture2D(uMap, q).rgb * (0.35 + 1.15 * max(uFlood, uNight));') })
  const g = new Group()
  const X = 58.5
  const Z = 38.6
  for (const [w, x, z, r] of [[2 * X, 0, -Z, 0], [2 * X, 0, Z, Math.PI], [2 * Z, -X, 0, Math.PI / 2], [2 * Z, X, 0, -Math.PI / 2]]) {
    const geo = new PlaneGeometry(w, 1)
    if (w < 100) {
      const uv = geo.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (Z / X))
    }
    const b = new Mesh(geo, m)
    const [wx, wz] = toWorld(x, z)
    b.position.set(wx, PITCH.y + 0.5, wz)
    b.rotation.y = PITCH_YAW + r
    g.add(b)
  }
  return g
}

// a strip of moving words along the front edge of a tier
function ribbon(ring, y, h, tex, rep) {
  if (!ring) return null
  const n = ring.length
  const pos = []
  const uv = []
  const ix = []
  let s = 0
  const len = ring.reduce((a, p, i) => a + Math.hypot(p[0] - ring[(i + 1) % n][0], p[1] - ring[(i + 1) % n][1]), 0)
  for (let i = 0; i <= n; i++) {
    const p = ring[i % n]
    const d = Math.hypot(p[0], p[1])
    const k = (d - 0.25) / d
    pos.push(p[0] * k, y, p[1] * k, p[0] * k, y + h, p[1] * k)
    uv.push((s / len) * rep, 0, (s / len) * rep, 1)
    const q = ring[(i + 1) % n]
    s += Math.hypot(p[0] - q[0], p[1] - q[1])
    if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  const t = tex.clone()
  t.wrapS = RepeatWrapping
  const m = new Mesh(g, new ShaderMaterial({ uniforms: uniforms({ uMap: { value: t } }), side: DoubleSide, vertexShader: flatVert, fragmentShader: flatFrag('c.rgb = texture2D(uMap, vec2(vUv.x + uTime * 0.008, vUv.y)).rgb * 1.5 * uFlood + vec3(0.02) * uAmb;') }))
  m.frustumCulled = false
  return m
}

// the light that rises out of the open roof into the dusty air
function halo() {
  const m = new ShaderMaterial({
    uniforms: uniforms({ uMap: { value: null }, uTint: SU.uHaloC }),
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 c = viewMatrix * vec4(0.0, 78.0, 0.0, 1.0); vD = -c.z; c.xy += position.xy * vec2(620.0, 300.0) + vec2(0.0, 55.0); c.z += 60.0; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `${LIGHT} uniform vec3 uTint; varying vec2 vUv; varying float vD;
      void main(){ vec2 p = (vUv - vec2(0.5, 0.36)) * vec2(1.0, vUv.y > 0.36 ? 0.8 : 1.5); float r = length(p) * 2.0;
      float a = pow(max(0.0, 1.0 - r), 2.6); a *= smoothstep(150.0, 330.0, vD) * uFlood * (1.0 - uBlack);
      gl_FragColor = vec4(uTint * a * 0.5, 1.0); ${TAIL} }`,
  })
  const q = new Mesh(new PlaneGeometry(1, 1), m)
  q.frustumCulled = false
  q.renderOrder = 4
  return q
}

export default function Life({ model, onReady }) {
  const { size } = useThree()
  const [group, setGroup] = useState(null)
  const [lines, setLines] = useState(null)

  useEffect(() => {
    if (!model) return
    let dead = false
    model.updateMatrixWorld(true)
    const by = {}
    model.traverse((o) => o.isMesh && (by[o.name] = o))
    new TextureLoader().loadAsync(flagUrl).then((flag) => {
      if (dead) return
      flag.colorSpace = SRGBColorSpace
      flag.anisotropy = 8
      const atlas = peopleAtlas()
      const words = ribbonTexture()
      const g = new Group()
      g.name = 'life'
      const sample = flagSampler(flag.image)

      // the stands. The level treads between the tiers are walkways: only a few people there
      const slab = (y) => (y > 15.7 && y < 18.8) || (y > 31.5 && y < 34.7) || (y > 40.9 && y < 44.1) || (y > 55.6 && y < 56.7)
      const r0 = rng(5)
      const seats = scatter(by.bowl, { density: COARSE ? 0.55 : 1.25, gap: COARSE ? 0.85 : 0.62, seed: 3, accept: (x, y) => y > 0.9 && (!slab(y) || r0() < 0.16) })
      // the flag of cards: a wide field of the lower and middle stands, facing the camera as it comes in
      const TH = 1.9
      const HALF = 0.5
      const paint = (x, y, z, r, c) => {
        let d = Math.atan2(z, x) - TH
        if (d > Math.PI) d -= Math.PI * 2
        if (d < -Math.PI) d += Math.PI * 2
        // one stripe to a tier: red above, white with the words in the middle, black below
        const v = y > 34.7 && y < 52 ? ((52 - y) / 17.3) * 0.33 : y > 18.7 && y < 31.4 ? 0.34 + ((31.4 - y) / 12.7) * 0.32 : y > 5 && y < 15.7 ? 0.67 + ((15.7 - y) / 10.7) * 0.32 : -1
        if (Math.abs(d) < HALF && v >= 0) {
          sample(0.5 + d / (2 * HALF), v, c)
          return true
        }
        c.set(HOME[Math.floor(r() * HOME.length)])
        const k = 0.8 + r() * 0.25
        c.multiplyScalar(k)
        return false
      }
      g.add(peopleMesh(atlas, seats, paint, { seed: 8 }))
      if (by.bowl2) {
        const s2 = scatter(by.bowl2, { density: COARSE ? 0.25 : 0.6, gap: 0.8, seed: 4, accept: (x, y) => y > 1.2 })
        g.add(peopleMesh(atlas, s2, paint, { seed: 9, centre: [-547.1, 23.7] }))
      }

      // outside: the promenade and the paths
      const out = (x, y, z) => {
        const d = Math.hypot(x, z)
        return d > 172 && d < 470 && y > -4
      }
      const walk = []
      if (by.stone) walk.push(...scatter(by.stone, { density: 0.02, gap: 1.6, seed: 11, accept: out }))
      if (by.paving) walk.push(...scatter(by.paving, { density: 0.02, gap: 1.6, seed: 12, accept: out }))
      const cap = (COARSE ? 1200 : 3200) * 3
      const every = Math.max(1, Math.ceil(walk.length / cap))
      const some = []
      for (let i = 0; i < walk.length / 3; i += every) some.push(walk[i * 3], walk[i * 3 + 1], walk[i * 3 + 2])
      g.add(peopleMesh(atlas, some, (x, y, z, r, c) => void c.set(STREET[Math.floor(r() * STREET.length)]), { walk: true, seed: 10 }))

      // flags
      const r = rng(21)
      const list = []
      const n = seats.length / 3
      for (let i = 0; i < (COARSE ? 260 : 760); i++) {
        const k = Math.floor(r() * n) * 3
        const big = r() < 0.12
        list.push({ p: [seats[k], seats[k + 1] + 1.1, seats[k + 2]], s: r(), w: big ? 3.4 : 1.3 + r() * 0.6, l: big ? 3.6 : 1.7, held: true })
      }
      // the masts on the plaza, found on the paving itself round the main front
      const ground = [...some]
      let placed = 0
      const near = []
      for (let i = 0; i < ground.length / 3 && placed < 26; i++) {
        const x = ground[i * 3]
        const y = ground[i * 3 + 1]
        const z = ground[i * 3 + 2]
        const d = Math.hypot(x, z)
        if (d < 200 || d > 400) continue
        if (near.some((q) => Math.hypot(q[0] - x, q[1] - z) < 46)) continue
        near.push([x, z])
        list.push({ p: [x, y, z], s: r(), w: 9.5, l: 24, held: false })
        placed++
      }
      g.add(flagMesh(flag, list))

      const tm = teams()
      g.add(tm.mesh, goals(), boards(words), halo())
      const r1 = ribbon(rowEdge(by.bowl, 34.7, 34.95), 33.55, 1.15, words, 9)
      const r2 = ribbon(rowEdge(by.bowl, 18.8, 19.0), 17.7, 1.05, words, 8)
      if (r1) g.add(r1)
      if (r2) g.add(r2)

      // the light lines under the roof
      const edges = roofEdges(by.roof, {})
      if (edges.length) {
        const lg = new LineSegmentsGeometry()
        lg.setPositions(edges)
        const lm = new LineMaterial({ color: 0xffffff, linewidth: 0.55, worldUnits: true, transparent: true, depthWrite: false, fog: false })
        const ls = new LineSegments2(lg, lm)
        ls.frustumCulled = false
        g.add(ls)
        setLines(lm)
        SU.lines = lm
      }
      SU.life = tm.update
      SU.stats = { seats: n, walkers: some.length / 3, flags: list.length, edges: edges.length / 6, masts: near }
      setGroup(g)
      onReady && onReady()
    }).catch((e) => {
      console.error('Stadium life failed:', e)
      onReady && onReady()
    })
    return () => {
      dead = true
      SU.life = null
      SU.lines = null
    }
  }, [model, onReady])

  useEffect(() => {
    if (lines) lines.resolution.set(size.width, size.height)
  }, [lines, size.width, size.height])

  return group ? <primitive object={group} /> : null
}

