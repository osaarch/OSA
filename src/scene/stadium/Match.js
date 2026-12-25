import {
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  Quaternion,
  RGBAFormat,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { hash, LIGHT, PITCH, TAIL, toWorld, uniforms } from './shared'

// ─────────────────────────────────────────────────────────────────────────────
//  THE MATCH     Iraq in green against Argentina in sky blue and white, a referee and a ball
//  One footballer (tools/player/build.py → src/assets/stadium/player.json): a smooth figure whose standing pose and
//  running cycle are stored as positions in a texture; every player reads the frame of their own stride from it.
//  Where they run is a function of time: a formation that leans toward the ball, and the ball going from one to another.
// ─────────────────────────────────────────────────────────────────────────────
const SHAPE = [[-49, 0], [-34, -20], [-37, -7], [-37, 7], [-34, 20], [-18, -14], [-20, 0], [-18, 14], [-3, -20], [0, 0], [-3, 20]]
const NUMBERS = [12, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11, 23, 4, 13, 19, 3, 7, 5, 20, 22, 10, 9, 0]

// shirt, shorts, socks, trim, and 1 where the shirt is striped
const KIT = {
  iraq: ['#0b8a3e', '#f4f4f2', '#0b8a3e', '#ffffff', 0],
  argentina: ['#6fb4e3', '#16181f', '#f4f4f2', '#1b1d25', 1],
  iraqKeeper: ['#e9a012', '#17181c', '#e9a012', '#17181c', 0],
  argentinaKeeper: ['#7b3fb0', '#7b3fb0', '#7b3fb0', '#ffffff', 0],
  referee: ['#17181c', '#17181c', '#17181c', '#e2dc3a', 0],
}

const vert = /* glsl */ `
attribute vec3 rest; attribute float part;
attribute vec3 iPos; attribute vec4 iMove; attribute float iPhase; // iMove: cos, sin, how much of a run, seed
attribute vec3 iShirt; attribute vec3 iShorts; attribute vec3 iSocks; attribute vec3 iTrim; attribute vec2 iMark; // striped, number
uniform sampler2D uPos; uniform sampler2D uNor; uniform float uFrames;
${LIGHT}
varying vec3 vN; varying vec3 vR; varying float vP; varying float vD; varying vec3 vShirt; varying vec3 vShorts; varying vec3 vSocks; varying vec3 vTrim; varying vec2 vMark; varying float vSeed;
void main(){
  float f = fract(iPhase) * uFrames; int a = int(f); int b = (a + 1) % int(uFrames); float k = fract(f);
  int id = int(position.x);
  vec3 p = mix(texelFetch(uPos, ivec2(id, a + 1), 0).xyz, texelFetch(uPos, ivec2(id, b + 1), 0).xyz, k);
  vec3 n = mix(texelFetch(uNor, ivec2(id, a + 1), 0).xyz, texelFetch(uNor, ivec2(id, b + 1), 0).xyz, k);
  float run = smoothstep(0.0, 1.0, iMove.z);
  p = mix(texelFetch(uPos, ivec2(id, 0), 0).xyz, p, run); n = mix(texelFetch(uNor, ivec2(id, 0), 0).xyz, n, run);
  p *= 1.0 + 0.05 * iMove.w;
  vec3 w = vec3(p.x * iMove.x - p.z * iMove.y, p.y, p.x * iMove.y + p.z * iMove.x) + iPos;
  vN = vec3(n.x * iMove.x - n.z * iMove.y, n.y, n.x * iMove.y + n.z * iMove.x);
  vR = rest; vP = part; vShirt = iShirt; vShorts = iShorts; vSocks = iSocks; vTrim = iTrim; vMark = iMark; vSeed = iMove.w;
  vec4 mv = viewMatrix * vec4(w, 1.0); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const frag = /* glsl */ `
${LIGHT}
uniform sampler2D uNum;
varying vec3 vN; varying vec3 vR; varying float vP; varying float vD; varying vec3 vShirt; varying vec3 vShorts; varying vec3 vSocks; varying vec3 vTrim; varying vec2 vMark; varying float vSeed;
void main(){
  vec3 n = normalize(vN); vec3 r = vR; float az = abs(r.z);
  vec3 skin = mix(vec3(0.34, 0.19, 0.115), vec3(0.62, 0.39, 0.27), vSeed);
  vec3 c = skin; float cloth = 0.0;
  if (vP < 0.5) {
    if (r.y > 1.55 && r.x > 0.06) { // a face: eyes, brows, the shade under the chin
      float eye = smoothstep(0.012, 0.006, length(vec2((az - 0.031) * 0.7, r.y - 1.713))); float brow = smoothstep(0.007, 0.003, abs(r.y - 1.735)) * step(az, 0.05) * step(0.014, az);
      c = mix(c, vec3(0.02), max(eye, brow * 0.8)); c = mix(c, vec3(0.34, 0.13, 0.11), 0.5 * smoothstep(0.006, 0.002, abs(r.y - 1.652)) * step(az, 0.022));
      if (vSeed > 0.45) c = mix(c, vec3(0.05, 0.035, 0.03), 0.55 * smoothstep(1.665, 1.64, r.y));
    }
  } else if (vP < 1.5) {
    cloth = 1.0;
    c = mix(vShirt, vec3(0.86), vMark.x * step(0.0, sin(r.z * 42.0 + 1.5708))); // stripes
    float trim = step(1.497, r.y); // the collar, the end of the sleeve, a panel down the side
    trim = max(trim, step(0.236, az) * step(r.y, 1.262)); trim = max(trim, (1.0 - vMark.x) * step(0.150, az) * step(az, 0.215) * step(r.y, 1.24) * step(abs(r.x), 0.028));
    c = mix(c, vTrim, trim);
    float side = r.x < 0.0 ? 1.0 : -1.0; float big = r.x < 0.0 ? 1.0 : 0.42; // the number: large on the back, small on the chest
    vec2 q = vec2(r.z * side, r.y) - (r.x < 0.0 ? vec2(0.0, 1.13) : vec2(0.0, 1.23)); q = q / vec2(0.24, 0.24) / big + vec2(0.5, 0.0);
    if (vMark.y > 0.5 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 && az < 0.13) {
      float i = vMark.y - 1.0; float a = texture2D(uNum, vec2((mod(i, 6.0) + q.x) / 6.0, 1.0 - (floor(i / 6.0) + 1.0 - q.y) / 4.0)).r;
      c = mix(c, vMark.x > 0.5 ? vec3(0.02) : vTrim, a);
    }
  } else if (vP < 2.5) { cloth = 1.0; c = mix(vShorts, vTrim, step(0.168, az) * step(abs(r.x), 0.02)); }
  else if (vP < 3.5) c = mix(vec3(0.016, 0.012, 0.010), vec3(0.06, 0.035, 0.02), step(0.8, vSeed));
  else if (vP < 4.5) c = mix(vSocks, vTrim, step(0.405, r.y) * step(r.y, 0.425));
  else c = vSeed < 0.35 ? vec3(0.85) : vSeed < 0.6 ? vec3(0.9, 0.22, 0.05) : vec3(0.03);
  c *= 1.0 - 0.10 * cloth * (0.5 + 0.5 * sin(r.y * 60.0 + r.z * 34.0 + r.x * 50.0)) * smoothstep(1.35, 0.95, r.y); // folds toward the hem
  float sky = 0.5 + 0.5 * n.y;
  float f = 0.32 + 0.30 * sky + 0.34 * max(dot(n, normalize(vec3(0.6, 0.6, 0.6))), 0.0) + 0.24 * max(dot(n, normalize(vec3(-0.6, 0.6, -0.6))), 0.0);
  float under = mix(0.72, 1.0, smoothstep(0.0, 0.5, r.y)); // light bounced off the grass
  vec3 lit = c * (uAmb + uKey * 0.6 * sky + vec3(1.0, 0.98, 0.94) * uFlood * 1.2 * f * under + vec3(0.05, 0.14, 0.03) * uFlood * max(-n.y, 0.0) * 0.6);
  gl_FragColor = vec4(haze(lit, vD), 1.0);
  ${TAIL}
}`

// under four banks of lamps everyone on the grass throws four faint shadows
const shadeVert = /* glsl */ `
attribute vec3 iPos; attribute float aDir;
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

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

function figure(data) {
  const n = data.n
  const F = data.frames
  const pos = new Int16Array(bytes(data.pos))
  const index = new Uint16Array(bytes(data.index))
  const P = new Float32Array(n * F * 4)
  const N = new Float32Array(n * F * 4)
  for (let f = 0; f < F; f++) {
    const o = f * n
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[(o + i) * 4 + k] = pos[(o + i) * 3 + k] / 10000
    for (let t = 0; t < index.length; t += 3) {
      const a = (o + index[t]) * 4
      const b = (o + index[t + 1]) * 4
      const c = (o + index[t + 2]) * 4
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2]
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      for (const q of [a, b, c]) {
        N[q] += nx
        N[q + 1] += ny
        N[q + 2] += nz
      }
    }
    for (let i = 0; i < n; i++) {
      const q = (o + i) * 4
      const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1
      N[q] /= l
      N[q + 1] /= l
      N[q + 2] /= l
    }
  }
  const tex = (a) => {
    const t = new DataTexture(a, n, F, RGBAFormat, FloatType)
    t.minFilter = t.magFilter = NearestFilter
    t.needsUpdate = true
    return t
  }
  const g = new InstancedBufferGeometry()
  const id = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) id[i * 3] = i
  g.setAttribute('position', new Float32BufferAttribute(id, 3))
  g.setAttribute('rest', new Float32BufferAttribute(Float32Array.from(new Int16Array(bytes(data.rest)), (v) => v / 10000), 3))
  g.setAttribute('part', new Float32BufferAttribute(Float32Array.from(new Uint8Array(bytes(data.part))), 1))
  g.setIndex([...index])
  return { g, uPos: tex(P), uNor: tex(N), frames: F - 1 }
}

function numbers() {
  const c = document.createElement('canvas')
  c.width = 6 * 128
  c.height = 4 * 128
  const x = c.getContext('2d')
  const draw = () => {
    x.fillStyle = '#000'
    x.fillRect(0, 0, c.width, c.height)
    x.fillStyle = '#fff'
    x.textAlign = 'center'
    x.textBaseline = 'alphabetic'
    x.font = "700 128px 'Century Gothic Local', 'Century Gothic', sans-serif"
    for (let i = 0; i < 24; i++) x.fillText(String(i + 1), (i % 6) * 128 + 64, Math.floor(i / 6) * 128 + 110, 118)
  }
  draw()
  const t = new CanvasTexture(c)
  t.anisotropy = 4
  document.fonts?.load("700 40px 'Century Gothic Local'", '10').then(() => {
    draw()
    t.needsUpdate = true
  }, () => {})
  return t
}

function ballAt(t) {
  const step = 1.9
  const k = Math.floor(t / step)
  const f = t / step - k
  const at = (i) => [Math.sin(i * 1.37) * 34 + (hash(i) - 0.5) * 18, Math.sin(i * 2.11 + 1) * 20 + (hash(i + 9) - 0.5) * 12]
  const a = at(k)
  const b = at(k + 1)
  const e = f * f * (3 - 2 * f)
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, 0.12 + Math.sin(Math.PI * f) * (hash(k + 3) > 0.6 ? 5 : 0.25)]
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

export function teams(data) {
  const fig = figure(data)
  const g = fig.g
  const N = 23
  const pos = new InstancedBufferAttribute(new Float32Array(N * 3), 3)
  const mov = new InstancedBufferAttribute(new Float32Array(N * 4), 4)
  const pha = new InstancedBufferAttribute(new Float32Array(N), 1)
  const cols = [0, 1, 2, 3].map(() => new Float32Array(N * 3))
  const mark = new Float32Array(N * 2)
  const c = new Color()
  for (let i = 0; i < N; i++) {
    const kit = KIT[i === 22 ? 'referee' : i % 11 === 0 ? (i < 11 ? 'iraqKeeper' : 'argentinaKeeper') : i < 11 ? 'iraq' : 'argentina']
    cols.forEach((a, k) => a.set(c.set(kit[k]).toArray(), i * 3))
    mark.set([kit[4], NUMBERS[i]], i * 2)
  }
  ;['iShirt', 'iShorts', 'iSocks', 'iTrim'].forEach((n, k) => g.setAttribute(n, new InstancedBufferAttribute(cols[k], 3)))
  g.setAttribute('iMark', new InstancedBufferAttribute(mark, 2))
  g.setAttribute('iPos', pos)
  g.setAttribute('iMove', mov)
  g.setAttribute('iPhase', pha)
  g.instanceCount = N
  const mesh = new Mesh(g, new ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, side: DoubleSide,
    uniforms: uniforms({ uPos: { value: fig.uPos }, uNor: { value: fig.uNor }, uFrames: { value: fig.frames }, uNum: { value: numbers() } }),
  }))
  mesh.frustumCulled = false
  mesh.name = 'teams'

  const ball = new Mesh(new SphereGeometry(0.14, 20, 14), new ShaderMaterial({
    uniforms: uniforms({}),
    vertexShader: `varying vec3 vN; varying vec3 vO; varying float vD; void main(){ vO = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${LIGHT} varying vec3 vN; varying vec3 vO; varying float vD;
      void main(){ vec3 o = normalize(vO); float d = 0.0; const float g = 1.618034; // twelve dark patches
        for (int i = 0; i < 4; i++) { float a = i < 2 ? 1.0 : -1.0; float b = i == 0 || i == 2 ? g : -g; d = max(d, dot(o, normalize(vec3(0.0, a, b)))); d = max(d, dot(o, normalize(vec3(a, b, 0.0)))); d = max(d, dot(o, normalize(vec3(b, 0.0, a)))); }
        vec3 c = mix(vec3(0.92), vec3(0.03), smoothstep(0.925, 0.94, d));
        gl_FragColor = vec4(haze(c * (uAmb + uKey * 0.6 + uFlood * (0.8 + 0.4 * normalize(vN).y)), vD), 1.0); ${TAIL} }`,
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
  sg.instanceCount = N
  const shade = new Mesh(sg, new ShaderMaterial({ vertexShader: shadeVert, fragmentShader: shadeFrag, uniforms: uniforms({}), transparent: true, depthWrite: false, side: DoubleSide }))
  shade.frustumCulled = false
  shade.renderOrder = 1
  mesh.add(shade)

  // the stride follows the ground covered, so the feet do not slide; the body turns with a little inertia
  const st = Array.from({ length: N }, (_, i) => ({ ph: hash(i + 11), hx: 1, hz: 0, run: 0 }))
  let last = null
  const axis = new Vector3()
  const turn = new Quaternion()
  const update = (time) => {
    const t = time + 40
    const dt = last === null ? 1 : Math.min(0.2, Math.max(0, t - last))
    last = t
    const ease = 1 - Math.exp(-dt * 6)
    const q = ballAt(t)
    for (let i = 0; i < N; i++) {
      const a = playerAt(i, t)
      const b = playerAt(i, t + 0.25)
      const [x, z] = toWorld(a[0], a[1])
      const [x2, z2] = toWorld(b[0], b[1])
      const v = Math.hypot(x2 - x, z2 - z) / 0.25
      const s = st[i]
      // running, they face where they go; slow, they face the ball
      const [bx, bz] = toWorld(q[0], q[1])
      const w = Math.min(1, v / 2)
      let dx = ((x2 - x) / Math.max(1e-3, v * 0.25)) * w + ((bx - x) / Math.max(1, Math.hypot(bx - x, bz - z))) * (1 - w)
      let dz = ((z2 - z) / Math.max(1e-3, v * 0.25)) * w + ((bz - z) / Math.max(1, Math.hypot(bx - x, bz - z))) * (1 - w)
      s.hx += (dx - s.hx) * ease
      s.hz += (dz - s.hz) * ease
      const l = Math.hypot(s.hx, s.hz) || 1
      s.run += (Math.min(1, v / 4.2) - s.run) * ease
      s.ph = (s.ph + (v * dt) / (1.5 + 0.42 * v)) % 1
      pos.setXYZ(i, x, PITCH.y, z)
      mov.setXYZW(i, s.hx / l, s.hz / l, s.run, hash(i + 5))
      pha.setX(i, s.ph)
    }
    pos.needsUpdate = mov.needsUpdate = pha.needsUpdate = true
    const [bx, bz] = toWorld(q[0], q[1])
    const mx = bx - ball.position.x
    const mz = bz - ball.position.z
    const m = Math.hypot(mx, mz)
    if (m > 1e-4 && m < 5) ball.quaternion.premultiply(turn.setFromAxisAngle(axis.set(mz / m, 0, -mx / m), m / 0.14))
    ball.position.set(bx, PITCH.y + q[2], bz)
  }
  update(0)
  return { mesh, update }
}
