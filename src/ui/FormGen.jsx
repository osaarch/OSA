import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { createFormEngine, TIMING } from './formEngine'

// FORM GENERATION — the same drawing, in the same order, for every project: one large axonometric that turns and
// moves on through the steps by itself, the words of the step under it, and below them every step as a small
// drawing that turns along. Lines only: white on the black site, black on the white one. A click brings a step
// forward and the drawing carries on from there; dragging the large view turns it by hand.
const DRAWINGS = {
  stadium: () => import('../assets/form/stadium.json'),
  gates: () => import('../assets/form/gates.json'),
  podium: () => import('../assets/form/podium.json'),
}

export default function FormGen({ drawing, steps = [] }) {
  const { ui } = useI18n()
  const [on, setOn] = useState(0)
  const [failed, setFailed] = useState(false)
  const fig = useRef(null)
  const canvas = useRef(null)
  const stage = useRef(null)
  const row = useRef(null)
  const run = useRef({ from: 0, to: 0, t: 0, angle: TIMING.START, drag: false })

  const pick = (i) => {
    const r = run.current
    r.from = r.to
    r.to = i
    r.t = 0
    setOn(i)
  }

  useEffect(() => {
    let dead = false
    let raf = 0
    let engine = null
    let seen = false
    let last = 0
    let rects = null
    let inkAt = -1
    let ink = [1, 1, 1]
    const el = fig.current
    const cv = canvas.current
    const still = /[?&]still\b/.test(window.location.search)
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const r = run.current
    r.from = r.to = 0
    r.t = 0
    r.angle = TIMING.START
    setOn(0)

    const measure = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const box = el.getBoundingClientRect()
      const at = (n) => {
        const b = n.getBoundingClientRect()
        return { x: Math.round((b.left - box.left) * dpr), y: Math.round((b.top - box.top) * dpr), w: Math.round(b.width * dpr), h: Math.round(b.height * dpr) }
      }
      cv.width = Math.round(box.width * dpr)
      cv.height = Math.round(box.height * dpr)
      rects = { dpr, stage: at(stage.current), thumbs: [...row.current.querySelectorAll('.fg-mini')].map(at) }
    }
    const paint = (now) => {
      if (now - inkAt > 90) {
        inkAt = now
        const m = getComputedStyle(el).color.match(/[\d.]+/g)
        if (m) ink = m.slice(0, 3).map((v) => v / 255)
      }
      engine.draw({ ...rects, from: r.from, to: r.to, t: r.t, angle: r.angle, ink })
    }
    const frame = (now) => {
      raf = 0
      if (dead || !seen || !engine) return
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      r.t += dt
      if (!r.drag) r.angle += (dt * Math.PI * 2) / (TIMING.TURN * (calm ? 3 : 1))
      if (r.t > TIMING.TRAVEL + TIMING.HOLD) pick((r.to + 1) % engine.count)
      paint(now)
      if (!still) raf = requestAnimationFrame(frame)
    }
    const start = () => {
      if (raf || !seen || !engine) return
      last = 0
      raf = requestAnimationFrame(frame)
    }
    const ro = new ResizeObserver(() => {
      if (!engine) return
      measure()
      paint(performance.now())
    })
    const io = new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting // the latest one: several can arrive together
      start()
    })
    const lost = (e) => {
      e.preventDefault()
      engine = null
    }
    const make = (data) => {
      engine = createFormEngine(cv, data)
      if (!engine) return setFailed(true)
      measure()
      paint(performance.now())
      if (still) el.__form = { run: r, paint: () => paint(performance.now() + 1e6) }
      start()
    }
    let data = null
    const back = () => data && make(data)
    cv.addEventListener('webglcontextlost', lost)
    cv.addEventListener('webglcontextrestored', back)

    DRAWINGS[drawing]().then(
      (m) => {
        if (dead) return
        data = m.default
        try {
          make(data)
        } catch (e) {
          console.error('Form drawing failed:', e)
          setFailed(true)
          return
        }
        ro.observe(el)
        io.observe(el)
      },
      () => !dead && setFailed(true),
    )

    // turning by hand
    const st = stage.current
    let x0 = 0
    let a0 = 0
    const down = (e) => {
      r.drag = true
      x0 = e.clientX
      a0 = r.angle
      st.setPointerCapture?.(e.pointerId)
    }
    const move = (e) => {
      if (r.drag) r.angle = a0 - ((e.clientX - x0) / st.clientWidth) * Math.PI
    }
    const up = () => {
      r.drag = false
    }
    st.addEventListener('pointerdown', down)
    st.addEventListener('pointermove', move)
    st.addEventListener('pointerup', up)
    st.addEventListener('pointercancel', up)
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      cv.removeEventListener('webglcontextlost', lost)
      cv.removeEventListener('webglcontextrestored', back)
      st.removeEventListener('pointerdown', down)
      st.removeEventListener('pointermove', move)
      st.removeEventListener('pointerup', up)
      st.removeEventListener('pointercancel', up)
    }
  }, [drawing])

  if (failed) {
    return (
      <ol className="fg-plain">
        {steps.map((s) => (
          <li key={s.title}>
            <b className="fg-t">{s.title}</b>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    )
  }
  const now = steps[on] || {}
  return (
    <figure className="fg" ref={fig} style={{ '--n': steps.length }}>
      <canvas ref={canvas} className="fg-canvas" aria-hidden="true" />
      <div className="fg-stage" ref={stage} role="img" aria-label={`${ui.formGeneration}: ${steps.map((s) => s.title).join(', ')}`} />
      <figcaption className="fg-cap" key={on}>
        <b className="fg-t">{now.title}</b>
        <p>{now.text}</p>
      </figcaption>
      <ol className="fg-row" ref={row}>
        {steps.map((s, i) => (
          <li key={s.title}>
            <button type="button" className={i === on ? 'is-on' : ''} aria-current={i === on ? 'step' : undefined} onClick={() => pick(i)}>
              <span className="fg-mini" />
              <span className="fg-mt">{s.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </figure>
  )
}
