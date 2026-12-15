import * as THREE from 'three'

// Canvas-drawn textures for the studio: brushed steel panels, the title plates, the OSA mark on the
// back wall, and the project pictures as grey prints. Nothing is downloaded but the pictures.

const GOTHIC = "'Century Gothic Local','Century Gothic',CenturyGothic,'Jost',Futura,sans-serif"
const ARABIC = "'Cairo','Century Gothic Local',sans-serif"

const mk = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const tex = (c, { srgb = true, repeat = true } = {}) => {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

// a little deterministic noise, so the steel is brushed the same way every visit
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// one panel of black steel: fine brushed grain and the seams that frame it. Tiled: 1 tile = 1 panel.
export function steelPanel({ w = 512, h = 768, base = 34, seam = 70, grain = 7, seed = 3 } = {}) {
  const c = mk(w, h)
  const g = c.getContext('2d')
  g.fillStyle = `rgb(${base},${base},${base + 1})`
  g.fillRect(0, 0, w, h)
  const r = rng(seed)
  // brushed grain: long thin streaks in one direction
  for (let i = 0; i < 1400; i++) {
    const y = r() * h
    const x = r() * w
    const len = 40 + r() * 260
    const a = (r() - 0.5) * 0.09
    g.strokeStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},255,${0.015 + Math.abs(a)})`
    g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.012 + r() * grain * 0.003})` : `rgba(0,0,0,${0.03 + r() * 0.05})`
    g.lineWidth = 0.6 + r() * 1.2
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + len, y + (r() - 0.5) * 1.5)
    g.stroke()
  }
  // the seam: a dark groove with a lit edge on its upper-left side
  g.fillStyle = 'rgb(2,2,2)'
  g.fillRect(0, 0, w, 3)
  g.fillRect(0, 0, 3, h)
  g.fillStyle = `rgb(${seam},${seam},${seam})`
  g.fillRect(0, 3, w, 1.5)
  g.fillRect(3, 0, 1.5, h)
  // four small fixings in the corners
  g.fillStyle = `rgb(${seam + 8},${seam + 8},${seam + 8})`
  for (const [x, y] of [
    [26, 26],
    [w - 20, 26],
    [26, h - 20],
    [w - 20, h - 20],
  ]) {
    g.beginPath()
    g.arc(x, y, 2.6, 0, Math.PI * 2)
    g.fill()
  }
  return tex(c)
}

// the floor: plates of dark steel, with a lighter hairline between them
export function steelFloor({ size = 512, base = 24, line = 60, seed = 9 } = {}) {
  const c = mk(size, size)
  const g = c.getContext('2d')
  g.fillStyle = `rgb(${base},${base},${base})`
  g.fillRect(0, 0, size, size)
  const r = rng(seed)
  for (let i = 0; i < 900; i++) {
    const x = r() * size
    const y = r() * size
    g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.01 + r() * 0.025})` : `rgba(0,0,0,${0.04 + r() * 0.06})`
    g.lineWidth = 0.7 + r() * 1.1
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + 30 + r() * 200, y + (r() - 0.5) * 2)
    g.stroke()
  }
  g.fillStyle = `rgb(${line},${line},${line})`
  g.fillRect(0, 0, size, 2)
  g.fillRect(0, 0, 2, size)
  g.fillStyle = 'rgba(0,0,0,0.9)'
  g.fillRect(0, 2, size, 2)
  g.fillRect(2, 0, 2, size)
  return tex(c)
}

// what a black plate says: a small line over a larger one, white on black (alpha-less: it is a texture on a
// black plate, not a floating label)
export async function plateTexture({ small, big, ar = false, w = 1400, h = 300 }) {
  const family = ar ? ARABIC : GOTHIC
  try {
    await Promise.all([document.fonts.load(`300 40px ${family}`), document.fonts.load(`400 80px ${family}`)])
  } catch (e) {
    /* the fallback face is fine */
  }
  const c = mk(w, h)
  const g = c.getContext('2d')
  g.fillStyle = '#0a0a0b'
  g.fillRect(0, 0, w, h)
  g.textBaseline = 'alphabetic'
  g.fillStyle = 'rgba(255,255,255,0.58)'
  g.direction = ar ? 'rtl' : 'ltr'
  g.textAlign = ar ? 'right' : 'left'
  const x = ar ? w - 56 : 56
  g.font = `300 ${ar ? 40 : 34}px ${family}`
  if ('letterSpacing' in g) g.letterSpacing = ar ? '0px' : '9px'
  g.fillText(ar ? small : small.toUpperCase(), x, 84)
  g.fillStyle = '#ffffff'
  let size = ar ? 104 : 92
  g.font = `400 ${size}px ${family}`
  if ('letterSpacing' in g) g.letterSpacing = ar ? '0px' : '4px'
  const txt = ar ? big : big.toUpperCase()
  while (g.measureText(txt).width > w - 112 && size > 40) {
    size -= 4
    g.font = `400 ${size}px ${family}`
  }
  g.fillText(txt, x, 232)
  return tex(c, { repeat: false })
}

// the OSA mark with its damma, white on transparent: the same geometry as the one in the menu
export async function markTexture({ w = 1600, h = 800 } = {}) {
  try {
    await document.fonts.load(`400 300px ${GOTHIC}`)
  } catch (e) {
    /* fallback face */
  }
  const c = mk(w, h)
  const g = c.getContext('2d')
  const em = 460
  g.font = `400 ${em}px ${GOTHIC}`
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#ffffff'
  const m = g.measureText('OSA')
  const wO = g.measureText('O').width
  const A = m.fontBoundingBoxAscent ?? em * 0.95
  const D = m.fontBoundingBoxDescent ?? em * 0.25
  const x0 = (w - m.width) / 2
  const base = h * 0.66
  g.fillText('OSA', x0, base)
  // line-height 1: the em box starts above the baseline by the half-leading plus the ascent
  const lineTop = base - ((em - (A + D)) / 2 + A)
  const s = (0.27 * em) / 11
  const ox = x0 + 0.6665 * em
  const oy = lineTop - 0.3315 * em
  const P = (x, y) => [ox + (x + 1) * s, oy + (y + 1) * s]
  g.strokeStyle = '#ffffff'
  g.lineWidth = 2.3 * s
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  g.arc(...P(5, 3), 2 * s, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.moveTo(...P(7.4, 5.2))
  g.bezierCurveTo(...P(7.8, 8.5), ...P(7.2, 10.2), ...P(5.0, 11.3))
  g.bezierCurveTo(...P(4.2, 11.7), ...P(2.2, 12.7), ...P(0.6, 13.2))
  g.stroke()
  void wO
  return tex(c, { repeat: false })
}

// a project picture as a grey print: loaded, drawn small and turned to grey by hand (a canvas filter is not
// everywhere). Resolves to a texture and the picture's aspect ratio.
const cache = new Map()
export function printTexture(url, maxW = 640) {
  if (cache.has(url)) return cache.get(url)
  const p = new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, maxW / img.naturalWidth)
      const w = Math.max(2, Math.round(img.naturalWidth * k))
      const h = Math.max(2, Math.round(img.naturalHeight * k))
      const c = mk(w, h)
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0, w, h)
      const d = g.getImageData(0, 0, w, h)
      const a = d.data
      for (let i = 0; i < a.length; i += 4) {
        const y = a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114
        // a printed look: a touch of contrast and a paper white that never quite reaches full
        const v = Math.max(0, Math.min(255, (y - 128) * 1.08 + 122))
        a[i] = a[i + 1] = a[i + 2] = v
      }
      g.putImageData(d, 0, 0)
      resolve({ texture: tex(c, { repeat: false }), aspect: w / h })
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
  cache.set(url, p)
  return p
}

// a soft dark pool, laid under a table so it sits on the floor instead of floating
export function blobTexture() {
  const c = mk(128, 128)
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62)
  gr.addColorStop(0, 'rgba(0,0,0,0.85)')
  gr.addColorStop(0.55, 'rgba(0,0,0,0.45)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return tex(c, { repeat: false })
}
