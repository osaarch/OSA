import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { href } from '../router'
import WorksFlat from './WorksFlat'

// WORKS — the studio: a room of black steel that the visitor walks through, with a table for every project
// (src/scene/studio). The three.js bundle loads only here. Where WebGL is missing or the room fails to start,
// the flat version of the studio (WorksFlat) stands in.
const Studio = lazy(() => import('../scene/studio/StudioScene'))

class Boundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err) {
    console.error('Studio failed to start:', err)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch (e) {
    return false
  }
}

export default function Works({ go }) {
  const [webgl] = useState(hasWebGL)
  if (!webgl) return <WorksFlat go={go} />
  return (
    <Boundary fallback={<WorksFlat go={go} />}>
      <StudioPage go={go} />
    </Boundary>
  )
}

function StudioPage({ go }) {
  const { categories, projects, products, ui, lang } = useI18n()
  const api = useRef({})
  const [near, setNear] = useState(null)
  const [hot, setHot] = useState(null)
  const [touched, setTouched] = useState(false)
  const [coarse] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches)

  const flat = useMemo(() => categories.flatMap((c) => c.items.map((it) => ({ ...it, cat: c.title, catSlug: c.slug }))), [categories])
  const nearItem = flat.find((i) => i.slug === near) || null
  const onTouch = useCallback(() => setTouched(true), [])

  // the hint fades by itself a while after the first step
  const [hint, setHint] = useState(true)
  useEffect(() => {
    if (!touched) return
    const t = setTimeout(() => setHint(false), 5200)
    return () => clearTimeout(t)
  }, [touched])

  const open = (e, path) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
    e.preventDefault()
    go(path)
  }

  return (
    <main className="page studio3" aria-label={ui.worksTitle}>
      <h1 className="pj-sr">{ui.worksTitle}</h1>
      <>
        <div className="st3-canvas">
          <Suspense fallback={null}>
            <Studio
              categories={categories}
              projects={projects}
              products={products}
              ar={lang === 'ar'}
              go={go}
              api={api}
              near={near}
              hot={hot}
              onNear={setNear}
              onHover={setHot}
              onTouch={onTouch}
            />
          </Suspense>
        </div>
        <div className="st3-dark" aria-hidden="true" />

        {nearItem && (
          <a
            key={nearItem.slug}
            className="st3-card"
            href={href(nearItem.path)}
            onClick={(e) => open(e, nearItem.path)}
          >
            <small>{nearItem.cat}</small>
            <b>{nearItem.title}</b>
            <span>{nearItem.catSlug === 'products' ? ui.openPiece : ui.openProject} →</span>
          </a>
        )}

        <nav className="st3-index" aria-label={ui.worksTitle}>
          {categories.map((c, ci) => (
            <div key={c.slug} className="st3-cat" style={{ '--i': ci }}>
              <a href={href(c.path)} className="st3-cat-t" onClick={(e) => open(e, c.path)}>
                {c.title}
              </a>
              {c.items.map((it, i) => (
                <a
                  key={it.slug}
                  href={href(it.path)}
                  className={`st3-item${near === it.slug ? ' is-on' : ''}`}
                  style={{ '--i': ci * 3 + i }}
                  onMouseEnter={() => setHot(it.slug)}
                  onMouseLeave={() => setHot(null)}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
                    e.preventDefault()
                    if (near === it.slug) go(it.path)
                    else api.current.walkTo?.(it.slug)
                  }}
                >
                  {it.title}
                </a>
              ))}
            </div>
          ))}
        </nav>

        <p className={`st3-hint${hint ? '' : ' is-gone'}`}>{coarse ? ui.studioHintTouch : ui.studioHint}</p>
      </>
    </main>
  )
}
