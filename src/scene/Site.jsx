import { useEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, ShaderMaterial,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { applyDusk, loadEarth } from './earth'
import { duskUniforms, shadows } from './world'

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT STANDS AROUND THE MALWIYA
//  The minaret never stood in an empty desert: it stands on the axis of the Great Mosque of Samarra (9th c.),
//  about 27 m outside its wall. What is left of the mosque is that wall: a baked-brick rectangle of about
//  239 × 156 m, some 10 m high and 2.6 m thick, held by half-round towers all the way round, with doors
//  between them. It is drawn here to those measures, in the same brick as the minaret. Then the ground it
//  stands on: dry scrub, and the birds that circle the top.
// ─────────────────────────────────────────────────────────────────────────────

const W = 156
const L = 239
const H = 10.5
const T = 2.65
const Z0 = -43.4 // the face of the wall toward the minaret: 27.25 m from the edge of its square base
// The minaret stands on the long axis of the mosque, opposite the qibla, with its square base parallel to the
// wall and its stairs on the side of the wall. In the model that side looks 18.8° off the scene's own axes, so
// the whole mosque is turned to it. (The same turn is written into the shaders: SITE in earth.js.)
const TURN = 2.8135
const CENTRE = 0.85
export const MOSQUE = { x: W / 2, z0: Z0, z1: Z0 - L }
const TILE = 0.33 // texture tiles per metre, as on the model

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function brickBox(w, h, d) {
  const g = new BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  const n = g.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const sx = Math.abs(n.getX(i)) > 0.5 ? d : w
    const sy = Math.abs(n.getY(i)) > 0.5 ? d : h
    uv.setXY(i, uv.getX(i) * sx * TILE, uv.getY(i) * sy * TILE)
  }
  return g
}
function tower(r, h) {
  const g = new CylinderGeometry(r, r * 1.05, h, 22, 1)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r * TILE, uv.getY(i) * h * TILE)
  g.translate(0, h / 2, 0)
  return g
}

function walls() {
  const parts = []
  const r = rng(7)
  // one side of the rectangle, along x, centred; `at` puts it in its place
  const side = (len, bays, doors, at) => {
    const step = len / bays
    for (let i = 0; i < bays; i++) {
      const c = -len / 2 + step * (i + 0.5)
      const h = H - r() * 0.35
      const door = doors.includes(i)
      const own = []
      if (door) {
        const dw = 2.8
        const dh = 5.6
        const w = (step - dw) / 2
        own.push(brickBox(w, h, T).translate(c - (dw + w) / 2, h / 2, 0), brickBox(w, h, T).translate(c + (dw + w) / 2, h / 2, 0))
        own.push(brickBox(dw, h - dh, T).translate(c, dh + (h - dh) / 2, 0))
      } else own.push(brickBox(step, h, T).translate(c, h / 2, 0))
      // the frieze: a row of sunken squares under the top, drawn as the raised frames between them
      for (let k = 0; k < 6; k++) own.push(brickBox(0.32, 1.9, 0.22).translate(c - step * 0.36 + (k * step * 0.72) / 5, h - 1.7, T / 2 + 0.1))
      own.push(brickBox(step, 0.3, 0.26).translate(c, h - 0.6, T / 2 + 0.1), brickBox(step, 0.3, 0.26).translate(c, h - 2.8, T / 2 + 0.1))
      if (i > 0) own.push(tower(1.85, H + 0.25).translate(-len / 2 + step * i, 0, T / 2 + 0.2))
      own.forEach((g) => {
        at(g)
        parts.push(g)
      })
    }
  }
  const cz = Z0 - L / 2
  // 44 half-round towers (one at each corner) and 16 doors: three toward the minaret, two in the qibla wall,
  // six on the east, five on the west
  side(W, 9, [1, 4, 7], (g) => g.translate(0, 0, Z0 - T / 2))
  side(W, 9, [3, 5], (g) => g.rotateY(Math.PI).translate(0, 0, Z0 - L + T / 2))
  side(L, 13, [2, 4, 6, 8, 10], (g) => g.rotateY(Math.PI / 2).translate(W / 2 - T / 2, 0, cz))
  side(L, 13, [1, 3, 5, 7, 9, 11], (g) => g.rotateY(-Math.PI / 2).translate(-W / 2 + T / 2, 0, cz))
  for (const x of [-1, 1]) for (const z of [Z0 - T / 2, Z0 - L + T / 2]) parts.push(tower(2.5, H + 0.35).translate(x * (W / 2 - T / 2), 0, z))
  // inside, the stumps of the piers that carried the roof, in rows, most of them gone
  for (let i = 0; i < 24; i++)
    for (let k = 0; k < 9; k++) {
      const x = -W / 2 + 12 + i * ((W - 24) / 23)
      const z = Z0 - L + 14 + k * 8.4
      if (r() < 0.42) continue
      const h = 0.25 + Math.pow(r(), 3) * 1.5
      parts.push(brickBox(1.7, h, 1.7).translate(x, h / 2, z))
    }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
}

// dry scrub: a tuft of thin blades
function tuft() {
  const p = []
  const c = []
  const r = rng(3)
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2
    const lean = 0.25 + r() * 0.75
    const h = 0.45 + r() * 0.55
    const w = 0.05 + r() * 0.05
    const x = Math.cos(a)
    const z = Math.sin(a)
    const o = r() * 0.18
    p.push(x * o - z * w, 0, z * o + x * w, x * o + z * w, 0, z * o - x * w, x * (o + lean * 0.8), h, z * (o + lean * 0.8))
    const k = 0.75 + r() * 0.4
    c.push(0.30 * k, 0.24 * k, 0.14 * k, 0.30 * k, 0.24 * k, 0.14 * k, 0.52 * k, 0.44 * k, 0.27 * k)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3))
  // blades share the light of the ground they grow from
  g.setAttribute('normal', new BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return g
}
function scrub() {
  const n = 1500
  const m = new InstancedMesh(tuft(), new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide }), n)
  const o = new Object3D()
  const r = rng(12)
  let i = 0
  while (i < n) {
    // it grows in patches, thicker away from the paths
    const a = r() * Math.PI * 2
    const d = 34 + Math.pow(r(), 1.5) * 560
    const px = Math.cos(a) * d
    const pz = Math.sin(a) * d
    const k = 1 + Math.floor(r() * 9)
    for (let j = 0; j < k && i < n; j++) {
      const x = px + (r() - 0.5) * 16
      const z = pz + (r() - 0.5) * 16
      if (Math.abs(x) < 7 && z < 0 && z > Z0) continue // the way from the mosque to the ramp
      if (Math.hypot(x, z) < 33) continue
      if (Math.abs(x) < W / 2 + 3 && z < Z0 + 3 && z > Z0 - L - 3 && r() < 0.8) continue
      o.position.set(x, 0, z)
      o.rotation.y = r() * 6.28
      const s = 0.35 + r() * 0.85
      o.scale.set(s, s * (0.7 + r() * 0.5), s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      i++
    }
  }
  m.frustumCulled = false
  m.receiveShadow = true
  return m
}

const birdVert = /* glsl */ `
attribute vec4 iB; uniform float uTime; varying float vA;
void main(){
  float s = iB.x; float w = 0.16 + 0.07 * s;
  float a = uTime * w + iB.y * 6.283;
  float r = 24.0 + 34.0 * iB.z + 5.0 * sin(uTime * 0.3 + s * 20.0);
  vec3 c = vec3(cos(a) * r, 40.0 + 26.0 * iB.w + 3.0 * sin(uTime * 0.5 + s * 30.0), sin(a) * r);
  vec2 f = vec2(-sin(a), cos(a));
  float glide = smoothstep(-0.2, 0.5, sin(uTime * 0.35 + s * 44.0));
  float flap = sin(uTime * (9.0 + 3.0 * s) + s * 60.0) * mix(0.15, 0.85, glide);
  float x = position.x; // along the wing
  vec3 q = vec3(0.0, abs(x) * flap * 0.7, 0.0);
  q.xz += f * position.z + vec2(-f.y, f.x) * x * (1.0 - 0.25 * abs(flap));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + q * 0.95, 1.0);
}`
function birds(ink) {
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0.28, 0, 0, -0.2, 0.75, 0, -0.12, 0, 0, 0.28, -0.75, 0, -0.12, 0, 0, -0.2]), 3))
  const r = rng(40)
  const b = new Float32Array(34 * 4).map(() => r())
  g.setAttribute('iB', new InstancedBufferAttribute(b, 4))
  g.instanceCount = 34
  const m = new Mesh(g, new ShaderMaterial({ vertexShader: birdVert, fragmentShader: `uniform vec3 uInk; void main(){ gl_FragColor = vec4(uInk, 1.0); #include <colorspace_fragment>\n }`.replace(' #include', '\n#include'), uniforms: { uTime: duskUniforms.uTime, uInk: ink }, side: DoubleSide }))
  m.frustumCulled = false
  return m
}

export const birdInk = { value: new Color('#2a231a') }

export default function Site() {
  const gl = useThree((s) => s.gl)
  const [wall, setWall] = useState(null)
  const rest = useMemo(() => {
    const g = new Group()
    g.add(scrub(), birds(birdInk))
    return g
  }, [])
  useEffect(() => {
    let dead = false
    loadEarth(Math.min(16, gl.capabilities.getMaxAnisotropy())).then((e) => {
      if (dead) return
      const mat = new MeshStandardMaterial({ map: e.brick.map, bumpMap: e.brick.bumpMap, bumpScale: e.brick.bumpScale, roughness: 0.95 })
      applyDusk(mat, e.brick.soft)
      const m = new Mesh(walls(), mat)
      m.castShadow = m.receiveShadow = true
      setWall(m)
      setTimeout(() => (shadows.dirty = true), 80)
    })
    return () => {
      dead = true
    }
  }, [gl])
  return (
    <group rotation-y={TURN} position-z={CENTRE}>
      <primitive object={rest} />
      {wall && <primitive object={wall} />}
    </group>
  )
}
