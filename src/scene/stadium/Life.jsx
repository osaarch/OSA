import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { SU } from './materials'
import { COARSE, flatFrag, flatVert, hash, LIGHT, PITCH, PITCH_YAW, TAIL, toWorld, uniforms } from './shared'
import { teams } from './Match'
import { associationTexture, cards, honourGuard, ledGlow, MASTS, show, slope, STRIPE } from './Show'
import { peopleAtlas, rng, roofEdges, scatter } from './lifeData'
import flagUrl from '../../assets/stadium/flag-iraq.webp'

// ─────────────────────────────────────────────────────────────────────────────
//  THE LIFE OF THE STADIUM     a full house on a match night
//  · the crowd: one figure per seat, standing, clapping, jumping, with a wave that runs round the bowl
//  · Iraqi flags: hundreds waved in the stands, and tall ones on the plaza
//  · the match itself (Match.js), and everything that makes it a World Cup final: the screen, the boards, the flag of
//    cards, the VIP level, the players' entrance (Show.js)
//  · people walking on the promenade outside
//  · the light lines under the roof planes, and the light that rises out of the bowl
//  All instanced and animated in the shaders; the frame loop only writes the shared uniforms (SU).
// ─────────────────────────────────────────────────────────────────────────────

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
    rnd[i * 4 + 3] = card === 2 ? 4 + Math.floor(r() * 3) : card ? 7.5 : walk ? Math.floor(r() * 4) : q < 0.52 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 4)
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
  vec3 col = vPole > 0.5 ? vec3(0.55) : texture2D(uMap, vec2(gl_FrontFacing ? vUv.x : 1.0 - vUv.x, vUv.y)).rgb * vShade; // the words read the right way round from both sides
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

// ── goals, boards, ribbon ────────────────────────────────────────────────────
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
    Promise.all([new TextureLoader().loadAsync(flagUrl), import('../../assets/stadium/player.json')]).then(([flag, { default: player }]) => {
      if (dead) return
      flag.colorSpace = SRGBColorSpace
      flag.anisotropy = 8
      const atlas = peopleAtlas()
      const g = new Group()
      g.name = 'life'

      // the stands. The level treads between the tiers are walkways: only a few people there
      const slab = (y) => (y > 15.7 && y < 18.8) || (y > 31.5 && y < 34.7) || (y > 40.9 && y < 44.1) || (y > 55.6 && y < 56.7)
      const r0 = rng(5)
      const seats = scatter(by.bowl, { density: COARSE ? 0.5 : 1.0, gap: COARSE ? 0.9 : 0.66, seed: 3, accept: (x, y, z) => y > 0.9 && (!slab(y) || r0() < 0.12) })
      const mix = (sets, r, c) => {
        const set = sets[r() < 0.86 ? 0 : 1]
        c.set(set[Math.floor(r() * set.length)]).multiplyScalar(0.8 + r() * 0.24)
      }
      const crowd = (x, y, z, r, c) => mix(r() < 0.5 ? [REDS, DARKS] : [WHITES, DARKS], r, c)
      // the whole house is the flag: black below, white in the middle, red on top
      const paint = (x, y, z, r, c) => {
        mix(y > STRIPE[0] ? [REDS, DARKS] : y > STRIPE[1] ? [WHITES, DARKS] : [DARKS, DARKS], r, c)
        return 2
      }
      g.add(peopleMesh(atlas, seats, paint, { seed: 8 }))
      const cells = new Set()
      const last = new Float32Array(180)
      const cell = (a) => Math.floor(((a + Math.PI) / (Math.PI * 2)) * 180) % 180
      for (let i = 0; i < seats.length; i += 3) {
        const [x, y, z] = [seats[i], seats[i + 1], seats[i + 2]]
        if (y < 11) for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) cells.add(`${Math.round(x / 1.5) + p},${Math.round(z / 1.5) + q}`)
        const k = cell(Math.atan2(z, x))
        if (y > last[k]) last[k] = y
      }
      const house = { radius: slope(by.bowl), image: flag.image, seated: (x, y, z) => cells.has(`${Math.round(x / 1.5)},${Math.round(z / 1.5)}`), ceiling: (a) => last[cell(a)] }
      g.add(
        cards({ ...house, part: 'stand', step: COARSE ? 1.1 : 0.74, size: COARSE ? 1.0 : 0.68 }),
        cards({ ...house, part: 'round', step: COARSE ? 1.75 : 0.82, size: COARSE ? 1.6 : 0.76 }),
      )
      if (by.bowl2) {
        const s2 = scatter(by.bowl2, { density: COARSE ? 0.25 : 0.6, gap: 0.8, seed: 4, accept: (x, y) => y > 1.2 })
        g.add(peopleMesh(atlas, s2, crowd, { seed: 9, centre: [-547.1, 23.7], name: 'crowd2' }))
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

      g.add(peopleMesh(atlas, honourGuard(), (x, y, z, q, c) => void c.set(q() < 0.5 ? '#0b7a3b' : '#f4f4f2'), { seed: 25 }))
      // flags
      const r = rng(21)
      const list = []
      // only in the lower rows, so the colours above stay whole
      const low = []
      for (let i = 0; i < seats.length; i += 3) if (seats[i + 1] < 9) low.push(seats[i], seats[i + 1], seats[i + 2])
      const n = low.length / 3
      for (let i = 0; i < (COARSE ? 90 : 170); i++) {
        const k = Math.floor(r() * n) * 3
        const big = r() < 0.12
        list.push({ p: [low[k], low[k + 1] + 1.1, low[k + 2]], s: r(), w: big ? 3.4 : 1.3 + r() * 0.6, l: big ? 3.6 : 1.7, held: true })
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
      // the country's flags and the football association's, on masts either side of the players' entrance and in the stands
      const assoc = []
      for (const m of MASTS) (m.k ? list : assoc).push({ p: m.p, s: r(), w: 4.4, l: 8.6, held: false })
      for (let i = 0; i < 24; i++) {
        const k = Math.floor(r() * n) * 3
        assoc.push({ p: [low[k], low[k + 1] + 1.1, low[k + 2]], s: r(), w: 1.5 + r() * 0.8, l: 2.4, held: true })
      }
      g.add(flagMesh(flag, list), flagMesh(associationTexture(), assoc))

      const tm = teams(player)
      g.add(tm.mesh, goals(), halo())
      const edges = roofEdges(by.roof, {})
      g.add(show({ bowl: by.bowl, wall: by.wall, flag: flag.image }))

      // one unbroken line of light under every edge of the roof
      if (edges.length) {
        const lg = new LineSegmentsGeometry()
        lg.setPositions(edges)
        const lm = new LineMaterial({ color: 0xffffff, linewidth: 0.5, worldUnits: true, transparent: true, depthWrite: false, fog: false })
        const ls = new LineSegments2(lg, lm)
        ls.frustumCulled = false
        g.add(ls)
        if (!COARSE) g.add(ledGlow(edges))
        setLines(lm)
        SU.lines = lm
      }
      // from the far ends of the journey the players are smaller than a pixel: they are left out
      SU.life = (t, cam) => {
        tm.mesh.visible = !cam || Math.hypot(cam.x, cam.y, cam.z) < 460
        if (tm.mesh.visible) tm.update(t)
      }
      SU.stats = { seats: seats.length / 3, walkers: some.length / 3, flags: list.length, edges: edges.length / 6, masts: near }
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

