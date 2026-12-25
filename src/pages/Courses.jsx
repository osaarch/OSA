import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n'
import { setHash } from '../router'
import { coursesText } from '../courses'
import { Reveal } from '../ui/Frame'
import { Arrow } from '../ui/Arrow'
import line from '../assets/courses/line.webp'
import clay from '../assets/courses/clay.webp'
import render from '../assets/courses/render.webp'
import portLine from '../assets/courses/port-line.webp'
import portClay from '../assets/courses/port-clay.webp'
import portImage from '../assets/courses/port-image.webp'
import lightClay from '../assets/courses/light-clay.webp'
import lightDay from '../assets/courses/light-day.webp'
import lightNight from '../assets/courses/light-night.webp'

// from the first picture to the last: each set is one camera on one of his projects, aligned to the pixel
// (Al Rafidain Stadium, then two views of The Promethean Port, the Tesla headquarters in Port Said)
const SETS = {
  rhino: [line, clay, render],
  revit: [portLine, portClay, portImage],
  d5: [lightClay, lightDay, lightNight],
}

// COURSES — what Osama teaches, as three packages. Each card carries the whole idea of its package in one
// picture (the pointer moves the borders between the three states; left alone they drift by themselves).
// Asking for a package opens it: what is in it, what you will make, then the price and how to reach him.
function Stages({ images, tags, aria, phase }) {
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
        s.to = 0.44 + 0.36 * Math.sin(clock * 0.42 - 0.9 + phase)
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
  }, [s, phase])
  const move = (e) => {
    const r = box.current.getBoundingClientRect()
    s.held = true
    s.to = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  }
  return (
    <div className="cs-stage">
      <div className="cs-stack" ref={box} dir="ltr" onPointerMove={move} onPointerDown={move} onPointerLeave={() => (s.held = false)} role="img" aria-label={aria}>
        <img src={images[0]} alt="" draggable="false" />
        <img src={images[1]} alt="" draggable="false" className="cs-clay" />
        <img src={images[2]} alt="" draggable="false" className="cs-render" />
        <span className="cs-tag cs-tag-a">{tags[0]}</span>
        <span className="cs-tag cs-tag-b">{tags[1]}</span>
      </div>
    </div>
  )
}

// the opened package; the lines arrive one after another, the price and the contact last
function Opened({ t, p, n, profile }) {
  const el = useRef(null)
  useEffect(() => {
    const id = setTimeout(() => el.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60)
    return () => clearTimeout(id)
  }, [])
  const mail = `mailto:${profile.email}?subject=${encodeURIComponent(`${t.subject}: ${p.title}`)}&body=${encodeURIComponent(t.hello(p.title))}`
  const ways = [
    [t.ways.email, mail],
    [t.ways.instagram, `https://instagram.com/${profile.instagram}`],
    [t.ways.linkedin, `https://www.linkedin.com/in/${profile.linkedin}`],
  ]
  const at = (d) => ({ '--d': d })
  return (
    <section className="cs-open" id={`open-${p.slug}`} ref={el} style={{ '--n': n }} aria-label={p.title}>
      <div>
        <h3>{t.inside}</h3>
        <ul>
          {p.inside.map((x, i) => (
            <li key={x} style={at(0.12 + i * 0.09)}>{x}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 style={at(0.5)}>{t.make}</h3>
        <ul>
          {p.make.map((x, i) => (
            <li key={x} style={at(0.62 + i * 0.09)}>{x}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 style={at(1)}>{t.price}</h3>
        <p className="cs-price" style={at(1.12)}>{t.contact}</p>
        <ul className="cs-ways">
          {ways.map(([name, to], i) => (
            <li key={name} style={at(1.24 + i * 0.09)}>
              <a href={to} {...(to.startsWith('mailto') ? {} : { target: '_blank', rel: 'noreferrer' })}>
                {name} <Arrow />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default function Courses({ which }) {
  const { lang, profile } = useI18n()
  const t = coursesText[lang]
  const open = t.packs.findIndex((p) => p.slug === which) // #courses-revit opens that package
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
        <div className={`cs-packs${open >= 0 ? ' has-open' : ''}`}>
          {t.packs.map((p, i) => (
            <Reveal as="article" key={p.slug} className="cs-pack" style={{ '--d': 0.12 + 0.12 * i, '--n': i * 2 }}>
              <div className={`cs-pack-in${i === open ? ' is-open' : ''}`}>
                <Stages images={SETS[p.slug]} tags={p.tags} aria={p.aria} phase={i * 1.1} />
                <div className="cs-pack-b">
                  <h2>{p.title}</h2>
                  <p>{p.line}</p>
                  <button type="button" className="cs-ask" aria-expanded={i === open} onClick={() => setHash(i === open ? '/courses' : `/courses/${p.slug}`)}>
                    {i === open ? t.close : t.ask}
                    {i !== open && <Arrow />}
                  </button>
                </div>
              </div>
            </Reveal>
          ))}
          {open >= 0 && <Opened key={`${which}-${lang}`} t={t} p={t.packs[open]} n={open * 2 + 1} profile={profile} />}
        </div>
      </div>
    </main>
  )
}
