import { Suspense, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// The white models that stand on the tables. Each one is a maquette in the architect's sense: matt white
// card, no colour, no glass — only the mass, the light and the shadow. All of them fit a disc about 0.9 m
// across, and sit on y = 0. Three are drawn here from the projects' own ideas; the podium and the stadium
// are the real models, turned white.

export const WHITE = new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.74, metalness: 0, side: THREE.DoubleSide })
const WHITE_SOFT = new THREE.MeshStandardMaterial({ color: '#dcdcd8', roughness: 0.8, metalness: 0 })

function Box({ p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], mat = WHITE }) {
  return (
    <mesh position={p} rotation={r} material={mat} castShadow receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  )
}

// a hollow square, the wall of a courtyard: four boxes
function Court({ p, size = 0.34, wall = 0.04, h = 0.1 }) {
  const o = size / 2 - wall / 2
  return (
    <group position={p}>
      <Box p={[0, h / 2, -o]} s={[size, h, wall]} />
      <Box p={[0, h / 2, o]} s={[size, h, wall]} />
      <Box p={[-o, h / 2, 0]} s={[wall, h, size - wall * 2]} />
      <Box p={[o, h / 2, 0]} s={[wall, h, size - wall * 2]} />
    </group>
  )
}

// ── Four Gates: four open plazas around a pyramid, the shrine (dome and minarets) at the head ─────────────
export function FourGates() {
  const q = 0.25
  return (
    <group scale={0.88}>
      <Box p={[0, 0.01, 0.02]} s={[1.0, 0.02, 1.0]} mat={WHITE_SOFT} />
      <Court p={[-q, 0.02, 0.0 - 0.02]} size={0.4} wall={0.045} h={0.14} />
      <Court p={[q, 0.02, -0.02]} size={0.4} wall={0.045} h={0.1} />
      <Court p={[-q, 0.02, 0.4]} size={0.4} wall={0.045} h={0.2} />
      <Court p={[q, 0.02, 0.4]} size={0.4} wall={0.045} h={0.08} />
      {/* the pyramid, the landmark all four plazas look at */}
      <mesh position={[0, 0.02 + 0.2, 0.19]} rotation={[0, Math.PI / 4, 0]} material={WHITE} castShadow receiveShadow>
        <coneGeometry args={[0.2, 0.4, 4]} />
      </mesh>
      {/* the shrine at the head of the site */}
      <Box p={[0, 0.02 + 0.045, -0.43]} s={[0.22, 0.09, 0.14]} />
      <mesh position={[0, 0.02 + 0.09, -0.43]} material={WHITE} castShadow>
        <sphereGeometry args={[0.075, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {[-0.17, 0.17].map((x) => (
        <group key={x} position={[x, 0.02, -0.43]}>
          <mesh position={[0, 0.15, 0]} material={WHITE} castShadow>
            <cylinderGeometry args={[0.012, 0.016, 0.3, 14]} />
          </mesh>
          <mesh position={[0, 0.315, 0]} material={WHITE} castShadow>
            <coneGeometry args={[0.02, 0.05, 14]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ── The Promethean Port: a podium by the water, a row of sails, a folded roof over a court, a stair ────────
function Sail({ x, z, w, h, rot }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(w, 0)
    s.quadraticCurveTo(w * 0.55, h * 0.5, w * 0.05, h)
    s.lineTo(0, 0)
    return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false })
  }, [w, h])
  return <mesh geometry={geo} material={WHITE} position={[x, 0.07, z]} rotation={[0, rot, 0]} castShadow receiveShadow />
}
function Folded({ p, w = 0.46, d = 0.36 }) {
  const geo = useMemo(() => {
    const n = 5
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    for (let i = 0; i < n; i++) {
      s.lineTo((i + 0.5) * (w / n), 0.06)
      s.lineTo((i + 1) * (w / n), 0)
    }
    s.lineTo(w, -0.012)
    s.lineTo(0, -0.012)
    s.lineTo(0, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false })
    g.translate(-w / 2, 0, -d / 2)
    return g
  }, [w, d])
  return <mesh geometry={geo} material={WHITE} position={p} castShadow receiveShadow />
}
export function PrometheanPort() {
  return (
    <group scale={0.88}>
      <Box p={[0, 0.01, 0]} s={[1.0, 0.02, 0.84]} mat={WHITE_SOFT} />
      <Box p={[-0.05, 0.05, -0.02]} s={[0.7, 0.06, 0.36]} />
      {[
        [-0.4, 0.2, 0.2, 0.22],
        [-0.24, 0.2, 0.22, 0.3],
        [-0.07, 0.2, 0.24, 0.37],
        [0.11, 0.2, 0.2, 0.29],
        [0.27, 0.2, 0.17, 0.21],
      ].map(([x, z, w, h], i) => (
        <Sail key={i} x={x} z={-z + 0.12} w={w} h={h} rot={0.18} />
      ))}
      {/* the court under the folded roof, on slim columns */}
      <Folded p={[0.26, 0.22, 0.24]} />
      {[
        [0.06, 0.1],
        [0.46, 0.1],
        [0.06, 0.38],
        [0.46, 0.38],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x - 0.01, 0.12, z - 0.0]} material={WHITE} castShadow>
          <cylinderGeometry args={[0.008, 0.008, 0.2, 10]} />
        </mesh>
      ))}
      {/* the arrival stair, stepping down to the water */}
      {Array.from({ length: 6 }, (_, i) => (
        <Box key={i} p={[-0.25, 0.02 + 0.012 * (6 - i), 0.23 + i * 0.045]} s={[0.36, 0.024 * (6 - i), 0.045]} />
      ))}
    </group>
  )
}

// ── a stand-in for anything without a model yet: a clean block with a courtyard cut into it ───────────────
export function Massing() {
  return (
    <group>
      <Box p={[0, 0.01, 0]} s={[0.9, 0.02, 0.9]} mat={WHITE_SOFT} />
      <Court p={[0, 0.02, 0]} size={0.6} wall={0.12} h={0.18} />
    </group>
  )
}

// ── the stadium: a bowl and a faceted roof, drawn while the real model loads ──────────────────────────────
function StadiumDraft() {
  const geo = useMemo(() => {
    const pts = [
      [0.0, 0.0],
      [0.5, 0.0],
      [0.5, 0.05],
      [0.42, 0.11],
      [0.34, 0.16],
      [0.3, 0.17],
      [0.3, 0.0],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 40)
  }, [])
  return (
    <group scale={[1, 1, 0.82]}>
      <mesh geometry={geo} position={[0, 0.02, 0]} material={WHITE} castShadow receiveShadow />
      <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} material={WHITE} castShadow>
        <ringGeometry args={[0.31, 0.5, 40, 1]} />
      </mesh>
    </group>
  )
}

// ── the real models, white ────────────────────────────────────────────────────────────────────────────────
const BASE = import.meta.env.BASE_URL
function useModelUrl(key) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let dead = false
    if (!__SINGLE__) {
      setUrl(key === 'stadium' ? `${BASE}assets/stadium/stadium.glb` : `${BASE}assets/products/graduation-podium.glb`)
    } else if (key === 'stadium') {
      import('../stadium/singleStadium.js').then((m) => !dead && setUrl(m.glbUrl))
    } else {
      import('../../ui/singleProduct.js').then((m) => !dead && setUrl(m.models['graduation-podium']))
    }
    return () => {
      dead = true
    }
  }, [key])
  return url
}

// the parts of the stadium that make the building (the rest of the file is ground, water and planting)
const STADIUM_PARTS = ['bowl', 'doors']

function WhiteGLB({ url, parts, fit = 0.95, crease = Math.PI / 5, flip = false }) {
  const { scene } = useGLTF(url, false)
  const root = useMemo(() => {
    const g = new THREE.Group()
    scene.traverse((o) => {
      if (!o.isMesh) return
      if (parts && !parts.includes(o.name)) return
      let geo = o.geometry.clone()
      geo.deleteAttribute('color')
      if (!geo.attributes.normal) geo = toCreasedNormals(geo, crease)
      const m = new THREE.Mesh(geo, WHITE)
      m.castShadow = m.receiveShadow = true
      m.matrixAutoUpdate = false
      o.updateWorldMatrix(true, false)
      m.matrix.copy(o.matrixWorld)
      g.add(m)
    })
    // normalise: centre it, stand it on the plate, and fit it into the disc
    const box = new THREE.Box3().setFromObject(g)
    const size = box.getSize(new THREE.Vector3())
    const k = fit / Math.max(size.x, size.z)
    const wrap = new THREE.Group()
    g.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
    wrap.add(g)
    wrap.scale.setScalar(k)
    if (flip) wrap.rotation.y = Math.PI
    return wrap
  }, [scene, parts, fit, crease, flip])
  return <primitive object={root} />
}

function Podium() {
  const url = useModelUrl('podium')
  if (!url) return null
  return (
    <Suspense fallback={null}>
      <group rotation={[0, 0, 0]}>
        <WhiteGLB url={url} fit={0.8} />
      </group>
    </Suspense>
  )
}
function Stadium({ ready }) {
  const url = useModelUrl('stadium')
  if (!url || !ready) return <StadiumDraft />
  return (
    <Suspense fallback={<StadiumDraft />}>
      <WhiteGLB url={url} parts={STADIUM_PARTS} fit={0.98} crease={Math.PI / 4} />
    </Suspense>
  )
}

export const MAQUETTES = {
  'al-rafidain-stadium': Stadium,
  'four-gates': FourGates,
  'promethean-port': PrometheanPort,
  'graduation-podium': Podium,
}
export const modelFor = (slug) => MAQUETTES[slug] || Massing
