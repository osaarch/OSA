import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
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
// the back rows of a tier sit in the shade of the one above
float tier(float y){ return 1.0 - 0.5 * smoothstep(9.0, 15.9, y) * step(y, 17.0) - 0.5 * smoothstep(25.0, 31.8, y) * step(y, 33.4) - 0.42 * smoothstep(37.0, 41.2, y) * step(y, 43.0) - 0.45 * smoothstep(50.0, 66.0, y); }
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
varying vec2 vUv; varying vec3 vCol; varying float vSkin; varying float vD; varying float vH; varying float vFlash; varying float vIn; varying float vCard; varying float vOcc;
float h1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
void main(){
  vec3 p = iPos;
  float seed = iRnd.x; vOcc = uWalk > 0.5 ? 1.0 : tier(iPos.y);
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
varying vec2 vUv; varying vec3 vCol; varying float vSkin; varying float vD; varying float vH; varying float vFlash; varying float vIn; varying float vCard; varying float vOcc;
void main(){
  vec4 t = texture2D(uMap, vUv);
  t = mix(t, vec4(1.0, 0.0, 0.0, 1.0), vCard * step(0.32, vH)); // the card held up
  // far away the figure is smaller than a pixel: keep it solid instead of letting it dissolve
  if (t.a < mix(0.5, 0.18, smoothstep(60.0, 260.0, vD))) discard;
  vec3 m = t.rgb / max(t.a, 0.2);
  vec3 skin = mix(vec3(0.50, 0.30, 0.19), vec3(0.72, 0.47, 0.32), vSkin);
  vec3 col = vCol * m.r + skin * m.g + vec3(0.03, 0.026, 0.028) * m.b * 1.4;
  float depth = mix(mix(0.30, 1.1, smoothstep(0.1, 0.85, vH)), 0.95, vCard * 0.8); // people stand in one another's shade
  vec3 lit = col * depth * (uAmb + uKey * mix(0.75, 0.32, vIn) + vec3(1.0, 0.96, 0.9) * uFlood * mix(0.16, 0.92, vIn) * mix(vOcc, 1.0, 0.45 * vCard));
  lit += vec3(1.0, 0.98, 0.95) * vFlash * 3.0 * smoothstep(0.6, 0.8, vH);
  gl_FragColor = vec4(haze(lit, vD), 1.0);
  ${TAIL}
}`

function peopleMesh(atlas, pts, colourOf, { walk = false, centre = [0, 0], seed = 1, dirOf = null, name = '' } = {}) {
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
    const d = dirOf ? dirOf(x, y, z, r) : null
    wk.set(d ? [d[0], d[1], 0.9 + r() * 0.6] : [Math.cos(a), Math.sin(a), 0.9 + r() * 0.6], i * 3)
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
  mesh.name = name || (walk ? 'walkers' : 'crowd')
  return mesh
}

// three colours, the flag's own. Neighbouring blocks of seats lean to red or to white, so the stands read as
// a crowd that came together, not as confetti
const REDS = ['#d40f1d', '#c40c19', '#e0101f', '#a80a15']
const WHITES = ['#f2f0ec', '#ffffff', '#e4e1da']
const DARKS = ['#15151a', '#22232a']
const STREET = ['#e8e4da', '#f2efe8', '#2a2c33', '#3a4a63', '#8b7a63', '#17181c', '#b8a88c', '#6b2b2b', '#c9c2b4', '#50604f']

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
attribute vec3 aPart; // x: 0 skin 1 shirt 2 shorts 3 hair 4 socks 5 boots · y: ±1 legs, ±2 arms · z: below the knee / elbow
${LIGHT}
varying vec3 vN; varying vec3 vC; varying float vD;
void turn(inout vec3 p, inout vec3 n, float a, float piv){
  float c = cos(a), s = sin(a); float y = p.y - piv;
  p = vec3(p.x * c - y * s, piv + p.x * s + y * c, p.z); n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
}
void main(){
  vec3 p = position; vec3 n = normal;
  float run = iMove.z; float ph = uTime * 8.6 * (0.5 + 0.5 * run) + iMove.w * 40.0;
  float sg = sign(aPart.y);
  if (abs(aPart.y) > 1.5) {
    if (aPart.z > 0.5) turn(p, n, 0.35 + 1.15 * run, 1.17);
    turn(p, n, sin(ph) * -sg * 0.85 * run + 0.04, 1.44);
  } else if (abs(aPart.y) > 0.5) {
    if (aPart.z > 0.5) turn(p, n, -(0.12 + 1.35 * max(0.0, cos(ph) * sg)) * run, 0.5);
    turn(p, n, sin(ph) * sg * 0.78 * run + 0.10 * run, 0.93);
  } else {
    turn(p, n, -0.17 * run, 0.93); // leaning into the run
    p.z += sin(ph) * 0.02 * run;
  }
  p.y += abs(sin(ph)) * 0.075 * run - 0.02 * run;
  p *= 1.16;
  vec3 w = vec3(p.x * iMove.x - p.z * iMove.y, p.y, p.x * iMove.y + p.z * iMove.x) + iPos;
  vN = vec3(n.x * iMove.x - n.z * iMove.y, n.y, n.x * iMove.y + n.z * iMove.x);
  float k = aPart.x;
  vec3 skin = mix(vec3(0.42, 0.25, 0.16), vec3(0.66, 0.43, 0.30), iMove.w);
  vC = k < 0.5 ? skin : k < 1.5 ? iShirt * (0.93 + 0.07 * step(0.0, sin(position.z * 60.0))) : k < 2.5 ? iShorts : k < 3.5 ? vec3(0.025, 0.02, 0.018) : k < 4.5 ? iShirt * 0.95 : vec3(0.05);
  vec4 mv = viewMatrix * vec4(w, 1.0); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`
// under four banks of lamps everyone on the grass throws four faint shadows
const shadeVert = /* glsl */ `
attribute vec3 iPos; attribute vec4 iMove; attribute float aDir;
${LIGHT}
varying vec2 vUv; varying float vD;
void main(){
  float a = 0.62 + aDir * 1.5708; vec2 d = vec2(cos(a), sin(a));
  vec2 q = d * (position.x * 2.1 - 0.12) + vec2(-d.y, d.x) * position.y * (0.42 + 0.25 * position.x);
  vUv = vec2(position.x, position.y); vec4 mv = viewMatrix * vec4(iPos.x + q.x, iPos.y + 0.035, iPos.z + q.y, 1.0); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const shadeFrag = /* glsl */ `
${LIGHT}
varying vec2 vUv; varying float vD;
void main(){ float a = (1.0 - smoothstep(0.2, 0.5, abs(vUv.y))) * (1.0 - smoothstep(0.35, 1.0, vUv.x)) * smoothstep(0.0, 0.05, vUv.x);
  gl_FragColor = vec4(0.0, 0.008, 0.0, a * 0.42 * (1.0 - uBlack)); }`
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
  const add = (g, part, swing, low, x, y, z, sx = 1, sy = 1, sz = 1) => {
    g = g.index ? g.toNonIndexed() : g
    g.scale(sx, sy, sz)
    g.computeVertexNormals()
    g.translate(x, y, z)
    const n = g.attributes.position.count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set([part, swing, low], i * 3)
    g.setAttribute('aPart', new Float32BufferAttribute(a, 3))
    g.deleteAttribute('uv')
    parts.push(g)
  }
  // a body turned on a profile: hips, waist, chest, shoulders, flattened front to back
  const lathe = (pts) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 14)
  add(lathe([[0.13, 0.96], [0.155, 1.0], [0.148, 1.12], [0.17, 1.28], [0.195, 1.4], [0.185, 1.47], [0.1, 1.525], [0.055, 1.54]]), 1, 0, 0, 0, 0, 0, 0.66, 1, 1.05)
  add(lathe([[0.0, 0.84], [0.15, 0.85], [0.172, 0.93], [0.158, 1.02], [0.0, 1.03]]), 2, 0, 0, 0, 0, 0, 0.78, 1, 1.02)
  add(new CapsuleGeometry(0.048, 0.07, 2, 8), 0, 0, 0, 0.005, 1.555, 0)
  add(new SphereGeometry(0.098, 14, 12), 0, 0, 0, 0.02, 1.68, 0, 1.04, 1.24, 0.86)
  add(new SphereGeometry(0.104, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 3, 0, 0, 0.008, 1.695, 0, 1.06, 1.16, 0.9)
  for (const s of [-1, 1]) {
    add(new CylinderGeometry(0.098, 0.112, 0.3, 10), 2, s, 0, 0, 0.78, s * 0.093)
    add(new CylinderGeometry(0.07, 0.054, 0.2, 9), 0, s, 0, 0, 0.58, s * 0.092)
    add(new SphereGeometry(0.056, 8, 6), 0, s, 0, 0.004, 0.49, s * 0.092)
    add(new CylinderGeometry(0.052, 0.062, 0.16, 9), 4, s, 1, 0, 0.4, s * 0.092)
    add(new CylinderGeometry(0.062, 0.038, 0.24, 9), 4, s, 1, 0, 0.2, s * 0.092)
    add(new CapsuleGeometry(0.043, 0.15, 3, 8).rotateZ(Math.PI / 2), 5, s, 1, 0.055, 0.05, s * 0.092, 1, 0.85, 1)
    add(new SphereGeometry(0.075, 10, 8), 1, s * 2, 0, 0, 1.43, s * 0.2)
    add(new CylinderGeometry(0.066, 0.062, 0.2, 9), 1, s * 2, 0, 0, 1.33, s * 0.232)
    add(new CylinderGeometry(0.043, 0.038, 0.1, 8), 0, s * 2, 0, 0, 1.2, s * 0.238)
    add(new CylinderGeometry(0.038, 0.028, 0.23, 8), 0, s * 2, 1, 0, 1.05, s * 0.238)
    add(new SphereGeometry(0.038, 8, 6), 0, s * 2, 1, 0, 0.91, s * 0.238, 0.9, 1.25, 0.6)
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
    const k = Math.max((1 - d / 16) * 0.5, 0.96 * Math.exp((-d * d) / 70))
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
  const sg = new InstancedBufferGeometry()
  const sp = []
  const sd = []
  const si = []
  for (let k = 0; k < 4; k++) {
    sp.push(0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0)
    sd.push(k, k, k, k)
    si.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3)
  }
  sg.setAttribute('position', new Float32BufferAttribute(sp, 3))
  sg.setAttribute('aDir', new Float32BufferAttribute(sd, 1))
  sg.setIndex(si)
  sg.setAttribute('iPos', pos)
  sg.setAttribute('iMove', mov)
  sg.instanceCount = N
  const shade = new Mesh(sg, new ShaderMaterial({ vertexShader: shadeVert, fragmentShader: shadeFrag, uniforms: uniforms({}), transparent: true, depthWrite: false, side: DoubleSide }))
  shade.frustumCulled = false
  shade.renderOrder = 1
  mesh.add(shade)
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

// The great flag. It lies over the heads of the whole long stand, from the back of the top tier to the front
// rows, so it follows the slope of the stands; hands under it keep it moving.
// from the front rows to the back of the top tier, 176 m across: the whole long stand. The words keep their own
// proportion (as on a flag 132 m wide); only the three stripes run on to the ends of the cloth.
const FLAG = { y0: 3, y1: 65, wide: 88, words: 66 }
function tifo(bowl, map, th) {
  const rows = []
  for (let y = 2; y <= 66; y += 2) {
    const ring = rowEdge(bowl, y - 1.1, y + 1.1, 360)
    if (ring) rows.push([y, ring.map((p) => Math.hypot(p[0], p[1]))])
  }
  const ringAt = (q, a) => {
    const f = ((((a + Math.PI) / (Math.PI * 2)) * 360 - 0.5) % 360 + 360) % 360
    const i = Math.floor(f)
    return q[i] + (q[(i + 1) % 360] - q[i]) * (f - i)
  }
  const radius = (y, a) => {
    let i = 0
    while (i < rows.length - 2 && rows[i + 1][0] < y) i++
    const k = Math.max(0, Math.min(1, (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0])))
    return ringAt(rows[i][1], a) * (1 - k) + ringAt(rows[i + 1][1], a) * k
  }
  const NX = 150
  const NY = 70
  const W1 = NX + 1
  // how far out the stand is at every point of the cloth, measured square to the halfway line, so the flag
  // stays a true rectangle while it follows the curve of the rows
  const raw = new Float32Array(W1 * (NY + 1))
  for (let j = 0; j <= NY; j++) {
    const y = FLAG.y1 - ((FLAG.y1 - FLAG.y0) * j) / NY
    for (let i = 0; i <= NX; i++) {
      const x = ((i / NX) * 2 - 1) * FLAG.wide
      let d = 90
      for (let q = 0; q < 14; q++) {
        const r = radius(y, th + Math.atan2(x, d))
        d += (Math.sqrt(Math.max(400, r * r - x * x)) - d) * 0.7
      }
      raw[j * W1 + i] = d
    }
  }
  const smooth = (src, n) => {
    let a = src
    for (let pass = 0; pass < n; pass++) {
      const b = a.slice()
      for (let j = 0; j <= NY; j++)
        for (let i = 0; i <= NX; i++) {
          const at = (q, w) => a[Math.max(0, Math.min(NY, q)) * W1 + Math.max(0, Math.min(NX, w))]
          b[j * W1 + i] = (at(j, i) * 4 + at(j - 1, i) * 2 + at(j + 1, i) * 2 + at(j, i - 1) + at(j, i + 1)) / 10
        }
      a = b
    }
    return a
  }
  // drawn taut between the tiers, but never behind the front of a row
  const taut = smooth(raw, 16)
  const cloth = smooth(taut.map((d, k) => Math.min(d, raw[k])), 4)
  const g = new PlaneGeometry(1, 1, NX, NY)
  const p = g.attributes.position
  const uv = g.attributes.uv
  const ca = Math.cos(th)
  const sa = Math.sin(th)
  for (let j = 0; j <= NY; j++)
    for (let i = 0; i <= NX; i++) {
      const x = ((i / NX) * 2 - 1) * FLAG.wide
      uv.setX(j * W1 + i, Math.max(0.004, Math.min(0.996, 0.5 + (x / FLAG.words) * 0.5)))
      const y = FLAG.y1 - ((FLAG.y1 - FLAG.y0) * j) / NY
      const d = cloth[j * W1 + i] - 2.4
      // seen from the pitch the hoist is on the left
      p.setXYZ(j * W1 + i, ca * d - sa * x, y + 3.2, sa * d + ca * x)
    }
  g.computeVertexNormals()
  const m = new Mesh(g, new ShaderMaterial({
    side: DoubleSide,
    uniforms: uniforms({ uMap: { value: map } }),
    vertexShader: `${LIGHT} varying vec2 vUv; varying float vD; varying float vS; void main(){ vUv = uv; vec3 p = position; float a = (position.x - position.z * 0.27) * 0.23 - uTime * 1.5 + sin(uv.y * 9.0 + uTime * 0.7) * 1.2; float b = uv.y * 24.0 + uTime * 1.1 + uv.x * 5.0; p.y += (sin(a) * 0.5 + sin(b) * 0.4); vS = 0.93 + 0.10 * cos(a) + 0.07 * cos(b); vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${LIGHT} uniform sampler2D uMap; varying vec2 vUv; varying float vD; varying float vS; void main(){ vec3 c = max(texture2D(uMap, vUv).rgb, vec3(0.012)) * vS; gl_FragColor = vec4(haze(c * (uAmb + uKey * 0.6 + vec3(1.0, 0.97, 0.92) * uFlood * 0.74), vD), 1.0); ${TAIL} }`,
  }))
  m.frustumCulled = false
  m.visible = true
  m.name = 'tifo'
  return m
}

// banks of lamps along the edge of the open roof
function lamps(edges) {
  const p = []
  for (let i = 0; i < edges.length; i += 6) {
    const [x0, y0, z0, x1, y1, z1] = edges.slice(i, i + 6)
    if (Math.hypot((x0 + x1) / 2, (z0 + z1) / 2) > 128 || y0 < 52) continue
    const n = Math.floor(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 5)
    for (let k = 1; k < n; k++) p.push(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n - 0.5, z0 + ((z1 - z0) * k) / n)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3))
  const m = new Points(g, new ShaderMaterial({
    uniforms: uniforms({ uPx: SU.uPx }), transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `${LIGHT} uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * 3.4 / -mv.z, 1.5, 90.0); vec3 look = normalize(cameraPosition - position); vA = uFlood * smoothstep(-0.05, 0.25, -look.y + 0.12) * (1.0 - uBlack); }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 3.0) * 1.1 + smoothstep(0.24, 0.1, r) * 2.4; gl_FragColor = vec4(vec3(1.0, 0.94, 0.84) * a * vA, 1.0); ${TAIL} }`,
  }))
  m.frustumCulled = false
  m.renderOrder = 6
  return m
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

      // the stands. The level treads between the tiers are walkways: only a few people there
      const slab = (y) => (y > 15.7 && y < 18.8) || (y > 31.5 && y < 34.7) || (y > 40.9 && y < 44.1) || (y > 55.6 && y < 56.7)
      // the great flag: one cloth drawn over the middle of the long stand, square to the halfway line
      const TH = 1.306 // the middle of the long stand, square to the halfway line
      const under = (x, y, z) => {
        const out = x * Math.cos(TH) + z * Math.sin(TH)
        const along = z * Math.cos(TH) - x * Math.sin(TH)
        return out > 0 && Math.abs(along) < FLAG.wide - 0.6 && y > FLAG.y0 + 0.5 && y < FLAG.y1 + 0.5
      }
      const r0 = rng(5)
      const seats = scatter(by.bowl, { density: COARSE ? 0.55 : 1.25, gap: COARSE ? 0.85 : 0.62, seed: 3, accept: (x, y, z) => y > 0.9 && !under(x, y, z) && (!slab(y) || r0() < 0.16) })
      const paint = (x, y, z, r, c) => {
        const block = hash(Math.floor((Math.atan2(z, x) + 4) * 5.2) * 7 + (y > 18 ? 3 : 0) + (y > 34 ? 5 : 0) + (y > 43.5 ? 11 : 0))
        const q = r()
        const set = q < 0.13 ? DARKS : q < 0.13 + (block > 0.42 ? 0.72 : 0.24) ? REDS : WHITES
        c.set(set[Math.floor(r() * set.length)])
        const k = 0.78 + r() * 0.25
        c.multiplyScalar(k)
        return false
      }
      g.add(peopleMesh(atlas, seats, paint, { seed: 8 }))
      if (by.bowl2) {
        const s2 = scatter(by.bowl2, { density: COARSE ? 0.25 : 0.6, gap: 0.8, seed: 4, accept: (x, y) => y > 1.2 })
        g.add(peopleMesh(atlas, s2, paint, { seed: 9, centre: [-547.1, 23.7], name: 'crowd2' }))
      }

      // outside: the promenade and the paths
      const out = (x, y, z) => {
        const d = Math.hypot(x, z)
        return d > 172 && d < 470 && y > -4
      }
      const walk = []
      if (by.stone) walk.push(...scatter(by.stone, { density: 0.02, gap: 1.6, seed: 11, accept: out }))
      if (by.paving) walk.push(...scatter(by.paving, { density: 0.02, gap: 1.6, seed: 12, accept: out }))
      const cap = (COARSE ? 1200 : 3400) * 3
      const every = Math.max(1, Math.ceil(walk.length / cap))
      const some = []
      for (let i = 0; i < walk.length / 3; i += every) some.push(walk[i * 3], walk[i * 3 + 1], walk[i * 3 + 2])
      g.add(peopleMesh(atlas, some, (x, y, z, r, c) => void c.set(STREET[Math.floor(r() * STREET.length)]), {
        walk: true, seed: 10, name: 'walkers-out',
        dirOf: (x, y, z, q) => {
          if (q() > 0.74) return null
          const a = Math.atan2(-z, -x) + (q() - 0.5) * 0.5
          return [Math.cos(a), Math.sin(a)]
        },
      }))
      // the queues at the gates: close to the doors, all going in
      const gate = []
      for (const k of ['stone', 'paving', 'ground']) if (by[k]) gate.push(...scatter(by[k], { density: 0.16, gap: 0.9, seed: 14, accept: (x, y, z) => { const d = Math.hypot(x, z); return d > 168 && d < 236 && y > -3 && hash(Math.floor(Math.atan2(z, x) * 9) + 2) > 0.5 } }))
      g.add(peopleMesh(atlas, gate.slice(0, (COARSE ? 1000 : 3600) * 3), (x, y, z, q, c) => { const set = q() < 0.4 ? REDS : q() < 0.6 ? WHITES : STREET; c.set(set[Math.floor(q() * set.length)]) }, {
        walk: true, seed: 15, name: 'walkers-out', dirOf: (x, y, z) => { const d = Math.hypot(x, z); return [-x / d, -z / d] },
      }))
      // inside: people still finding their seats along the walkways, and the staff round the pitch
      const aisle = scatter(by.bowl, { density: 0.12, gap: 1, seed: 16, accept: (x, y) => (y > 15.7 && y < 16.2) || (y > 31.6 && y < 32.1) || (y > 41 && y < 41.5) })
      g.add(peopleMesh(atlas, aisle, paint, { walk: true, seed: 17, dirOf: (x, y, z, q) => { const d = Math.hypot(x, z) * (q() > 0.5 ? 1 : -1); return [-z / d, x / d] } }))
      const staff = []
      const q0 = rng(18)
      for (let i = 0; i < 120; i++) {
        const longSide = q0() < 0.6
        const e = q0() < 0.5 ? -1 : 1
        const [x, z] = longSide ? toWorld((q0() - 0.5) * 112, e * (40.5 + q0() * 1.8)) : toWorld(e * (60.5 + q0() * 2.5), (q0() - 0.5) * 70)
        staff.push(x, PITCH.y, z)
      }
      g.add(peopleMesh(atlas, staff, (x, y, z, q, c) => void c.set(q() < 0.35 ? '#e8b51c' : DARKS[Math.floor(q() * 2)]), { seed: 19 }))

      g.add(tifo(by.bowl, flag, TH))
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
        g.add(ls, lamps(edges))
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

