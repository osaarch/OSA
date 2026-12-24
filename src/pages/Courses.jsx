import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { coursesText } from '../courses'
import { href } from '../router'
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
    <figure className="cs-stage">
      <div className="cs-stack" ref={box} dir="ltr" onPointerMove={move} onPointerDown={move} onPointerLeave={() => (s.held = false)} role="img" aria-label={t.stageAria}>
        <img src={line} alt="" draggable="false" />
        <img src={clay} alt="" draggable="false" className="cs-clay" />
        <img src={render} alt="" draggable="false" className="cs-render" />
        <span className="cs-tag cs-tag-a">{t.stages[0]}</span>
        <span className="cs-tag cs-tag-b">{t.stages[2]}</span>
      </div>
      <figcaption>{t.stageNote}</figcaption>
    </figure>
  )
}

export default function Courses({ which, go }) {
  const { lang, profile } = useI18n()
  const t = coursesText[lang]
  const [slug, setSlug] = useState(which || 'rhino')
  const course = t.courses.find((c) => c.slug === slug) || t.courses[0]
  const body = useRef(null)
  const mail = (name) => `mailto:${profile.email}?subject=${encodeURIComponent(`${t.subject}: ${name}`)}`

  const pick = (e, next, scroll) => {
    e.preventDefault()
    setSlug(next)
    // the address follows, so one course can be shared, but the page is not rebuilt
    history.replaceState(null, '', href(`/courses/${next}`))
    if (scroll) body.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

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
        <Reveal delay={0.12}>
          <Stages t={t} />
        </Reveal>

        <section className="cs-course" ref={body}>
          <div className="cs-tabs" role="tablist" aria-label={t.title}>
            {t.courses.map((c) => (
              <a key={c.slug} href={href(`/courses/${c.slug}`)} role="tab" aria-selected={c.slug === course.slug} className={c.slug === course.slug ? 'is-on' : ''} onClick={(e) => pick(e, c.slug)}>
                {c.title}
              </a>
            ))}
          </div>

          <div key={course.slug} className="cs-body">
            <div className={`cs-lead${course.slug === 'revit' ? ' has-drawing' : ''}`}>
              <div>
                <Reveal as="h2" className="cs-line">
                  {course.line}
                </Reveal>
                <Reveal as="p" className="cs-text" delay={0.06}>
                  {course.text}
                </Reveal>
              </div>
              {course.slug === 'revit' && (
                <Reveal className="cs-drawing" delay={0.1}>
                  <RevitDrawing label={t.revitAria} />
                </Reveal>
              )}
            </div>

            <Reveal as="h3" className="cs-h">
              {t.linkTitle}
            </Reveal>
            <ol className="cs-link">
              {course.link.map((s, i) => (
                <Reveal as="li" key={s.t} delay={0.08 * i}>
                  <i style={{ '--i': i }} aria-hidden="true" />
                  <b>{s.t}</b>
                  <p>{s.d}</p>
                </Reveal>
              ))}
            </ol>

            <Reveal as="h3" className="cs-h">
              {t.modulesTitle}
            </Reveal>
            <div className="cs-mods">
              {course.modules.map((m, i) => (
                <Reveal as="article" key={m.t} delay={0.06 * (i % 2)}>
                  <h4>{m.t}</h4>
                  <p>{m.d}</p>
                  <p className="cs-ai">
                    <span>{t.aiTag}</span>
                    {m.ai}
                  </p>
                </Reveal>
              ))}
            </div>

            <div className="cs-two">
              <div>
                <Reveal as="h3" className="cs-h">
                  {t.resultTitle}
                </Reveal>
                <Reveal as="ul" className="cs-list">
                  {course.result.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </Reveal>
              </div>
              <div>
                <Reveal as="h3" className="cs-h">
                  {t.needTitle}
                </Reveal>
                <Reveal as="ul" className="cs-list is-quiet">
                  {course.need.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </Reveal>
              </div>
            </div>
          </div>
        </section>

        <section className="cs-packs-wrap">
          <Reveal as="h2" className="cs-line">
            {t.packsTitle}
          </Reveal>
          <div className="cs-packs">
            {t.packs.map((p, i) => (
              <Reveal as="article" key={p.slug} className={`cs-pack${p.main ? ' is-main' : ''}`} delay={0.08 * i}>
                <h3>{p.title}</h3>
                <p>{p.line}</p>
                <ul>
                  {p.items.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <a href={mail(p.title)}>
                  {t.packCta} <Arrow />
                </a>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="cs-end">
          <Reveal as="h2" className="cs-line">
            {t.ctaTitle}
          </Reveal>
          <Reveal as="p" className="cs-text">
            {t.ctaText}
          </Reveal>
          <Reveal className="cs-end-links">
            <a className="cs-btn" href={mail(course.title)}>
              {t.ctaMail}
            </a>
            <a href={`https://instagram.com/${profile.instagram}`} target="_blank" rel="noreferrer" dir="ltr">
              @{profile.instagram}
            </a>
          </Reveal>
        </section>
      </div>
    </main>
  )
}
