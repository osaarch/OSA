import { useMemo } from 'react'

// A small building drawn as Revit thinks of it: levels, columns, walls and openings, each a category of its
// own. The levels lift apart and settle again (CSS), so the parts can be read.
const C = Math.cos(Math.PI / 6)
const S = 0.5
const P = (x, y, z) => [(x - y) * C, (x + y) * S - z]
const pts = (a) => a.map((p) => P(...p).map((v) => v.toFixed(1)).join(',')).join(' ')

export default function RevitDrawing({ label }) {
  const W = 260
  const D = 170
  const H = 58
  const levels = useMemo(() => {
    const out = []
    for (let l = 0; l < 3; l++) {
      const cols = []
      for (let i = 0; i <= 4; i++) for (let k = 0; k <= 2; k++) cols.push([14 + (i * (W - 28)) / 4, 14 + (k * (D - 28)) / 2])
      const wins = []
      for (let i = 0; i < 8; i++) if (!(l === 0 && (i === 3 || i === 4))) wins.push(18 + i * 29)
      out.push({ l, cols, wins })
    }
    return out
  }, [])
  const slab = (z, t) => (
    <>
      <polygon points={pts([[0, 0, z], [W, 0, z], [W, D, z], [0, D, z]])} className="rd-top" />
      <polygon points={pts([[0, D, z], [W, D, z], [W, D, z - t], [0, D, z - t]])} className="rd-side" />
      <polygon points={pts([[W, 0, z], [W, D, z], [W, D, z - t], [W, 0, z - t]])} className="rd-side" />
    </>
  )
  return (
    <svg className="rd" viewBox="-190 -270 460 540" role="img" aria-label={label}>
      {levels.map(({ l, cols, wins }) => (
        <g key={l} className="rd-level" style={{ '--l': l }}>
          <g transform={`translate(0 ${-l * H})`}>
            {slab(0, 6)}
            {/* the plan of the level, drawn on its floor */}
            <g className="rd-plan">
              <polyline points={pts([[90, 6, 0], [90, 96, 0], [6, 96, 0]])} />
              <polyline points={pts([[165, 6, 0], [165, 70, 0], [254, 70, 0]])} />
              <polyline points={pts([[120, 164, 0], [120, 118, 0], [200, 118, 0], [200, 164, 0]])} />
              {Array.from({ length: 8 }, (_, i) => (
                <line key={i} x1={P(100 + i * 7, 20, 0)[0]} y1={P(100 + i * 7, 20, 0)[1]} x2={P(100 + i * 7, 48, 0)[0]} y2={P(100 + i * 7, 48, 0)[1]} />
              ))}
            </g>
            <g className="rd-col">
              {cols.map(([x, y], i) => (
                <line key={i} x1={P(x, y, 0)[0]} y1={P(x, y, 0)[1]} x2={P(x, y, H - 6)[0]} y2={P(x, y, H - 6)[1]} />
              ))}
            </g>
            <polygon className="rd-wall" points={pts([[0, D, 0], [W, D, 0], [W, D, H - 6], [0, D, H - 6]])} />
            <polygon className="rd-wall" points={pts([[W, 0, 0], [W, D, 0], [W, D, H - 6], [W, 0, H - 6]])} />
            {wins.map((x) => (
              <polygon key={x} className="rd-win" points={pts([[x, D, 12], [x + 19, D, 12], [x + 19, D, 42], [x, D, 42]])} />
            ))}
            {[18, 50, 82, 114, 142].slice(0, 5).map((y) => (
              <polygon key={y} className="rd-win" points={pts([[W, y, 12], [W, y + 17, 12], [W, y + 17, 42], [W, y, 42]])} />
            ))}
            <text className="rd-tag" x={P(W, 0, 0)[0] + 10} y={P(W, 0, 0)[1] + 2}>{`+${(l * 3.6).toFixed(2)}`}</text>
          </g>
        </g>
      ))}
      <g className="rd-level" style={{ '--l': 3 }}>
        <g transform={`translate(0 ${-3 * H})`}>{slab(0, 6)}</g>
      </g>
    </svg>
  )
}
