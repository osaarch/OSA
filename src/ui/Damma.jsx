// The small waw-shaped damma that sits over the O of the OSA mark, built from the same stroke as the
// Osa Arch letters. It belongs inside a `.o` span (position: relative, line-height: 1) around the O;
// everything is in em, so it scales with the word and takes the colour of the text.
export default function Damma() {
  return (
    <svg className="damma" viewBox="-0.37 -0.37 2.74 3.74" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="0.74">
        <circle cx="1" cy="1" r="1" />
        <path d="M2 1V2A1 1 0 0 1 1 3H-0.27" />
      </g>
    </svg>
  )
}
