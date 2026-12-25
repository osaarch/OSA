import { useId } from 'react'

// Vector diagrams of the Four Gates Cultural Complex (src/content.js → projects → four-gates).
// They are drawn with CSS classes (see `.gd-*` in styles.css), so they follow the site's ink and
// background colours. Every visible label and every accessibility text comes from content.js,
// which keeps both languages in one place.

// One line of text, or several lines centred on (x, cy).
function Label({ x, cy, lines }) {
  const lh = 13
  const y0 = cy + 3.7 - ((lines.length - 1) * lh) / 2
  return (
    <text x={x} y={y0}>
      {lines.map((ln, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : lh}>
          {ln}
        </tspan>
      ))}
    </text>
  )
}

// a diamond (a square on its corner) centred on (x, y) with half-diagonal r
const dia = (x, y, r) => `M${x - r} ${y}L${x} ${y - r}L${x + r} ${y}L${x} ${y + r}Z`

// The conceptual programme: the shrine of Imam al-Hadi at the head, an axis down from it, four open plazas
// (one for each of its gates), four branches.
// d = { title, desc, labels: { hotel, entertainment, shrine, culture, education } } (each a list of lines)
export function ProgrammeDiagram({ d }) {
  const id = useId()
  return (
    <svg className="gd" viewBox="0 0 420 300" role="img" aria-labelledby={`${id}t ${id}d`}>
      <title id={`${id}t`}>{d.title}</title>
      <desc id={`${id}d`}>{d.desc}</desc>
      <path className="gd-route" d="M210 58V284M108 128H130M290 128H310M108 218H130M290 218H310M170 128H250M170 218H250" />
      <g className="gd-zone">
        <rect x="8" y="108" width="100" height="40" />
        <rect x="312" y="108" width="100" height="40" />
        <rect x="8" y="198" width="100" height="40" />
        <rect x="312" y="198" width="100" height="40" />
      </g>
      <g className="gd-plaza">
        <path d={dia(150, 128, 20)} />
        <path d={dia(270, 128, 20)} />
        <path d={dia(150, 218, 20)} />
        <path d={dia(270, 218, 20)} />
      </g>
      <g className="gd-core">
        <rect x="140" y="10" width="140" height="48" />
        <rect x="200" y="5.5" width="20" height="9" />
        <rect x="200" y="53.5" width="20" height="9" />
        <rect x="135.5" y="25" width="9" height="18" />
        <rect x="275.5" y="25" width="9" height="18" />
      </g>
      <g className="gd-text">
        <Label x={210} cy={34} lines={d.labels.shrine} />
        <Label x={58} cy={128} lines={d.labels.education} />
        <Label x={362} cy={128} lines={d.labels.culture} />
        <Label x={58} cy={218} lines={d.labels.hotel} />
        <Label x={362} cy={218} lines={d.labels.entertainment} />
      </g>
    </svg>
  )
}
