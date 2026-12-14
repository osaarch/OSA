import { useState } from 'react'
import { useI18n } from '../i18n'
import { Frame } from '../ui/Frame'
import { href } from '../router'

// WORKS — the studio. A private room, drawn in black and white: a window, a pendant lamp, a drafting
// desk, and on the back wall the work itself, hung like prints. Everything is grey until the pointer is
// over it: the picture then takes its colour and the lamp's light moves onto it. A click enters the
// project. Categories are read from src/content.js: a category of projects hangs on the wall (the first
// ones in the first row, the rest below), a category of pieces stands on the shelf at the right. The
// category's name is written above its first picture and opens the category's own page.

// the room, in a 1600 × 900 drawing; the pictures use the same units (they are placed in percent)
const VP = [800, 420] // vanishing point
const BACK = { x0: 300, y0: 100, x1: 1300, y1: 590 } // the back wall
const WALL_SLOTS = [
  { x: 330, y: 255, w: 250, h: 165 },
  { x: 602, y: 255, w: 250, h: 165 },
  { x: 874, y: 255, w: 250, h: 165 },
  { x: 330, y: 470, w: 250, h: 80 },
  { x: 602, y: 470, w: 250, h: 80 },
  { x: 874, y: 470, w: 250, h: 80 },
]
const SHELF_SLOTS = [
  { x: 1150, y: 262, w: 118, h: 118 },
  { x: 1150, y: 430, w: 118, h: 118 },
]

// where a floor line, drawn from the vanishing point, meets the bottom of the drawing
const floorX = (xb) => VP[0] + (xb - VP[0]) * ((900 - VP[1]) / (BACK.y1 - VP[1]))

function Room() {
  const lines = []
  for (let xb = 300; xb <= 1300; xb += 100) lines.push(`M${xb} ${BACK.y1} L${floorX(xb).toFixed(1)} 900`)
  const rows = [596, 606, 622, 646, 682, 734, 810].map((y) => `M-20 ${y} L1620 ${y}`)
  return (
    <svg className="st-room" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <clipPath id="st-floor">
          <polygon points="0,692 300,590 1300,590 1600,692 1600,900 0,900" />
        </clipPath>
        <linearGradient id="st-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--st-light)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--st-light)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="st-shaft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--st-light)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--st-light)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="st-floorfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--st-floor-a)" />
          <stop offset="1" stopColor="var(--st-floor-b)" />
        </linearGradient>
      </defs>

      {/* walls, ceiling, floor */}
      <rect width="1600" height="900" fill="var(--st-wall-b)" />
      <polygon points="0,-92 1600,-92 1300,100 300,100" fill="var(--st-ceiling)" />
      <polygon points="0,-92 300,100 300,590 0,692" fill="var(--st-wall-side)" />
      <polygon points="1600,-92 1300,100 1300,590 1600,692" fill="var(--st-wall-side)" />
      <rect x="300" y="100" width="1000" height="490" fill="var(--st-wall)" />
      <polygon points="0,692 300,590 1300,590 1600,692 1600,900 0,900" fill="url(#st-floorfill)" />

      {/* the floor: boards running away to the vanishing point, and the depth between them */}
      <g clipPath="url(#st-floor)" fill="none" stroke="var(--st-line)" strokeWidth="1">
        <path d={lines.join(' ')} />
        <path d={rows.join(' ')} opacity="0.7" />
      </g>

      {/* the room's edges, and a skirting along the back wall */}
      <g fill="none" stroke="var(--st-line-strong)" strokeWidth="1.2">
        <path d="M300 100 L1300 100 L1300 590 L300 590 Z" />
        <path d="M0 -92 L300 100 M1600 -92 L1300 100 M0 692 L300 590 M1600 692 L1300 590" />
        <path d="M300 566 L1300 566" opacity="0.5" />
      </g>
      {/* panelling on the lower back wall */}
      <g fill="none" stroke="var(--st-line)" strokeWidth="1">
        {[300, 550, 800, 1050].map((x) => (
          <rect key={x} x={x + 16} y={560 - 14} width="218" height="0" />
        ))}
        <path d="M300 566 L300 100 M1300 566 L1300 100" opacity="0" />
      </g>

      {/* the window on the left wall, and the light it throws on the floor */}
      <polygon points="150,700 262,640 640,742 470,860" fill="url(#st-shaft)" clipPath="url(#st-floor)" />
      <polygon points="70,290 235,318 235,498 70,540" fill="var(--st-window)" stroke="var(--st-line-strong)" strokeWidth="1.4" />
      <g fill="none" stroke="var(--st-line-strong)" strokeWidth="1">
        <path d="M152.5 304 L152.5 519 M70 415 L235 408" />
      </g>

      {/* the pendant lamp over the middle, and its cone of light */}
      <polygon points="770,128 830,128 1010,590 590,590" fill="url(#st-cone)" />
      <g stroke="var(--st-line-strong)" fill="var(--st-lamp)" strokeWidth="1.4">
        <path d="M800 -92 L800 92" fill="none" />
        <path d="M770 128 L784 92 L816 92 L830 128 Z" />
      </g>

      {/* the desk in front: top, edge, legs; a lamp, a model, a tube of drawings, a laptop */}
      <g stroke="var(--st-line-strong)" strokeWidth="1.4" strokeLinejoin="round">
        <polygon points="470,774 1130,774 1240,852 360,852" fill="var(--st-desk)" />
        <polygon points="360,852 1240,852 1240,870 360,870" fill="var(--st-desk-edge)" />
        <path d="M384 870 L384 900 M1216 870 L1216 900" fill="none" />
      </g>
      <g stroke="var(--st-line-strong)" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" fill="var(--st-obj)">
        {/* the model: three white blocks */}
        <polygon points="720,812 830,812 830,782 720,782" />
        <polygon points="720,782 746,770 856,770 830,782" />
        <polygon points="830,812 856,800 856,770 830,782" />
        <polygon points="768,782 804,782 804,752 768,752" />
        <polygon points="768,752 786,744 822,744 804,752" />
        <polygon points="804,782 822,774 822,744 804,752" />
        {/* the tube of drawings */}
        <path d="M1010 806 L1100 790 L1104 806 L1014 822 Z" />
        <ellipse cx="1012" cy="814" rx="5" ry="9" transform="rotate(-10 1012 814)" />
        {/* the laptop */}
        <polygon points="900,822 1000,822 1020,834 880,834" />
        <polygon points="906,822 994,822 1000,786 900,790" />
        {/* the drafting lamp */}
        <ellipse cx="540" cy="814" rx="26" ry="7" />
        <path d="M540 810 L574 722 L636 688" fill="none" />
        <path d="M624 678 L662 692 L648 712 Z" />
      </g>
      <polygon points="636,704 700,806 592,806" fill="url(#st-cone)" opacity="0.7" />
    </svg>
  )
}

export default function Works({ go }) {
  const { categories, ui } = useI18n()
  // what the pointer is over: a picture's slug, or a category's slug
  const [over, setOver] = useState(null)
  const [spot, setSpot] = useState(null)

  const open = (e, path) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
    e.preventDefault()
    go(path)
  }

  // give every item its place: projects on the wall, pieces on the shelf
  let wall = 0
  let shelf = 0
  const groups = categories.map((c) => {
    const slots = c.kind === 'piece' ? SHELF_SLOTS : WALL_SLOTS
    const items = c.items.map((it) => {
      const n = c.kind === 'piece' ? shelf++ : wall++
      return { ...it, slot: slots[n] || null, cat: c.slug }
    })
    const first = items.find((it) => it.slot)
    return { ...c, items, first }
  })

  const hover = (it) => {
    setOver(it.slug)
    if (it.slot) setSpot({ x: it.slot.x + it.slot.w / 2, y: it.slot.y + it.slot.h / 2, r: Math.max(it.slot.w, it.slot.h) * 1.5 })
  }
  const leave = () => {
    setOver(null)
    setSpot(null)
  }
  const pc = (v, of) => `${((v / of) * 100).toFixed(3)}%`
  const dim = (it) => over && over !== it.slug && over !== it.cat

  return (
    <main className="page studio" aria-label={ui.worksTitle}>
      <h1 className="pj-sr">{ui.worksTitle}</h1>
      <div className={`st-stage${over ? ' has-over' : ''}`} onMouseLeave={leave}>
        <Room />
        <div
          className="st-spot"
          style={spot ? { '--sx': pc(spot.x, 1600), '--sy': pc(spot.y, 900), '--sr': `${(spot.r / 1600) * 100}vw` } : undefined}
          aria-hidden="true"
        />
        <div className="st-wall">
          {groups.map((g) => (
            <section key={g.slug} className="st-group" aria-label={g.title} onMouseEnter={() => setOver(g.slug)} onMouseLeave={leave}>
              {g.first && (
                <a
                  href={href(g.path)}
                  className="st-cat"
                  style={{ left: pc(g.first.slot.x, 1600), top: pc(g.first.slot.y - 34, 900) }}
                  onClick={(e) => open(e, g.path)}
                >
                  {g.title}
                </a>
              )}
              <div className="st-items" role="list">
                {g.items.map((it, i) => (
                  <a
                    key={it.slug}
                    href={href(it.path)}
                    role="listitem"
                    draggable="false"
                    className={`st-item${g.kind === 'piece' ? ' is-piece' : ''}${over === it.slug ? ' is-lit' : ''}${dim(it) ? ' is-dim' : ''}`}
                    style={
                      it.slot
                        ? { left: pc(it.slot.x, 1600), top: pc(it.slot.y, 900), width: pc(it.slot.w, 1600), height: pc(it.slot.h, 900), '--i': i + 1 }
                        : { '--i': i + 1 }
                    }
                    onMouseEnter={() => hover(it)}
                    onFocus={() => hover(it)}
                    onBlur={leave}
                    onClick={(e) => open(e, it.path)}
                  >
                    <Frame src={it.cover} alt={it.title} label={it.title} eager />
                    <span className="st-title">{it.title}</span>
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="st-dark" aria-hidden="true" />
      </div>
    </main>
  )
}
