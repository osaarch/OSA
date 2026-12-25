// ─────────────────────────────────────────────────────────────────────────────
//  THE FORM-GENERATION DRAWING     lines only, in the ink of the page, turning by itself
//  One small WebGL2 renderer for every project. A drawing (src/assets/form/*.json, made by tools/form) is a set of
//  parts, each with faces and lines in two states (A, B), and a list of steps that say which parts are there, how far
//  they are between A and B, and where they stand. Faces are never painted: they only hide the lines behind them.
//  One canvas draws the large view and the small view of every step.
// ─────────────────────────────────────────────────────────────────────────────
const LOCAL = `
uniform vec3 uT, uS; uniform float uM, uO, uQ;
uniform vec3 uC, uR, uU, uF; uniform vec2 uK;
float loc(float p, float d){ float v = clamp(p * 2.2 - d * 1.2, 0.0, 1.0); return v * v * (3.0 - 2.0 * v); }
vec3 world(vec3 a, vec3 b, float d){ return mix(a, b, loc(uM, d)) * uQ * uS + uT; }
vec3 clip(vec3 p){ p -= uC; return vec3(dot(p, uR) * uK.x, dot(p, uU) * uK.y, dot(p, uF) * uK.y * 0.14); }
`
const FACE_V = `#version 300 es
in vec3 a; in vec3 b; in float d;${LOCAL}
void main(){ vec3 c = clip(world(a, b, d)); gl_Position = vec4(c.xy, c.z + 0.0011, 1.0); }`
const FACE_F = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(0.0); }`
const LINE_V = `#version 300 es
in vec2 q; in vec3 a; in vec3 aB; in vec3 b; in vec3 bB; in vec2 d; in vec3 n0; in vec3 n1;
uniform vec2 uPx; uniform float uW; out float vX; out float vA;${LOCAL}
void main(){
  float r = loc(uO, 0.5 * (d.x + d.y));
  bool off = r <= 0.0;
  if (dot(n0, n0) > 0.1) off = off || dot(n0 / uS, uF) * dot(n1 / uS, uF) > 0.0; // a smooth edge is drawn only as the outline
  vec3 pa = clip(world(a, aB, d.x)), pb = clip(world(b, bB, d.y));
  pb = mix(pa, pb, r);
  vec2 dir = (pb.xy - pa.xy) / uPx; float l = length(dir); dir = l > 1e-5 ? dir / l : vec2(1.0, 0.0);
  float w = 0.5 * uW + 0.75;
  vec3 p = q.x < 0.5 ? pa : pb;
  p.xy += (vec2(-dir.y, dir.x) * q.y + dir * (q.x * 2.0 - 1.0) * 0.4) * w * uPx;
  vX = q.y * w; vA = min(1.0, r * 2.5);
  gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p, 1.0);
}`
const LINE_F = `#version 300 es
precision highp float; in float vX; in float vA; uniform vec3 uInk; uniform float uA, uW; out vec4 o;
void main(){ float k = clamp(0.5 * uW + 0.5 - abs(vX), 0.0, 1.0) * vA * uA; o = vec4(uInk * k, k); }`

const TRAVEL = 1.9 // seconds from one step to the next
const HOLD = 3.3 // seconds a step stays
const TURN = 40 // seconds for a full turn
const TILT = 0.5 // how far the view looks down (rad)
const START = -0.62 // the angle a drawing opens on

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const mix = (a, b, k) => a + (b - a) * k
const HIDDEN = { o: 0 }
const V0 = [0, 0, 0]
const V1 = [1, 1, 1]

function program(gl, vs, fs) {
  const p = gl.createProgram()
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t)
    gl.shaderSource(sh, s)
    gl.compileShader(sh)
    gl.attachShader(p, sh)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'form drawing: shader')
  const u = {}
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const n = gl.getActiveUniform(p, i).name
    u[n] = gl.getUniformLocation(p, n)
  }
  return { p, u, at: (n) => gl.getAttribLocation(p, n) }
}

export function createFormEngine(canvas, data) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' })
  if (!gl) return null
  const face = program(gl, FACE_V, FACE_F)
  const line = program(gl, LINE_V, LINE_F)
  const buf = (arr, target = gl.ARRAY_BUFFER) => {
    const b = gl.createBuffer()
    gl.bindBuffer(target, b)
    gl.bufferData(target, arr, gl.STATIC_DRAW)
    return b
  }
  const quad = buf(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]))
  const attr = (loc, size, stride, off, div) => {
    if (loc < 0) return
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4)
    if (div) gl.vertexAttribDivisor(loc, 1)
  }

  const parts = data.parts.map((p) => {
    const A = p.A
    const B = p.B || A
    const D = p.D
    const n = A.length / 3
    let vf = null
    let nf = 0
    if (p.F) {
      const v = new Float32Array(n * 7)
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) {
          v[i * 7 + k] = A[i * 3 + k]
          v[i * 7 + 3 + k] = B[i * 3 + k]
        }
        v[i * 7 + 6] = D ? D[i] / 100 : 0
      }
      vf = gl.createVertexArray()
      gl.bindVertexArray(vf)
      buf(v)
      attr(face.at('a'), 3, 7, 0)
      attr(face.at('b'), 3, 7, 3)
      attr(face.at('d'), 1, 7, 6)
      buf(new Uint32Array(p.F), gl.ELEMENT_ARRAY_BUFFER)
      nf = p.F.length
      gl.bindVertexArray(null)
    }
    const nl = p.L.length / 2
    const ns = p.S ? p.S.length / 2 : 0
    const v = new Float32Array((nl + ns) * 20)
    for (let i = 0; i < nl + ns; i++) {
      const src = i < nl ? p.L : p.S
      const j = i < nl ? i : i - nl
      const a = src[j * 2]
      const b = src[j * 2 + 1]
      const o = i * 20
      for (let k = 0; k < 3; k++) {
        v[o + k] = A[a * 3 + k]
        v[o + 3 + k] = B[a * 3 + k]
        v[o + 6 + k] = A[b * 3 + k]
        v[o + 9 + k] = B[b * 3 + k]
      }
      v[o + 12] = D ? D[a] / 100 : 0
      v[o + 13] = D ? D[b] / 100 : 0
      if (i >= nl) for (let k = 0; k < 6; k++) v[o + 14 + k] = p.N[j * 6 + k] / 100
    }
    const vl = gl.createVertexArray()
    gl.bindVertexArray(vl)
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    attr(line.at('q'), 2, 2, 0)
    buf(v)
    ;[['a', 3, 0], ['aB', 3, 3], ['b', 3, 6], ['bB', 3, 9], ['d', 2, 12], ['n0', 3, 14], ['n1', 3, 17]].forEach(([k, s, off]) => attr(line.at(k), s, 20, off, true))
    gl.bindVertexArray(null)
    return { name: p.n, w: p.w, a: p.a, vf, nf, vl, nl: nl + ns }
  })
  const steps = data.steps

  // the state of a part between step i and step j (k = 0 … 1)
  const T = [0, 0, 0]
  const S = [1, 1, 1]
  const state = (name, i, j, k) => {
    const a = steps[i].parts[name] || HIDDEN
    const b = steps[j].parts[name] || HIDDEN
    const e = ease(k)
    for (let c = 0; c < 3; c++) {
      T[c] = mix((a.t || V0)[c], (b.t || V0)[c], e)
      S[c] = mix((a.s || V1)[c], (b.s || V1)[c], e)
    }
    return { o: mix(a.o, b.o, k), m: mix(a.m || 0, b.m || 0, k) }
  }

  // one view: rect in device pixels (from the top-left), steps i → j at k, the angle, the ink
  function view(r, i, j, k, angle, ink, alpha, weight) {
    const { x, y, w, h } = r
    if (w < 2 || h < 2) return
    gl.viewport(x, canvas.height - y - h, w, h)
    gl.scissor(x, canvas.height - y - h, w, h)
    const va = steps[i].view
    const vb = steps[j].view
    const e = ease(k)
    const fit = (v) => Math.max(v[3], (v[4] * h) / w) // half the height seen; wide enough for the whole turn
    const half = mix(fit(va), fit(vb), e)
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    const ct = Math.cos(TILT)
    const st = Math.sin(TILT)
    const common = (pr) => {
      gl.useProgram(pr.p)
      gl.uniform3f(pr.u.uC, mix(va[0], vb[0], e), mix(va[1], vb[1], e), mix(va[2], vb[2], e))
      gl.uniform3f(pr.u.uR, ca, 0, -sa)
      gl.uniform3f(pr.u.uU, -sa * st, ct, -ca * st)
      gl.uniform3f(pr.u.uF, -sa * ct, -st, -ca * ct)
      gl.uniform2f(pr.u.uK, h / w / half, 1 / half)
      gl.uniform1f(pr.u.uQ, 1 / data.q)
    }
    const put = (pr, s) => {
      gl.uniform3fv(pr.u.uT, T)
      gl.uniform3fv(pr.u.uS, S)
      gl.uniform1f(pr.u.uM, s.m)
      if (pr.u.uO) gl.uniform1f(pr.u.uO, s.o)
    }
    // the faces: depth only
    common(face)
    gl.colorMask(false, false, false, false)
    gl.depthMask(true)
    for (const p of parts) {
      if (!p.vf) continue
      const s = state(p.name, i, j, k)
      if (s.o < 0.3) continue
      put(face, s)
      gl.bindVertexArray(p.vf)
      gl.drawElements(gl.TRIANGLES, p.nf, gl.UNSIGNED_INT, 0)
    }
    // the lines
    common(line)
    gl.colorMask(true, true, true, true)
    gl.depthMask(false)
    gl.uniform2f(line.u.uPx, 2 / w, 2 / h)
    gl.uniform3f(line.u.uInk, ink[0], ink[1], ink[2])
    for (const p of parts) {
      const s = state(p.name, i, j, k)
      if (s.o <= 0) continue
      put(line, s)
      gl.uniform1f(line.u.uW, weight * p.w)
      gl.uniform1f(line.u.uA, alpha * p.a)
      gl.bindVertexArray(p.vl)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.nl)
    }
  }

  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.enable(gl.SCISSOR_TEST)

  return {
    count: steps.length,
    // t: seconds in the current step; the first TRAVEL seconds bring it in from the one before
    draw({ stage, thumbs, from, to, t, angle, ink, dpr }) {
      gl.depthMask(true)
      gl.colorMask(true, true, true, true)
      gl.scissor(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      view(stage, from, to, Math.min(1, t / TRAVEL), angle, ink, 1, 1.15 * dpr)
      thumbs.forEach((r, i) => view(r, i, i, 1, angle, ink, i === to ? 1 : 0.42, 0.8 * dpr))
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

export const TIMING = { TRAVEL, HOLD, TURN, START }
