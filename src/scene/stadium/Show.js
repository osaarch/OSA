import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three'
import { flatFrag, flatVert, LIGHT, PITCH, PITCH_YAW, TAIL, toWorld, uniforms } from './shared'
import { rng, rowEdge } from './lifeData'

// ─────────────────────────────────────────────────────────────────────────────
//  THE FINAL     the night the World Cup final is played in Iraq, in this stadium
//  · the screen: a band that follows the broken outline of the open roof all the way round, with the score
//  · the words round the pitch and along the tiers
//  · the flag of Iraq made by the people of the long stand, each holding up one card
//  · the VIP level: the glazed rooms between the tiers, lit from inside
//  · the players' entrance on the halfway line, and the flag of the football association
//  Every word is set in his own letters (Osa Arch) and in Cairo for Arabic.
// ─────────────────────────────────────────────────────────────────────────────
export const SIDE = 1.306 // the direction of the middle of the long stand, square to the halfway line
const CA = Math.cos(SIDE)
const SA = Math.sin(SIDE)
// a: along the stand (to the right seen from the pitch is −a), d: out from the centre
const at = (a, y, d) => [CA * d - SA * a, y, SA * d + CA * a]

const GREEN = '#0b7a3b'
const RED = '#c8101f'
const BLACK = '#050506'
const WHITE = '#ffffff'
const SKY = '#74b7e6'
const PALE = '#c4c7cb' // white on a lit screen, kept under the glare

// a texture drawn on a canvas, drawn again when the fonts are in
function sheet(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.textBaseline = 'middle'
  draw(g, w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = RepeatWrapping
  t.anisotropy = 8
  document.fonts &&
    Promise.all([document.fonts.load("60px 'Osa Arch'", 'IRAQ 2042'), document.fonts.load("500 60px 'Cairo'", 'العراق'), document.fonts.load("400 60px 'Cairo'", 'العراق')]).then(
      () => {
        draw(g, w, h)
        t.needsUpdate = true
      },
      () => {},
    )
  return t
}
const latin = (g, s, x, y, px, col = WHITE) => {
  g.font = `${px}px 'Osa Arch', 'Century Gothic', sans-serif`
  g.fillStyle = col
  g.fillText(s, x, y + px * 0.02)
}
const figures = (g, s, x, y, px, col = WHITE) => {
  g.font = `600 ${px}px 'Century Gothic Local', 'Century Gothic', sans-serif`
  g.fillStyle = col
  g.fillText(s, x, y + px * 0.05)
}
const arabic = (g, s, x, y, px, col = WHITE) => {
  g.font = `500 ${px}px 'Cairo', sans-serif`
  g.fillStyle = col
  g.fillText(s, x, y)
}
function flagArgentina(g, x, y, w, h) {
  g.fillStyle = SKY
  g.fillRect(x, y, w, h)
  g.fillStyle = WHITE
  g.fillRect(x, y + h / 3, w, h / 3)
  g.fillStyle = '#e8b02c'
  g.beginPath()
  g.arc(x + w / 2, y + h / 2, h * 0.1, 0, 7)
  g.fill()
}

// the score, once round the band every 147 m
const scoreTexture = (flag) =>
  sheet(4096, 128, (g, w, h) => {
    g.fillStyle = BLACK
    g.fillRect(0, 0, w, h)
    g.textAlign = 'center'
    const m = h / 2
    const box = (x, wd, col) => {
      g.fillStyle = col
      g.fillRect(x, 0, wd, h)
    }
    // English
    g.drawImage(flag, 40, 18, 138, 92)
    latin(g, 'IRAQ', 320, m, 104)
    box(480, 270, PALE)
    figures(g, '1 - 0', 615, m, 108, BLACK)
    latin(g, 'ARGENTINA', 1040, m, 104)
    flagArgentina(g, 1330, 18, 138, 92)
    box(1520, 190, GREEN)
    figures(g, "90'", 1615, m, 100)
    latin(g, 'FINAL', 1880, m, 104)
    // Arabic, read from the right
    box(2070, 640, RED)
    latin(g, 'IRAQ 2042', 2390, m, 104)
    flagArgentina(g, 2760, 18, 138, 92)
    arabic(g, 'الأرجنتين', 3040, m - 6, 88)
    box(3190, 250, PALE)
    figures(g, '0 - 1', 3315, m, 104, BLACK)
    arabic(g, 'العراق', 3570, m - 6, 92)
    g.drawImage(flag, 3700, 18, 138, 92)
    arabic(g, 'النهائي', 3965, m - 6, 88)
  })

// the boards round the pitch and the ribbons along the tiers: 64 m of words
const boardTexture = () =>
  sheet(4096, 64, (g, w, h) => {
    g.textAlign = 'center'
    const m = h / 2
    let x = 0
    const add = (wd, bg, s, col, ar) => {
      g.fillStyle = bg
      g.fillRect(x, 0, wd, h)
      ;(ar ? arabic : latin)(g, s, x + wd / 2, m - (ar ? 3 : 0), ar ? 42 : 50, col)
      x += wd
    }
    add(560, GREEN, 'IRAQ 2042', WHITE)
    add(520, BLACK, 'كأس العالم 2042', WHITE, true)
    add(700, PALE, 'FIFA WORLD CUP', BLACK)
    add(380, RED, 'النهائي', WHITE, true)
    add(760, BLACK, 'AL-RAFIDAIN STADIUM', WHITE)
    add(420, GREEN, 'ملعب الرافدين', WHITE, true)
    add(340, PALE, 'FINAL', RED)
    add(416, RED, 'العراق', WHITE, true)
  })

// the rooms behind the glass: warm light, a back wall, lamps, and people standing at the window (48 m)
const roomTexture = () =>
  sheet(2048, 128, (g, w, h) => {
    const r = rng(77)
    const a = g.createLinearGradient(0, 0, 0, h)
    a.addColorStop(0, '#ffdca6')
    a.addColorStop(0.25, '#e9a95c')
    a.addColorStop(0.75, '#9a5a26')
    a.addColorStop(1, '#3a1d0c')
    g.fillStyle = a
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 16; i++) {
      const x = i * 128
      g.fillStyle = `rgba(60,28,10,${0.15 + r() * 0.35})`
      g.fillRect(x + 14 + r() * 20, 34, 34 + r() * 40, 60) // pictures, doors, bars
      g.fillStyle = '#fff3d8'
      for (let k = 0; k < 3; k++) g.fillRect(x + 20 + k * 38, 8, 16, 4)
      for (let k = 0; k < 3; k++) {
        if (r() < 0.22) continue
        const px = x + 18 + r() * 92
        const s = 0.9 + r() * 0.2
        g.fillStyle = r() < 0.25 ? '#e8e0d0' : r() < 0.4 ? '#4a1216' : '#120a07'
        g.beginPath()
        g.ellipse(px, 106, 11 * s, 34 * s, 0, 0, 7)
        g.fill()
        g.fillStyle = '#3b2115'
        g.beginPath()
        g.ellipse(px, 66 - 4 * s, 6 * s, 7.5 * s, 0, 0, 7)
        g.fill()
      }
      g.fillStyle = '#0a0705' // the frame of the glass
      g.fillRect(x, 0, 5, h)
    }
    g.fillStyle = '#0a0705'
    g.fillRect(0, 0, w, 5)
    g.fillRect(0, h - 8, w, 8)
  })

const signTexture = () =>
  sheet(2048, 128, (g, w, h) => {
    g.fillStyle = GREEN
    g.fillRect(0, 0, w, h)
    g.textAlign = 'center'
    latin(g, 'IRAQ 2042', 420, h / 2, 100)
    g.fillStyle = PALE
    g.fillRect(800, 0, 448, h)
    latin(g, 'FINAL', 1024, h / 2, 100, BLACK)
    arabic(g, 'كأس العالم', 1620, h / 2 - 6, 92)
  })
const vipTexture = () =>
  sheet(1024, 256, (g, w, h) => {
    const a = g.createLinearGradient(0, 0, 0, h)
    a.addColorStop(0, '#fff0cf')
    a.addColorStop(0.4, '#eeb166')
    a.addColorStop(1, '#4a2710')
    g.fillStyle = a
    g.fillRect(0, 0, w, h)
    const r = rng(5)
    for (let i = 0; i < 15; i++) {
      const x = 60 + r() * 900
      g.fillStyle = r() < 0.3 ? '#e8dfd0' : '#160d08'
      g.beginPath()
      g.ellipse(x, 232, 20, 66, 0, 0, 7)
      g.fill()
      g.fillStyle = '#3f2417'
      g.beginPath()
      g.arc(x, 152, 13, 0, 7)
      g.fill()
    }
    g.fillStyle = '#0a0705'
    for (let k = 0; k <= 4; k++) g.fillRect(k * 253, 0, 8, h)
    g.fillRect(0, 0, w, 74)
    g.textAlign = 'center'
    latin(g, 'VIP', w / 2, 38, 60, '#ffd9a0')
  })

// the flag of the football association: its name on white, over the three colours of the country
export const associationTexture = () =>
  sheet(768, 512, (g, w, h) => {
    g.fillStyle = WHITE
    g.fillRect(0, 0, w, h)
    g.fillStyle = GREEN
    g.fillRect(0, 0, 96, h)
    g.fillStyle = RED
    g.fillRect(96, 0, 24, h)
    g.fillStyle = BLACK
    g.fillRect(120, 0, 24, h)
    g.textAlign = 'center'
    g.strokeStyle = GREEN
    g.lineWidth = 12
    g.beginPath()
    g.arc(456, 160, 92, 0, 7)
    g.stroke()
    g.fillStyle = GREEN
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2
      const q = k === 5 ? [456, 160, 30] : [456 + Math.cos(a) * 78, 160 + Math.sin(a) * 78, 19]
      g.beginPath()
      for (let i = 0; i < 5; i++) g.lineTo(q[0] + Math.cos(a * (k < 5 ? 1 : 0) - (k === 5 ? Math.PI / 2 : 0) + (i * Math.PI * 2) / 5) * q[2], q[1] + Math.sin(a * (k < 5 ? 1 : 0) - (k === 5 ? Math.PI / 2 : 0) + (i * Math.PI * 2) / 5) * q[2])
      g.fill()
    }
    arabic(g, 'الاتحاد العراقي', 456, 330, 74, BLACK)
    arabic(g, 'لكرة القدم', 456, 425, 74, GREEN)
  })

const lit = (tex, k = 1.35, body = 'c.rgb = texture2D(uMap, vUv).rgb;') =>
  new ShaderMaterial({ uniforms: uniforms({ uMap: { value: tex } }), side: DoubleSide, vertexShader: flatVert, fragmentShader: flatFrag(`${body} c.rgb *= ${k.toFixed(2)} * max(uFlood, uNight * 0.6) + 0.02 * uAmb;`) })
const mesh = (g, m, name) => {
  const o = new Mesh(g, m)
  o.frustumCulled = false
  if (name) o.name = name
  return o
}
function strip(pos, uv, ix) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  return g
}

// ── the screen that follows the edge of the open roof ────────────────────────
const BAND = 4.6 // its height, m
function roofScreen(edges, tex) {
  // join the loose edges into outlines
  const key = (x, y, z) => `${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`
  const E = []
  const by = new Map()
  for (let i = 0; i < edges.length; i += 6) {
    const e = { a: edges.slice(i, i + 3), b: edges.slice(i + 3, i + 6) }
    E.push(e)
    for (const p of [e.a, e.b]) by.set(key(...p), [...(by.get(key(...p)) || []), e])
  }
  const pos = []
  const uv = []
  const ix = []
  const LEN = BAND * 32
  const seen = new Set()
  for (const e0 of E) {
    if (seen.has(e0)) continue
    const ring = [e0]
    seen.add(e0)
    for (let i = 0; i < ring.length; i++) for (const p of [ring[i].a, ring[i].b]) for (const q of by.get(key(...p))) if (!seen.has(q)) seen.add(q), ring.push(q)
    let cx = 0
    let cz = 0
    let w = 0
    for (const { a, b } of ring) {
      const l = Math.hypot(b[0] - a[0], b[2] - a[2])
      cx += ((a[0] + b[0]) / 2) * l
      cz += ((a[2] + b[2]) / 2) * l
      w += l
    }
    cx /= w
    cz /= w
    // every edge turned so that it reads from left to right for someone looking at it from the opening
    const next = new Map()
    for (const e of ring) {
      let { a, b } = e
      const dx = b[0] - a[0]
      const dz = b[2] - a[2]
      const l = Math.hypot(dx, dz) || 1
      let nx = -dz / l
      let nz = dx / l
      if (nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[2] + b[2]) / 2 - cz) < 0) (nx = -nx), (nz = -nz)
      if (dx * nz - dz * nx < 0) [a, b] = [b, a]
      next.set(key(...a), { a, b, nx, nz, l, e })
    }
    const done = new Set()
    for (const s of next.values()) {
      if (done.has(s)) continue
      // start at the beginning of an open chain where there is one
      let c = s
      const back = new Set()
      for (let p; !back.has(c) && (p = [...next.values()].find((q) => key(...q.b) === key(...c.a) && !done.has(q))); c = p) back.add(c)
      for (let u = 0; c && !done.has(c); c = next.get(key(...c.b))) {
        done.add(c)
        const mx = (c.a[0] + c.b[0]) / 2
        const mz = (c.a[2] + c.b[2]) / 2
        if (Math.hypot(mx, mz) < 140 && c.a[1] > 44) {
          const i = pos.length / 3
          for (const [p, q] of [[c.a, u], [c.b, u + c.l]]) {
            pos.push(p[0] + c.nx * 0.4, p[1] + 1.3, p[2] + c.nz * 0.4, p[0] + c.nx * 0.4, p[1] + 1.3 + BAND, p[2] + c.nz * 0.4)
            uv.push(q / LEN, 0, q / LEN, 1)
          }
          ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
        }
        u += c.l
      }
    }
  }
  const m = lit(tex, 1.5, 'c.rgb = texture2D(uMap, vec2((gl_FrontFacing ? -vUv.x : vUv.x) + uTime * 0.006, vUv.y)).rgb; c.rgb *= 0.88 + 0.12 * step(0.25, fract(vUv.y * 24.0));')
  return mesh(strip(pos, uv, ix), m, 'screen')
}

// a band along a ring of points; `out` moves it toward the pitch
function band(ring, y0, y1, out, metres, mat, name) {
  if (!ring) return null
  const n = ring.length
  const pos = []
  const uv = []
  const ix = []
  let s = 0
  for (let i = 0; i <= n; i++) {
    const p = ring[i % n]
    const q = ring[(i + 1) % n]
    const k = 1 - out / Math.hypot(p[0], p[1])
    pos.push(p[0] * k, y0, p[1] * k, p[0] * k, y1, p[1] * k)
    uv.push(s / metres, 0, s / metres, 1)
    s += Math.hypot(p[0] - q[0], p[1] - q[1])
    if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const whole = Math.max(1, Math.round(s / metres)) / (s / metres) // no seam where the ring closes
  for (let i = 0; i < uv.length; i += 2) uv[i] *= whole
  return mesh(strip(pos, uv, ix), mat, name)
}

function boards(tex) {
  const g = new Group()
  const m = lit(tex, 1.3, 'vec2 q = vec2(gl_FrontFacing ? vUv.x : 1.0 - vUv.x, vUv.y); q.x = q.x + uTime * 0.012; c.rgb = texture2D(uMap, q).rgb;')
  const X = 58.5
  const Z = 38.6
  const GAP = [-1.9, 4.9] // open in front of the players' entrance
  for (const [w, x, z, r] of [[2 * X, 0, -Z, 0], [GAP[0] + X, (GAP[0] - X) / 2, Z, Math.PI], [X - GAP[1], (GAP[1] + X) / 2, Z, Math.PI], [2 * Z, -X, 0, Math.PI / 2], [2 * Z, X, 0, -Math.PI / 2]]) {
    const geo = new PlaneGeometry(w, 1.05)
    const uv = geo.attributes.uv
    const from = z > 0 ? -x - w / 2 : 0 // the words run on across the gap
    for (let i = 0; i < uv.count; i++) uv.setX(i, (from + uv.getX(i) * w) / 64)
    const b = new Mesh(geo, m)
    const [wx, wz] = toWorld(x, z)
    b.position.set(wx, PITCH.y + 0.53, wz)
    b.rotation.y = PITCH_YAW + r
    g.add(b)
  }
  return g
}

// a flat panel facing the pitch: centre a, y, distance d on the side s of the pitch
function panel(w, h, a, y, d, s, mat) {
  const o = mesh(new PlaneGeometry(w, h), mat)
  const [x, , z] = at(a, 0, d * s)
  o.position.set(x, y, z)
  o.rotation.y = Math.atan2(-CA * s, -SA * s)
  return o
}
// a line of light round an opening
function frame(w, h, a, y, d, s, t, mat) {
  const g = new Group()
  for (const [bw, bh, x, yy] of [[w + t, t, 0, h / 2], [w + t, t, 0, -h / 2], [t, h, -w / 2, 0], [t, h, w / 2, 0]]) {
    const o = mesh(new BoxGeometry(bw, bh, t), mat)
    o.position.set(x, yy, 0)
    g.add(o)
  }
  const [x, , z] = at(a, 0, d * s)
  g.position.set(x, y, z)
  g.rotation.y = Math.atan2(-CA * s, -SA * s)
  return g
}
const glowMat = (r, g, b) => new ShaderMaterial({ uniforms: uniforms({ uMap: { value: null } }), side: DoubleSide, vertexShader: flatVert, fragmentShader: flatFrag(`c.rgb = vec3(${r}, ${g}, ${b}) * (max(uFlood, uNight * 0.6) + 0.02);`) })

// ── the players' entrance: the opening he drew on the halfway line ───────────
function entrance() {
  const g = new Group()
  const white = glowMat('2.0', '1.9', '1.75')
  const sign = signTexture()
  g.add(panel(20.5, 1.28, -1.5, 4.35, 62.3, 1, lit(sign, 1.35)))
  g.add(frame(19.4, 3.0, -1.5, 2.2, 62.9, 1, 0.16, white))
  // the corridor: lines of light across it, one after another, going in
  for (let k = 0; k < 6; k++) g.add(frame(18.6, 2.75, -1.5, 2.15, 66 + k * 5, 1, 0.09, white))
  const wall = lit(null, 0.55, 'c.rgb = mix(vec3(0.05, 0.42, 0.2), vec3(0.95, 0.9, 0.8), step(0.5, fract(vUv.x * 12.0)) * 0.12 + smoothstep(0.2, 1.0, vUv.y) * 0.5);')
  g.add(panel(18.6, 2.9, -1.5, 2.15, 96, 1, wall))
  // the carpet from the corridor to the grass
  const W = 5.2
  const c = [at(-1.5 - W / 2, 0.86, 39.4), at(-1.5 + W / 2, 0.86, 39.4), at(-1.5 - W / 2, 0.86, 90), at(-1.5 + W / 2, 0.86, 90)]
  const carpet = new ShaderMaterial({
    uniforms: uniforms({ uMap: { value: null } }), side: DoubleSide, vertexShader: flatVert, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    fragmentShader: flatFrag('float e = abs(vUv.x - 0.5); c.rgb = mix(vec3(0.02, 0.24, 0.09), vec3(0.85), step(0.40, e) * step(e, 0.45)); c.rgb *= uAmb + uKey * 0.6 + uFlood * 0.95;'),
  })
  g.add(mesh(strip(c.flat(), [0, 0, 1, 0, 0, 1, 1, 1], [0, 1, 2, 1, 3, 2]), carpet))
  return g
}
// two lines of people beside the carpet
export function honourGuard() {
  const p = []
  for (let k = 0; k < 11; k++) for (const s of [-1, 1]) p.push(...at(-1.5 + s * 3.5, PITCH.y, 42.5 + k * 1.75))
  return p
}
export const MASTS = [-1, 1].flatMap((s) => [0, 1, 2].map((k) => ({ p: at(-1.5 + s * (13.5 + k * 5.2), PITCH.y, 56.2), k: k === 1 ? 1 : 0 })))

// ── the VIP level ────────────────────────────────────────────────────────────
function vip(walls) {
  const g = new Group()
  const rooms = lit(roomTexture(), 0.95)
  for (const [y0, y1] of [[31.95, 34.45], [41.35, 43.9]]) {
    const b = band(rowEdge(walls, y0 - 0.2, y1 + 0.2, 260), y0, y1, 0.3, 48, rooms, 'vip')
    if (b) g.add(b)
  }
  const box = lit(vipTexture(), 1.15)
  const amber = glowMat('1.7', '1.05', '0.5')
  for (const s of [1, -1])
    for (const [y, h, d] of s > 0 ? [[39.5, 4.2, 104.9]] : [[23.1, 3.9, 91.4], [39.5, 4.2, 104.9]]) { // the words of the flag cover the lower one
      g.add(panel(11.4, h, 1, y, d + 1.4, s, box))
      g.add(frame(11.6, h, 1, y, d, s, 0.16, amber))
    }
  return g
}

// ── the flag held up by the stand ────────────────────────────────────────────
export const FLAG = { y0: 5.4, y1: 65.4, wide: 88 }
export const inFlag = (x, y, z) => x * CA + z * SA > 0 && Math.abs(z * CA - x * SA) < FLAG.wide && y > FLAG.y0 && y < FLAG.y1
const BETWEEN = (y) => (y > 16.2 && y < 19.1) || (y > 31.9 && y < 35) || (y > 41.2 && y < 44.2) // the glass and the ribbons
// The stripes meet the tiers: red on the top one, white on the two in the middle, black below. The words stand whole on the
// widest tier, so nothing cuts them.
const STRIPE = [44, 18.9]
const WORDS = { y0: 19.4, y1: 31.7, half: 52, v0: 0.375, v1: 0.635 }
export function cards(bowl, image, step, size) {
  // the slope of the stand, measured on his own rows
  const rows = []
  for (let y = 2; y <= 67; y += 1.5) {
    const ring = rowEdge(bowl, y - 0.9, y + 0.9, 360)
    if (ring) rows.push([y, ring.map((p) => Math.hypot(p[0], p[1]))])
  }
  const ringAt = (q, a) => {
    const f = (((((a + Math.PI) / (Math.PI * 2)) * 360 - 0.5) % 360) + 360) % 360
    const i = Math.floor(f)
    return q[i] + (q[(i + 1) % 360] - q[i]) * (f - i)
  }
  const radius = (y, a) => {
    let i = 0
    while (i < rows.length - 2 && rows[i + 1][0] < y) i++
    const k = Math.max(0, Math.min(1, (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0])))
    return ringAt(rows[i][1], a) * (1 - k) + ringAt(rows[i + 1][1], a) * k
  }
  // the flag read pixel by pixel: each place gets its own colour
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 512
  const g2 = c.getContext('2d', { willReadFrequently: true })
  g2.drawImage(image, 0, 0, c.width, c.height)
  const px = g2.getImageData(0, 0, c.width, c.height).data
  const pick = (u, v) => {
    const k = (Math.min(c.height - 1, Math.floor(v * c.height)) * c.width + Math.min(c.width - 1, Math.floor(u * c.width))) * 4
    return [px[k], px[k + 1], px[k + 2]]
  }
  const colour = (x, y) => {
    if (y > STRIPE[0]) return pick(0.03, 0.15)
    if (y < STRIPE[1]) return pick(0.03, 0.85)
    if (y < WORDS.y0 || y > WORDS.y1 || Math.abs(x) > WORDS.half) return pick(0.03, 0.5)
    const w = pick(0.5 + (x / WORDS.half) * 0.5, WORDS.v1 - ((y - WORDS.y0) / (WORDS.y1 - WORDS.y0)) * (WORDS.v1 - WORDS.v0))
    return w[1] - w[0] > 60 ? [0, 122, 61] : pick(0.03, 0.5) // a card is green or white, nothing between
  }
  const lin = (v) => Math.pow(v / 255, 2.2)
  const seats = []
  const col = []
  const rnd = []
  const r = rng(31)
  let row = 0
  for (let y = FLAG.y0; y < FLAG.y1; y += step * 0.84, row++) {
    if (BETWEEN(y)) continue
    for (let x = -FLAG.wide + (row % 2) * step * 0.5; x < FLAG.wide; x += step) {
      if (y > 36.4 && y < 41.4 && Math.abs(x - 1) < 6.4) continue // the VIP box looks out through the flag
      let d = 90
      for (let q = 0; q < 10; q++) {
        const e = radius(y, SIDE + Math.atan2(x, d))
        d += (Math.sqrt(Math.max(400, e * e - x * x)) - d) * 0.7
      }
      const jx = x + (r() - 0.5) * 0.16
      const [wx, wy, wz] = at(jx, y + (r() - 0.5) * 0.1, d - r() * 0.3)
      seats.push(wx, wy, wz)
      const t = 0.88 + r() * 0.2
      const k = colour(x, y)
      col.push(...k.map((v) => Math.max(0.012, Math.min(0.62, lin(v)) * t)))
      rnd.push(r(), x / FLAG.wide, r())
    }
  }
  const n = seats.length / 3
  const base = new PlaneGeometry(1, 1)
  const g = new InstancedBufferGeometry()
  g.index = base.index
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('uv', base.attributes.uv)
  g.setAttribute('iPos', new InstancedBufferAttribute(new Float32Array(seats), 3))
  g.setAttribute('iCol', new InstancedBufferAttribute(new Float32Array(col), 3))
  g.setAttribute('iRnd', new InstancedBufferAttribute(new Float32Array(rnd), 3))
  g.instanceCount = n
  const m = new ShaderMaterial({
    side: DoubleSide,
    uniforms: uniforms({ uSize: { value: size } }),
    vertexShader: /* glsl */ `
      attribute vec3 iPos; attribute vec3 iCol; attribute vec3 iRnd; uniform float uSize;
      ${LIGHT}
      varying vec3 vC; varying float vD; varying float vS;
      mat3 tilt(float a, vec3 r){ float c = cos(a), s = sin(a); return mat3(c + r.x * r.x * (1.0 - c), 0.0, r.x * r.z * (1.0 - c), 0.0, c, 0.0, r.x * r.z * (1.0 - c), 0.0, c + r.z * r.z * (1.0 - c)); }
      void main(){
        vec3 inw = vec3(${(-CA).toFixed(5)}, 0.0, ${(-SA).toFixed(5)}); vec3 side = vec3(${(-SA).toFixed(5)}, 0.0, ${CA.toFixed(5)});
        // up they go one after another as the stand fills; then, now and again, a ripple of turned cards runs along the flag
        float up = smoothstep(iRnd.x * 0.7, iRnd.x * 0.7 + 0.3, uCrowd * 1.35);
        float w = fract(uTime / 15.0) * 3.4 - 1.7; float rip = exp(-pow((iRnd.y - w) * 15.0, 2.0));
        float a = 0.50 + (iRnd.x - 0.5) * 0.34 + sin(uTime * (1.4 + iRnd.z * 1.6) + iRnd.x * 40.0) * 0.10 + rip * 0.62 + (1.0 - up) * 1.2; // how far it leans back
        vec3 upv = vec3(0.0, cos(a), 0.0) - inw * sin(a); vec3 nor = inw * cos(a) + vec3(0.0, sin(a), 0.0);
        float roll = (iRnd.z - 0.5) * 0.24;
        vec2 q = vec2(position.x * cos(roll) - position.y * sin(roll), position.x * sin(roll) + position.y * cos(roll)) * uSize * vec2(1.06, 0.96);
        vec3 p = iPos + inw * 0.55 + vec3(0.0, 1.05 + 0.85 * up + sin(uTime * 2.1 + iRnd.x * 60.0) * 0.05 + rip * 0.4, 0.0) + side * q.x + upv * q.y;
        p = mix(iPos, p, step(0.001, up));
        vC = iCol; vS = (0.70 + 0.34 * max(nor.y, 0.0) + 0.16 * dot(nor, inw)) * (0.94 + 0.12 * uv.y);
        vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `${LIGHT} varying vec3 vC; varying float vD; varying float vS; void main(){ gl_FragColor = vec4(haze(vC * vS * (uAmb + uKey * 0.6 + vec3(1.0, 0.97, 0.92) * uFlood * 0.98), vD), 1.0); ${TAIL} }`,
  })
  return mesh(g, m, 'cards')
}

// ── a soft glow along the line of light under the roof ───────────────────────
export function ledGlow(edges) {
  const pos = []
  const uv = []
  const ix = []
  for (let i = 0; i < edges.length; i += 6) {
    const e = edges.slice(i, i + 6)
    const k = pos.length / 3
    for (const [p, u] of [[e.slice(0, 3), 0], [e.slice(3), 1]]) {
      pos.push(p[0], p[1] - 2.4, p[2], p[0], p[1] + 1.2, p[2])
      uv.push(u, 0, u, 1)
    }
    ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const m = new ShaderMaterial({
    uniforms: uniforms({ uMap: { value: null } }), transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: flatVert,
    fragmentShader: `${LIGHT} varying vec2 vUv; varying float vD; void main(){ float d = abs(vUv.y - 0.667) * 3.6; float a = exp(-d * 2.2) * 0.30 * uFlood * (1.0 - uBlack); gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * a, 1.0); ${TAIL} }`,
  })
  const o = mesh(strip(pos, uv, ix), m, 'glow')
  o.renderOrder = 6
  return o
}

// everything that says: this is the final
export function show({ bowl, wall, flag, edges }) {
  const g = new Group()
  g.name = 'show'
  const words = boardTexture()
  const running = lit(words, 1.35, 'c.rgb = texture2D(uMap, vec2(vUv.x + uTime * 0.008, vUv.y)).rgb;')
  for (const o of [
    roofScreen(edges, scoreTexture(flag)),
    boards(words),
    band(rowEdge(bowl, 34.7, 34.95), 33.5, 34.72, 0.25, 70, running),
    band(rowEdge(bowl, 18.8, 19.0), 17.65, 18.85, 0.25, 70, running),
    vip(wall),
    entrance(),
  ])
    if (o) g.add(o)
  return g
}
