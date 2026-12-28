import { useEffect, useRef } from 'react'
import { useTheme } from '../theme'

// ARCHES — the pattern of the identity, as a slow moving wall behind a page: the one arch that his letters are made
// of, in its four turns. Every few seconds a wave crosses the wall and each arch turns a quarter; once in a while the
// six arches in the empty column on the left stop in the places of O, S and A, light up with the damma, then turn on.
const SX = 3.18 // the grid of the mark itself, in units of the arch
const SY = 2.58
const T = 0.46
const MARK = [
  [0, 0, 0],
  [0, 1, 2],
  [1, 0, 3],
  [1, 1, 1],
  [2, 0, 0],
  [2, 1, 0],
]
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const LOOK = {
  dark: { face: '#101011', rim: 'rgba(255,255,255,0.17)', shadow: null, lit: '#f4f4f4', mark: 0.88 },
  day: { face: '#ffffff', rim: '#ffffff', shadow: 'rgba(0,0,0,0.095)', lit: '#111111', mark: 0.88 },
}

function arch(u) {
  const h = (T / 2) * u
  const p = new Path2D()
  p.moveTo(-u - h, u + h)
  p.lineTo(-u - h, 0)
  p.arc(0, 0, u + h, Math.PI, 0)
  p.lineTo(u + h, u + h)
  p.lineTo(u - h, u + h)
  p.lineTo(u - h, 0)
  p.arc(0, 0, u - h, 0, Math.PI, true)
  p.lineTo(-u + h, u + h)
  p.closePath()
  return p
}

export function Arches() {
  const ref = useRef(null)
  const theme = useTheme()
  const look = useRef(null)
  look.current = LOOK[theme] || LOOK.dark

  useEffect(() => {
    const cv = ref.current
    const g = cv.getContext('2d')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(1.5, window.devicePixelRatio || 1)
    let W = 0
    let H = 0
    let u = 0
    let x0 = 0 // the wall is hung so that one of its columns stands on the left margin, under the menu
    let tiles = []
    let cols = 0
    let rows = 0
    let path = null
    let home = null // where the mark can appear
    let sprites = new Map()
    let drawn = null
    let raf = 0
    let clock = 0
    let last = performance.now()
    let next = 2.2
    let waves = 0
    let markAt = -99
    const HOLD = 5.2

    const layout = () => {
      W = cv.clientWidth
      H = cv.clientHeight
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      u = Math.max(19, Math.min(34, W * 0.0205))
      path = arch(u)
      sprites = new Map()
      const pad = parseFloat(getComputedStyle(cv).getPropertyValue('--edge')) || 0
      x0 = pad + (1 + T / 2) * u - SX * u
      cols = Math.ceil(W / (SX * u)) + 2
      rows = Math.ceil(H / (SY * u)) + 1
      tiles = []
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
{
          const turn = (i * 3 + j * 5 + ((i * j) % 3)) % 4
          tiles.push({ i, j, x: x0 + i * SX * u, y: (j + 0.5) * SY * u, turn, from: turn, by: 0, at: -9, show: 0.1 + (i + j) * 0.035 })
        }
      home = W > 1000 && rows > 6 ? { i: 1, j: Math.floor(rows / 2) } : null
      drawn = null
    }

    // one arch at one angle (in steps of two degrees), kept as a small picture; the light always comes from the top left
    const sprite = (step, lit) => {
      const L = look.current
      const key = `${step}|${lit ? 1 : 0}|${L.face}`
      let s = sprites.get(key)
      if (s) return s
      const size = Math.ceil(u * 4.4 * dpr)
      s = document.createElement('canvas')
      s.width = s.height = size
      const c = s.getContext('2d')
      const place = (dx, dy) => c.setTransform(dpr, 0, 0, dpr, size / 2 + dx * dpr, size / 2 + dy * dpr)
      const put = (dx, dy, fill) => {
        place(dx, dy)
        c.rotate((step * 2 * Math.PI) / 180)
        c.fillStyle = fill
        c.fill(path)
      }
      if (lit) put(0, 0, L.lit)
      else {
        if (L.shadow) {
          c.shadowColor = L.shadow
          c.shadowBlur = u * 0.32 * dpr
          c.shadowOffsetX = u * 0.12 * dpr
          c.shadowOffsetY = u * 0.17 * dpr
          put(0, 0, L.face)
          c.shadowColor = 'transparent'
        } else {
          put(0, 0, L.rim)
          c.globalCompositeOperation = 'destination-out'
          put(0.9, 1.1, '#000')
          c.globalCompositeOperation = 'source-over'
          put(0.9, 1.1, L.face)
        }
      }
      sprites.set(key, s)
      return s
    }

    const angle = (t) => t.from * 90 + t.by * 90 * ease((clock - t.at) / 1.15)
    const send = (t, by, delay) => {
      t.from = ((Math.round(angle(t) / 90) % 4) + 4) % 4
      t.by = by
      t.at = clock + delay
      t.turn = (((t.from + by) % 4) + 4) % 4
    }
    const markOf = (t) => home && MARK.find(([i, j]) => t.i === home.i + i && t.j === home.j + j)

    const wave = () => {
      const k = waves++ % 4
      const spell = home && waves % 3 === 2 && clock - markAt > HOLD + 4
      const far = [(t) => t.i + t.j, (t) => cols - t.i + t.j, (t) => Math.hypot(t.i - cols / 2, (t.j - rows / 2) * 0.9) * 1.5, (t) => t.i + rows - t.j][k]
      if (spell) markAt = clock
      for (const t of tiles) {
        const m = markOf(t)
        if (m && clock - markAt < HOLD && !spell) continue
        const d = far(t) * 0.075
        // the six turn together, so the letters light only when all of them stand still
        if (m && spell) send(t, ((m[2] - t.turn + 4) % 4) || 4, 0.1 * (t.i - home.i + t.j - home.j))
        else if ((t.i * 7 + t.j * 11 + waves * 3) % 5 !== 0) send(t, k % 2 ? -1 : 1, d)
      }
    }

    const draw = () => {
      const L = look.current
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, cv.width, cv.height)
      const size = Math.ceil(u * 4.4 * dpr)
      const on = home ? Math.min(ease((clock - markAt - 1.7) / 0.9), 1 - ease((clock - markAt - HOLD) / 0.9)) : 0
      for (const t of tiles) {
        const s = (((Math.round(angle(t) / 2) % 180) + 180) % 180) | 0
        const a = still ? 1 : ease((clock - t.show) / 0.9)
        if (a <= 0) continue
        const x = Math.round(t.x * dpr - size / 2)
        const y = Math.round(t.y * dpr - size / 2)
        g.globalAlpha = a
        g.drawImage(sprite(s, false), x, y)
        if (on > 0 && markOf(t)) {
          g.globalAlpha = on * L.mark
          g.drawImage(sprite(s, true), x, y)
        }
      }
      if (on > 0) {
        // the damma on the O
        const o = tiles.find((t) => t.i === home.i && t.j === home.j)
        const k = u * 0.34
        g.globalAlpha = on * L.mark
        g.setTransform(dpr, 0, 0, dpr, (o.x + 0.95 * u) * dpr, (o.y - 2.56 * u - (1 - on) * u) * dpr)
        g.strokeStyle = L.lit
        g.lineWidth = 0.74 * k
        g.beginPath()
        g.arc(k, k, k, 0, Math.PI * 2)
        g.moveTo(2 * k, k)
        g.lineTo(2 * k, 2 * k)
        g.arc(k, 2 * k, k, 0, Math.PI / 2)
        g.lineTo(-0.27 * k, 3 * k)
        g.stroke()
      }
      g.globalAlpha = 1
    }

    const busy = () => clock < 3 || tiles.some((t) => clock < t.at + 1.25) || clock - markAt < HOLD + 1.2
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (document.hidden) return
      clock += dt
      if (clock > next) {
        wave()
        next = clock + 6.4
      }
      // the wall is only drawn while something on it moves, or when the theme has changed
      if (busy() || drawn !== look.current) {
        draw()
        drawn = look.current
      }
    }

    // the arches under the pointer turn as it passes
    let cell = null
    const move = (e) => {
      if (e.pointerType === 'touch') return
      const i = Math.round((e.clientX - x0) / (SX * u))
      const j = Math.floor(e.clientY / (SY * u))
      const key = `${i},${j}`
      if (key === cell) return
      cell = key
      const t = tiles.find((q) => q.i === i && q.j === j)
      if (t && clock > t.at + 0.6 && !(markOf(t) && clock - markAt < HOLD + 1)) send(t, 1, 0)
    }

    layout()
    const ro = new ResizeObserver(() => {
      if (cv.clientWidth === W && Math.abs(cv.clientHeight - H) < 90) return // a phone's address bar is not a new layout
      layout()
      if (still) {
        clock = 9
        draw()
      }
    })
    ro.observe(cv)
    if (still) {
      clock = 9
      draw()
      const id = setInterval(() => drawn !== look.current && (draw(), (drawn = look.current)), 200)
      return () => {
        clearInterval(id)
        ro.disconnect()
      }
    }
    window.addEventListener('pointermove', move, { passive: true })
    raf = requestAnimationFrame(tick)
    if (/[?&]debug\b/.test(location.search)) cv.__arches = (t) => {
      cancelAnimationFrame(raf)
      while (clock < t) {
        clock += 1 / 60
        if (clock > next) {
          wave()
          next = clock + 6.4
        }
      }
      draw()
    }
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('pointermove', move)
    }
  }, [])

  return <canvas ref={ref} className="arches" aria-hidden="true" />
}
