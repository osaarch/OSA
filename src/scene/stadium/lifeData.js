import { Box3, CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace, Vector3 } from 'three'

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT THE LIFE OF THE STADIUM IS MADE FROM
//  Everything is read from the architect's own geometry: the seat rows are the level treads of the bowl,
//  the promenade is the level paving and stone, the light lines are the lower edges of the roof planes.
// ─────────────────────────────────────────────────────────────────────────────

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const A = new Vector3()
const B = new Vector3()
const C = new Vector3()
const N = new Vector3()
const E = new Vector3()

function eachTriangle(mesh, fn) {
  const p = mesh.geometry.attributes.position
  const ix = mesh.geometry.index
  const n = ix ? ix.count : p.count
  const at = ix ? (i) => ix.getX(i) : (i) => i
  for (let i = 0; i < n; i += 3) {
    A.fromBufferAttribute(p, at(i)).applyMatrix4(mesh.matrixWorld)
    B.fromBufferAttribute(p, at(i + 1)).applyMatrix4(mesh.matrixWorld)
    C.fromBufferAttribute(p, at(i + 2)).applyMatrix4(mesh.matrixWorld)
    N.crossVectors(E.subVectors(B, A), C.clone().sub(A))
    const area = N.length() / 2
    if (area < 1e-6) continue
    N.normalize()
    fn(A, B, C, N, area)
  }
}

// points spread over the level faces of a mesh, never closer together than `gap`
export function scatter(mesh, { density, gap, seed, accept }) {
  const r = rng(seed)
  const out = []
  const grid = new Set()
  let carry = 0
  eachTriangle(mesh, (a, b, c, n, area) => {
    if (n.y < 0.9) return
    carry += area * density
    while (carry >= 1) {
      carry -= 1
      let u = r()
      let v = r()
      if (u + v > 1) {
        u = 1 - u
        v = 1 - v
      }
      const x = a.x + (b.x - a.x) * u + (c.x - a.x) * v
      const y = a.y + (b.y - a.y) * u + (c.y - a.y) * v
      const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v
      if (!accept(x, y, z)) continue
      const k = `${Math.round(x / gap)},${Math.round(z / gap)},${Math.round(y)}`
      if (grid.has(k)) continue
      grid.add(k)
      out.push(x, y, z)
    }
  })
  return out
}

// the inner edge of a seat row (the nearest tread to the pitch, all the way round), as a closed ring
export function rowEdge(mesh, y0, y1, bins = 220) {
  const best = new Array(bins).fill(null)
  const p = mesh.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    A.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
    if (A.y < y0 || A.y > y1) continue
    const k = Math.floor(((Math.atan2(A.z, A.x) + Math.PI) / (Math.PI * 2)) * bins) % bins
    const d = Math.hypot(A.x, A.z)
    if (!best[k] || d < best[k]) best[k] = d
  }
  const known = best.map((d, i) => [i, d]).filter((e) => e[1])
  if (known.length < 8) return null
  return best.map((d, i) => {
    let lo = null
    let hi = null
    for (let s = 0; s < bins && (!lo || !hi); s++) {
      const a = (i - s + bins) % bins
      const b = (i + s) % bins
      if (!lo && best[a]) lo = [s, best[a]]
      if (!hi && best[b]) hi = [s, best[b]]
    }
    const v = lo[0] + hi[0] === 0 ? lo[1] : (lo[1] * hi[0] + hi[1] * lo[0]) / (lo[0] + hi[0])
    const th = ((i + 0.5) / bins) * Math.PI * 2 - Math.PI
    return [Math.cos(th) * v, Math.sin(th) * v]
  })
}

// the lower outline of the roof planes above the bowl: where the light lines run
export function roofEdges(mesh, { rMax = 215, yMin = 22, minLen = 3 }) {
  const m = new Map()
  const key = (v) => `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}`
  eachTriangle(mesh, (a, b, c, n) => {
    if (n.y > -0.55) return
    const mx = (a.x + b.x + c.x) / 3
    const mz = (a.z + b.z + c.z) / 3
    if (Math.hypot(mx, mz) > rMax || a.y < yMin) return
    for (const [s, t] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const ks = key(s)
      const kt = key(t)
      const k = ks < kt ? ks + '|' + kt : kt + '|' + ks
      const e = m.get(k)
      if (e) e.n++
      else m.set(k, { n: 1, p: [s.x, s.y - 0.12, s.z, t.x, t.y - 0.12, t.z] })
    }
  })
  const out = []
  for (const e of m.values()) {
    if (e.n !== 1) continue
    const [x0, y0, z0, x1, y1, z1] = e.p
    if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) < minLen) continue
    out.push(...e.p)
  }
  return out
}

export const boundsOf = (o) => new Box3().setFromObject(o)

// ── the people: drawn once into a small atlas (8 poses, from the front and from behind) ─────────────────────
// The channels are parts, not colours: red = the shirt, green = skin, blue = hair, trousers and shoes.
// The shader gives each person their own clothes.
export function peopleAtlas() {
  const CW = 128
  const CH = 256
  const c = document.createElement('canvas')
  c.width = CW * 8
  c.height = CH * 2
  const g = c.getContext('2d')
  g.lineCap = g.lineJoin = 'round'
  const S = (k) => `rgb(${Math.round(255 * k)},0,0)`
  const K = (k) => `rgb(0,${Math.round(255 * k)},0)`
  const D = (k) => `rgb(0,0,${Math.round(255 * k)})`
  const limb = (pts, w, col) => {
    g.strokeStyle = col
    g.lineWidth = w
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
  }
  // arms: [elbow, hand] for the left, then the right (coordinates in the 128 x 256 cell, feet at the bottom)
  const ARMS = [
    [[36, 124], [40, 156], [92, 124], [88, 156]], // standing
    [[34, 118], [56, 112], [94, 118], [72, 112]], // clapping
    [[34, 122], [38, 154], [98, 116], [90, 90]], // a hand to the mouth, shouting
    [[38, 126], [44, 158], [90, 126], [86, 158]], // hands down
    [[28, 74], [30, 32], [100, 74], [98, 30]], // both arms up
    [[34, 122], [40, 152], [102, 74], [104, 30]], // one arm up
    [[24, 82], [14, 48], [104, 82], [114, 50]], // arms wide and up
    [[30, 78], [44, 44], [98, 78], [84, 44]], // holding a scarf over the head
  ]
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      g.save()
      g.beginPath()
      g.rect(i * CW, row * CH, CW, CH)
      g.clip()
      g.translate(i * CW, row * CH)
      const back = row === 1
      const slim = i % 3 === 1 ? 0.92 : 1
      // legs and shoes
      limb([[55, 160], [54, 202], [53, 240]], 17, D(0.42))
      limb([[73, 160], [74, 202], [75, 240]], 17, D(0.36))
      limb([[51, 246], [55, 246]], 12, D(0.7))
      limb([[73, 246], [78, 246]], 12, D(0.7))
      // torso
      const t = g.createLinearGradient(38, 0, 92, 0)
      t.addColorStop(0, S(0.72))
      t.addColorStop(0.45, S(1))
      t.addColorStop(1, S(0.66))
      g.fillStyle = t
      g.beginPath()
      g.moveTo(64 - 25 * slim, 84)
      g.quadraticCurveTo(64, 70, 64 + 25 * slim, 84)
      g.lineTo(64 + 20 * slim, 166)
      g.lineTo(64 - 20 * slim, 166)
      g.closePath()
      g.fill()
      // arms: a sleeve to the elbow, then skin
      const [le, lh, re, rh] = ARMS[i]
      limb([[42, 88], le], 14, S(0.82))
      limb([[86, 88], re], 14, S(0.74))
      limb([le, lh], 9, K(0.88))
      limb([re, rh], 9, K(0.8))
      if (i === 7) {
        g.fillStyle = S(1)
        g.fillRect(24, 30, 82, 14)
      }
      // neck and head
      limb([[64, 66], [64, 78]], 13, K(0.72))
      g.fillStyle = back ? D(1) : K(1)
      g.beginPath()
      g.ellipse(64, 50, 15, 19, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = D(back ? 0.9 : 1)
      g.beginPath()
      if (i === 3 || i === 6) {
        // a headscarf
        g.ellipse(64, 50, 19, 24, 0, back ? 0 : Math.PI * 0.85, back ? Math.PI * 2 : Math.PI * 2.15)
        g.fill()
        g.fillRect(48, 62, 32, 14)
        if (!back) {
          g.fillStyle = K(1)
          g.beginPath()
          g.ellipse(64, 52, 11, 14, 0, 0, Math.PI * 2)
          g.fill()
        }
      } else {
        g.ellipse(64, 42, 17, 15, 0, Math.PI * 0.98, Math.PI * 2.02)
        g.fill()
        if (!back) {
          g.fillStyle = D(0.8)
          g.fillRect(56, 48, 5, 3) // eyes
          g.fillRect(67, 48, 5, 3)
          if (i % 2 === 0) {
            g.beginPath() // a beard
            g.ellipse(64, 61, 11, 7, 0, 0, Math.PI)
            g.fill()
          }
        }
      }
      g.restore()
    }
  }
  const tx = new CanvasTexture(c)
  tx.colorSpace = NoColorSpace
  tx.minFilter = LinearMipmapLinearFilter
  tx.magFilter = LinearFilter
  tx.anisotropy = 4
  return tx
}

// the moving words on the edge of the stands and round the pitch
export function ribbonTexture() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 64
  const g = c.getContext('2d')
  const draw = () => {
    g.fillStyle = '#0a0000'
    g.fillRect(0, 0, 2048, 64)
    g.fillStyle = '#c4101f'
    g.fillRect(0, 0, 900, 64)
    g.fillStyle = '#ffffff'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.font = "400 38px 'Century Gothic Local','Century Gothic',sans-serif"
    if ('letterSpacing' in g) g.letterSpacing = '8px'
    g.fillText('AL-RAFIDAIN STADIUM', 450, 35)
    if ('letterSpacing' in g) g.letterSpacing = '0px'
    g.font = "500 42px 'Cairo','Century Gothic Local',sans-serif"
    g.fillText('ملعب الرافدين', 1180, 33)
    g.fillStyle = '#ff5a4d'
    g.fillText('العراق', 1560, 33)
    g.font = "400 38px 'Century Gothic Local','Century Gothic',sans-serif"
    if ('letterSpacing' in g) g.letterSpacing = '10px'
    g.fillText('IRAQ', 1840, 35)
  }
  draw()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  if (document.fonts)
    Promise.all([document.fonts.load("38px 'Century Gothic Local'"), document.fonts.load("42px 'Cairo'", 'ملعب')])
      .then(() => {
        draw()
        t.needsUpdate = true
      })
      .catch(() => {})
  return t
}
