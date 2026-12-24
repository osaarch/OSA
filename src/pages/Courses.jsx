import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n'
import { coursesText } from '../courses'
import { Reveal } from '../ui/Frame'
import { Arrow } from '../ui/Arrow'
import RevitDrawing from '../ui/RevitDrawing'
import line from '../assets/courses/line.webp'
import clay from '../assets/courses/clay.webp'
import render from '../assets/courses/render.webp'

// COURSES — what Osama teaches. At the top the whole idea in one picture: the same camera on the same
// building, as Rhino linework, as a clay view and as the AI render (the three are aligned to the pixel).
// The pointer moves the borders between them; left alone they drift by themselves.
function Stages({ t }) {
  const box = useRef(null)
  const s = useRef({ x: 0.34, to: 0.34, held: false, seen: true }).current
  useEffect(() => {
    const el = box.current
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = performance.now()
    let clock = 0
    const put = () => {
      el.style.setProperty('--a', `${(s.x * 100).toFixed(2)}%`)
      el.style.setProperty('--b', `${(Math.min(1, s.x + 0.24 * Math.min(1, (1 - s.x) * 3.2)) * 100).toFixed(2)}%`)
    }
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!s.held && !still) {
        clock += dt
        s.to = 0.44 + 0.36 * Math.sin(clock * 0.42 - 0.9)
      }
      s.x += (s.to - s.x) * (1 - Math.exp(-dt * (s.held ? 12 : 2.4)))
      put()
      if (s.seen) raf = requestAnimationFrame(tick)
    }
    put()
    raf = requestAnimationFrame(tick)
    const io = new IntersectionObserver(([e]) => {
      const was = s.seen
      s.seen = e.isIntersecting
      if (s.seen && !was) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    })
    io.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [s])
  const move = (e) => {
    const r = box.current.getBoundingClientRect()
    s.held = true
    s.to = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  }
  return (
    <div className="cs-stage">
      <div className="cs-stack" ref={box} dir="ltr" onPointerMove={move} onPointerDown={move} onPointerLeave={() => (s.held = false)} role="img" aria-label={t.stageAria}>
        <img src={line} alt="" draggable="false" />
        <img src={clay} alt="" draggable="false" className="cs-clay" />
        <img src={render} alt="" draggable="false" className="cs-render" />
        <span className="cs-tag cs-tag-a">{t.stages[0]}</span>
        <span className="cs-tag cs-tag-b">{t.stages[2]}</span>
      </div>
    </div>
  )
}

export default function Courses({ which }) {
  const { lang, profile } = useI18n()
  const t = coursesText[lang]
  // #courses-revit opens the page at that package
  useEffect(() => {
    if (which) document.getElementById(`pack-${which}`)?.scrollIntoView({ block: 'center' })
  }, [which])
  return (
    <main className="page courses" aria-labelledby="courses-title">
      <div className="cs-wrap">
        <header className="cs-head">
          <Reveal as="h1" id="courses-title" className="cs-title">
            {t.headline}
          </Reveal>
          <Reveal as="p" className="cs-intro" delay={0.08}>
            {t.intro}
          </Reveal>
        </header>
        <div className="cs-packs">
          {t.packs.map((p, i) => (
            <Reveal as="article" key={p.slug} id={`pack-${p.slug}`} className="cs-pack" delay={0.12 + 0.12 * i}>
              {p.slug === 'rhino' ? (
                <Stages t={t} />
              ) : (
                <div className="cs-stage cs-sheet">
                  <RevitDrawing label={t.revitAria} />
                </div>
              )}
              <div className="cs-pack-b">
                <h2>{p.title}</h2>
                <p>{p.line}</p>
                <ul>
                  {p.items.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <a href={`mailto:${profile.email}?subject=${encodeURIComponent(`${t.subject}: ${p.title}`)}`}>
                  {t.cta} <Arrow />
                </a>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal as="p" className="cs-note">
          <span>{t.note}</span>{' '}
          <a href={`https://instagram.com/${profile.instagram}`} target="_blank" rel="noreferrer" dir="ltr">
            @{profile.instagram}
          </a>
        </Reveal>
      </div>
    </main>
  )
}
