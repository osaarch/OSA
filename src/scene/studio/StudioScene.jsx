import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { blobTexture, markTexture, plateTexture, printTexture, steelFloor, steelPanel } from './textures'
import { modelFor } from './maquettes'

// WORKS — the studio. A long room of black steel that the visitor walks through. Each project has its own
// black table: on it the white model of the building turning slowly, a few books, rolled drawings and the
// project's pictures as grey prints; above it, a steel plate with its name. Walk with W A S D or the arrows,
// look by dragging, or tap the floor; click a table and you stand in front of it, click it again to enter
// the project. Everything is read from src/content.js (the categories and their projects).

// ── the room (metres; x to the right, z toward the visitor, the entrance at z = +14) ────────────────────────
const HALL = { x: 7, front: 14, back: -16, h: 4.8 }
const EYE = 1.65
const TABLE = { w: 2.6, d: 1.3, top: 0.9, side: 3.3 }
const STAND = 1.7 // how far in front of a table the visitor stands to look at it
const TRAIL = { x: 6.25, front: 13, back: -14.6 }

// where every table goes: along the room, alternating sides, a little more air between one category and the next
export function layoutTables(categories, portrait = false) {
  const stand = portrait ? 3.1 : STAND
  const out = []
  let z = 6
  let side = -1
  categories.forEach((c, ci) => {
    if (ci > 0) z -= 1.5
    c.items.forEach((it) => {
      const x = side * TABLE.side
      out.push({
        ...it,
        cat: c.slug,
        catTitle: c.title,
        kind: c.kind,
        x,
        z,
        side,
        rot: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        // where the visitor stands, and the way they face
        stand: { x: x - side * stand, z, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch: portrait ? -0.3 : -0.24 },
      })
      z -= 5.2
      side = -side
    })
  })
  return out
}

// ── materials (made once) ─────────────────────────────────────────────────────────────────────────────────
const M = {
  top: new THREE.MeshPhysicalMaterial({ color: '#0a0a0b', roughness: 0.3, metalness: 0.2, clearcoat: 0.65, clearcoatRoughness: 0.3 }),
  steel: new THREE.MeshStandardMaterial({ color: '#8a8d91', roughness: 0.3, metalness: 1 }),
  dark: new THREE.MeshStandardMaterial({ color: '#232427', roughness: 0.42, metalness: 0.9 }),
  black: new THREE.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.55, metalness: 0.05 }),
  paper: new THREE.MeshStandardMaterial({ color: '#e9e8e4', roughness: 0.92, metalness: 0 }),
  plate: new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.4, metalness: 0.85 }),
  strip: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
}

const Box = ({ p = [0, 0, 0], s, mat, r = [0, 0, 0], shadow = true }) => (
  <mesh position={p} rotation={r} material={mat} castShadow={shadow} receiveShadow>
    <boxGeometry args={s} />
  </mesh>
)

// ── the room ──────────────────────────────────────────────────────────────────────────────────────────────
function Wall({ w, h, position, rotation, seed }) {
  const map = useMemo(() => {
    const t = steelPanel({ seed }).clone()
    t.needsUpdate = true
    t.repeat.set(Math.round(w / 1.6), Math.round(h / 2.4))
    return t
  }, [w, h, seed])
  return (
    <mesh position={position} rotation={rotation} receiveShadow>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={map} color="#ffffff" metalness={0.6} roughness={0.5} envMapIntensity={0.6} />
    </mesh>
  )
}

function Floor({ lite }) {
  const map = useMemo(() => {
    const t = steelFloor().clone()
    t.needsUpdate = true
    t.repeat.set(HALL.x * 2 / 1.5, (HALL.front - HALL.back) / 1.5)
    return t
  }, [])
  const len = HALL.front - HALL.back
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (HALL.front + HALL.back) / 2]} receiveShadow>
      <planeGeometry args={[HALL.x * 2, len]} />
      {lite ? (
        <meshStandardMaterial map={map} color="#ffffff" metalness={0.9} roughness={0.34} envMapIntensity={0.9} />
      ) : (
        <MeshReflectorMaterial
          map={map}
          color="#9a9a9a"
          metalness={0.85}
          roughness={0.5}
          blur={[260, 80]}
          mixBlur={1.4}
          mixStrength={1.1}
          mixContrast={1}
          resolution={512}
          mirror={0.5}
          depthScale={0}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.2}
          envMapIntensity={0.7}
        />
      )}
    </mesh>
  )
}

function Ceiling() {
  const len = HALL.front - HALL.back
  const mid = (HALL.front + HALL.back) / 2
  const beams = []
  for (let z = HALL.front - 2; z > HALL.back; z -= 4) beams.push(z)
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, HALL.h, mid]}>
        <planeGeometry args={[HALL.x * 2, len]} />
        <meshStandardMaterial color="#060607" roughness={0.9} metalness={0.3} />
      </mesh>
      {beams.map((z) => (
        <Box key={z} p={[0, HALL.h - 0.14, z]} s={[HALL.x * 2, 0.28, 0.22]} mat={M.dark} shadow={false} />
      ))}
      {[-5.8, 0, 5.8].map((x) => (
        <mesh key={x} position={[x, HALL.h - 0.02, mid]} rotation={[Math.PI / 2, 0, 0]} material={M.strip}>
          <planeGeometry args={[0.14, len - 1]} />
        </mesh>
      ))}
    </group>
  )
}

function Hall({ lite }) {
  const len = HALL.front - HALL.back
  const mid = (HALL.front + HALL.back) / 2
  return (
    <group>
      <Floor lite={lite} />
      <Ceiling />
      <Wall w={len} h={HALL.h} position={[-HALL.x, HALL.h / 2, mid]} rotation={[0, Math.PI / 2, 0]} seed={4} />
      <Wall w={len} h={HALL.h} position={[HALL.x, HALL.h / 2, mid]} rotation={[0, -Math.PI / 2, 0]} seed={5} />
      <Wall w={HALL.x * 2} h={HALL.h} position={[0, HALL.h / 2, HALL.back]} rotation={[0, 0, 0]} seed={6} />
      <Wall w={HALL.x * 2} h={HALL.h} position={[0, HALL.h / 2, HALL.front]} rotation={[0, Math.PI, 0]} seed={7} />
      {/* a steel skirting along the foot of the long walls */}
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * (HALL.x - 0.03), 0.09, mid]} s={[0.06, 0.18, len]} mat={M.steel} shadow={false} />
      ))}
    </group>
  )
}

// the OSA mark on the back wall
function Mark() {
  const [t, setT] = useState(null)
  useEffect(() => {
    let dead = false
    markTexture().then((x) => !dead && setT(x))
    return () => {
      dead = true
    }
  }, [])
  if (!t) return null
  return (
    <mesh position={[0, 2.35, HALL.back + 0.03]}>
      <planeGeometry args={[6.4, 3.2]} />
      <meshBasicMaterial map={t} transparent opacity={0.92} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

// ── what is on a table ────────────────────────────────────────────────────────────────────────────────────
// a hardcover book lying flat: two black boards, a spine, and the pages between them
function Book({ p, s: [w, h, d], yaw = 0, label = true }) {
  return (
    <group position={p} rotation={[0, yaw, 0]}>
      <Box p={[-0.002, 0, 0]} s={[w - 0.02, h - 0.016, d - 0.012]} mat={M.paper} />
      <Box p={[0, -h / 2 + 0.004, 0]} s={[w, 0.008, d]} mat={M.black} />
      <Box p={[0, h / 2 - 0.004, 0]} s={[w, 0.008, d]} mat={M.black} />
      <Box p={[-w / 2 + 0.005, 0, 0]} s={[0.01, h, d]} mat={M.black} />
      {label && <Box p={[0.02, h / 2 + 0.0006, 0.0]} s={[w * 0.5, 0.0012, 0.008]} mat={M.paper} shadow={false} />}
    </group>
  )
}

// a print: paper with the project's picture on it, in grey
function Sheet({ url, p, yaw, w = 0.44, lift = 0 }) {
  const [pr, setPr] = useState(null)
  useEffect(() => {
    let dead = false
    printTexture(url).then((x) => !dead && x && setPr(x))
    return () => {
      dead = true
    }
  }, [url])
  const aspect = pr?.aspect || 1.5
  const h = w / aspect
  return (
    <group position={p} rotation={[0, yaw, 0]}>
      <Box p={[0, 0.0015 + lift, 0]} s={[w + 0.03, 0.003, h + 0.03]} mat={M.paper} shadow={false} />
      {pr && (
        <mesh position={[0, 0.0033 + lift, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial map={pr.texture} roughness={0.85} metalness={0} />
        </mesh>
      )}
    </group>
  )
}

function Roll({ p, yaw }) {
  return (
    <group position={p} rotation={[0, yaw, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} material={M.paper} castShadow receiveShadow>
        <cylinderGeometry args={[0.032, 0.032, 0.72, 20]} />
      </mesh>
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={M.black}>
          <cylinderGeometry args={[0.0335, 0.0335, 0.012, 20]} />
        </mesh>
      ))}
    </group>
  )
}

// the table itself: a black top on a steel frame
function TableBody() {
  const T = TABLE
  const lx = T.w / 2 - 0.13
  const lz = T.d / 2 - 0.12
  return (
    <group>
      <Box p={[0, T.top - 0.025, 0]} s={[T.w, 0.05, T.d]} mat={M.top} />
      <Box p={[0, T.top - 0.055, 0]} s={[T.w - 0.04, 0.012, T.d - 0.04]} mat={M.steel} shadow={false} />
      {[
        [-lx, -lz],
        [lx, -lz],
        [-lx, lz],
        [lx, lz],
      ].map(([x, z], i) => (
        <Box key={i} p={[x, (T.top - 0.06) / 2, z]} s={[0.06, T.top - 0.06, 0.06]} mat={M.steel} />
      ))}
      <Box p={[0, T.top - 0.1, -lz]} s={[lx * 2, 0.05, 0.04]} mat={M.dark} />
      <Box p={[0, T.top - 0.1, lz]} s={[lx * 2, 0.05, 0.04]} mat={M.dark} />
      {[-lx, lx].map((x) => (
        <Box key={x} p={[x, 0.22, 0]} s={[0.04, 0.04, lz * 2]} mat={M.dark} />
      ))}
    </group>
  )
}

// the white model on its turntable; it rises out of the plate when the lights come on
function Maquette({ slug, ready, delay }) {
  const Model = modelFor(slug)
  const grow = useRef()
  const spin = useRef()
  useFrame(({ clock }, dt) => {
    if (!grow.current) return
    const t = Math.max(0, clock.elapsedTime - delay)
    const k = 1 - Math.pow(1 - Math.min(1, t / 1.6), 3)
    grow.current.scale.set(1, Math.max(0.001, k), 1)
    if (spin.current) spin.current.rotation.y += dt * 0.16
  })
  return (
    <group position={[-0.5, TABLE.top, 0.0]}>
      <mesh position={[0, 0.02, 0]} material={M.black} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.62, 0.04, 64]} />
      </mesh>
      <mesh position={[0, 0.042, 0]} material={M.steel}>
        <cylinderGeometry args={[0.615, 0.615, 0.004, 64]} />
      </mesh>
      <group position={[0, 0.044, 0]} ref={grow}>
        <group ref={spin}>
          <Model ready={ready} />
        </group>
      </group>
    </group>
  )
}

// the steel plate that hangs over a table, and says what it is
function Sign({ item, ar, dim }) {
  const [t, setT] = useState(null)
  useEffect(() => {
    let dead = false
    plateTexture({ small: item.catTitle, big: item.title, ar }).then((x) => !dead && setT(x))
    return () => {
      dead = true
    }
  }, [item.catTitle, item.title, ar])
  const mat = useRef()
  useFrame((_, dt) => {
    if (!mat.current) return
    const k = dim.current
    mat.current.color.setScalar(THREE.MathUtils.lerp(mat.current.color.r, k, Math.min(1, dt * 5)))
  })
  const W = 1.6
  const H = W * (300 / 1400)
  return (
    <group position={[0, 3.2 - TABLE.top, 0]}>
      <Box p={[0, 0, 0]} s={[W + 0.06, H + 0.06, 0.03]} mat={M.plate} />
      {t && (
        <mesh position={[0, 0, 0.0165]}>
          <planeGeometry args={[W, H]} />
          <meshBasicMaterial ref={mat} map={t} toneMapped={false} color="#888888" />
        </mesh>
      )}
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, H / 4 + (HALL.h - 3.2) / 2, 0]} material={M.steel}>
          <cylinderGeometry args={[0.006, 0.006, HALL.h - 3.2 - H / 2, 8]} />
        </mesh>
      ))}
    </group>
  )
}

function Table({ item, gallery, ready, index, hot, near, onOver, onOut, onPick, ar }) {
  const { gl } = useThree()
  const light = useRef()
  const dim = useRef(0.55)
  const target = useMemo(() => new THREE.Object3D(), [])
  const prints = useMemo(() => {
    const urls = [item.cover, ...gallery.map((g) => g.src)].filter(Boolean)
    return [...new Set(urls)].slice(0, 3)
  }, [item.cover, gallery])
  const blob = useMemo(() => blobTexture(), [])
  const delay = 0.9 + index * 0.35

  useFrame((_, dt) => {
    const on = hot || near
    dim.current = THREE.MathUtils.lerp(dim.current, on ? 1 : 0.62, Math.min(1, dt * 4))
    if (light.current) light.current.intensity = THREE.MathUtils.lerp(light.current.intensity, on ? 70 : 38, Math.min(1, dt * 3))
  })

  return (
    <group
      position={[item.x, 0, item.z]}
      rotation={[0, item.rot, 0]}
      onPointerOver={(e) => {
        e.stopPropagation()
        onOver(item.slug)
        gl.domElement.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        onOut(item.slug)
        gl.domElement.style.cursor = ''
      }}
      onClick={(e) => {
        if (e.delta > 6) return
        e.stopPropagation()
        onPick(item)
      }}
    >
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} raycast={() => null}>
        <planeGeometry args={[4.2, 2.8]} />
        <meshBasicMaterial map={blob} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <TableBody />
      <Maquette slug={item.slug} ready={ready} delay={delay} />
      {/* books, prints and a roll: the paperwork of the project */}
      <group position={[0, TABLE.top, 0]}>
        <Book p={[0.78, 0.022, -0.3]} s={[0.36, 0.044, 0.48]} yaw={0.12} />
        <Book p={[0.78, 0.062, -0.3]} s={[0.33, 0.036, 0.45]} yaw={-0.09} />
        <Book p={[0.8, 0.095, -0.3]} s={[0.3, 0.03, 0.42]} yaw={0.2} />
        {prints[0] && <Sheet url={prints[0]} p={[0.62, 0.0, 0.3]} yaw={-0.22} w={0.5} />}
        {prints[1] && <Sheet url={prints[1]} p={[0.2, 0.0, 0.43]} yaw={0.3} w={0.34} lift={0.003} />}
        {prints[2] && <Sheet url={prints[2]} p={[1.0, 0.0, 0.08]} yaw={0.5} w={0.3} lift={0.003} />}
        <Roll p={[0.45, 0.034, -0.47]} yaw={0.08} />
      </group>
      <group position={[0, TABLE.top, 0]}>
        <Sign item={item} ar={ar} dim={dim} />
      </group>
      <primitive object={target} position={[-0.2, TABLE.top, 0]} />
      <spotLight
        ref={light}
        position={[0.4, 3.5, 0.5]}
        target={target}
        angle={0.62}
        penumbra={0.85}
        intensity={38}
        distance={9}
        decay={1.6}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0006}
        shadow-radius={4}
      />
    </group>
  )
}

// ── the visitor: eyes at 1.65 m, walking, looking, or being taken to a table ────────────────────────────────
function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

function Walker({ tables, api, onNear, onTouch }) {
  const { camera, gl, size } = useThree()
  const s = useRef({ x: 0, z: 13.2, yaw: 0, pitch: 0, goal: null, keys: {}, nearSlug: null, ring: 0, interacted: false })
  const ring = useRef()
  const dragged = useRef(false)

  const cancelGoal = useCallback(() => {
    s.current.goal = null
  }, [])
  const touched = useCallback(() => {
    if (!s.current.interacted) {
      s.current.interacted = true
      onTouch?.()
    }
  }, [onTouch])

  // what the page can ask of the visitor
  useEffect(() => {
    api.current = Object.assign(api.current || {}, {
      walkTo: (slug) => {
        const t = tables.find((q) => q.slug === slug)
        if (!t) return
        s.current.goal = { x: t.stand.x, z: t.stand.z, yaw: t.stand.yaw, pitch: t.stand.pitch, mark: false }
        touched()
      },
      walkToPoint: (x, z) => {
        s.current.goal = { x, z, yaw: null, pitch: null, mark: true }
        s.current.ring = 1
        if (ring.current) ring.current.position.set(x, 0.012, z)
        touched()
      },
      near: () => s.current.nearSlug,
      pose: () => ({ x: s.current.x, z: s.current.z, yaw: s.current.yaw, pitch: s.current.pitch, walking: !!s.current.goal }),
      stop: cancelGoal,
      // put the visitor somewhere at once (used by tests and by a link that names a table)
      place: (x, z, yaw = 0, pitch = 0) => {
        Object.assign(s.current, { x, z, yaw, pitch, goal: null })
      },
    })
    if (typeof window !== 'undefined') window.__studio = api.current
  }, [api, tables, cancelGoal, touched])

  // the walk in from the door
  useEffect(() => {
    s.current.goal = { x: 0, z: 11.8, yaw: 0, pitch: -0.03, mark: false, slow: true }
  }, [])

  // keys, drag, wheel
  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none'
    const map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'sl', KeyD: 'sr', ArrowLeft: 'tl', ArrowRight: 'tr', ShiftLeft: 'run', ShiftRight: 'run' }
    const down = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = map[e.code]
      if (k) {
        s.current.keys[k] = true
        if (k !== 'run') cancelGoal()
        touched()
        if (e.code.startsWith('Arrow')) e.preventDefault()
      }
      if ((e.code === 'Enter' || e.code === 'KeyE') && s.current.nearSlug && e.target === document.body) {
        const t = tables.find((q) => q.slug === s.current.nearSlug)
        if (t) api.current?.open?.(t)
      }
    }
    const up = (e) => {
      const k = map[e.code]
      if (k) s.current.keys[k] = false
    }
    const blur = () => (s.current.keys = {})
    let drag = null
    const pd = (e) => {
      if (e.button !== undefined && e.button !== 0) return
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 }
      dragged.current = false
    }
    const pm = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      drag.moved += Math.abs(dx) + Math.abs(dy)
      if (drag.moved > 6) {
        dragged.current = true
        const k = 0.0034
        s.current.yaw += dx * k
        s.current.pitch = THREE.MathUtils.clamp(s.current.pitch + dy * k, -0.7, 0.7)
        if (s.current.goal) {
          s.current.goal.yaw = null
          s.current.goal.pitch = null
        }
        touched()
      }
    }
    const pu = (e) => {
      if (drag && e.pointerId === drag.id) drag = null
    }
    const wheel = (e) => {
      const st = s.current
      const d = -e.deltaY * 0.004
      const fx = -Math.sin(st.yaw)
      const fz = -Math.cos(st.yaw)
      st.x += fx * d
      st.z += fz * d
      cancelGoal()
      touched()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    el.addEventListener('pointerdown', pd)
    window.addEventListener('pointermove', pm)
    window.addEventListener('pointerup', pu)
    window.addEventListener('pointercancel', pu)
    el.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      el.removeEventListener('pointerdown', pd)
      window.removeEventListener('pointermove', pm)
      window.removeEventListener('pointerup', pu)
      window.removeEventListener('pointercancel', pu)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl, tables, cancelGoal, touched, api])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = s.current
    const k = st.keys
    // turning with the arrows
    st.yaw += ((k.tl ? 1 : 0) - (k.tr ? 1 : 0)) * 1.7 * dt
    // walking with the keys
    const f = (k.f ? 1 : 0) - (k.b ? 1 : 0)
    const sd = (k.sr ? 1 : 0) - (k.sl ? 1 : 0)
    let mx = 0
    let mz = 0
    if (f || sd) {
      const sp = (k.run ? 4.2 : 2.3) * dt
      mx = -Math.sin(st.yaw) * f * sp + Math.cos(st.yaw) * sd * sp
      mz = -Math.cos(st.yaw) * f * sp - Math.sin(st.yaw) * sd * sp
    } else if (st.goal) {
      const g = st.goal
      const dx = g.x - st.x
      const dz = g.z - st.z
      const dist = Math.hypot(dx, dz)
      if (dist < 0.04) {
        st.goal = null
      } else {
        const speed = Math.min(g.slow ? 1.3 : 3.0, 0.6 + dist * 1.5)
        const step = Math.min(dist, speed * dt)
        mx = (dx / dist) * step
        mz = (dz / dist) * step
        const wantYaw = g.yaw != null ? g.yaw : dist > 0.5 ? Math.atan2(-dx, -dz) : st.yaw
        st.yaw += angleDelta(st.yaw, wantYaw) * Math.min(1, dt * (g.yaw != null ? 2.6 : 3.2))
        const wantPitch = g.pitch != null ? g.pitch : 0
        st.pitch += (wantPitch - st.pitch) * Math.min(1, dt * 2.2)
      }
    }
    st.x += mx
    st.z += mz
    // the room's walls and the tables
    st.x = THREE.MathUtils.clamp(st.x, -TRAIL.x, TRAIL.x)
    st.z = THREE.MathUtils.clamp(st.z, TRAIL.back, TRAIL.front)
    for (const t of tables) {
      const hx = TABLE.d / 2 + 0.42
      const hz = TABLE.w / 2 + 0.42
      const dx = st.x - t.x
      const dz = st.z - t.z
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) st.x = t.x + Math.sign(dx || 1) * hx
        else st.z = t.z + Math.sign(dz || 1) * hz
      }
    }
    camera.position.set(st.x, EYE, st.z)
    camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ')
    const aspect = size.width / size.height
    const fov = aspect < 1 ? 74 : 62
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // the nearest table
    let best = null
    let bd = tables[0] && Math.abs(tables[0].stand.x - tables[0].x) > 2 ? 3.8 : 3.3
    for (const t of tables) {
      const d = Math.hypot(t.x - st.x, t.z - st.z)
      if (d < bd) {
        bd = d
        best = t.slug
      }
    }
    if (best !== st.nearSlug) {
      st.nearSlug = best
      onNear(best)
    }
    // the ring that marks where a tap sent the visitor
    if (ring.current) {
      const goal = st.goal && st.goal.mark
      st.ring = THREE.MathUtils.lerp(st.ring, goal ? 1 : 0, Math.min(1, dt * (goal ? 6 : 3)))
      ring.current.visible = st.ring > 0.02
      ring.current.material.opacity = st.ring * 0.7
      ring.current.scale.setScalar(1 + (1 - st.ring) * 0.8)
    }
  })

  return (
    <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.16, 0.2, 40]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

// ── lights: a faint wash for the room; each table has its own spot ───────────────────────────────────────────
function Rig() {
  return (
    <>
      <ambientLight intensity={0.55} color="#d8dde6" />
      <hemisphereLight args={['#d4d9e2', '#15161a', 0.9]} />
      {[11, 4, -3, -10].map((z) => (
        <pointLight key={z} position={[0, HALL.h - 0.5, z]} intensity={30} distance={16} decay={1.5} color="#e6ebf5" />
      ))}
    </>
  )
}

function Env() {
  return (
    <Environment resolution={256}>
      <color attach="background" args={['#000000']} />
      {[-5.8, 0, 5.8].map((x) => (
        <Lightformer key={x} form="rect" intensity={2.4} position={[x, 5, 0]} rotation-x={Math.PI / 2} scale={[0.5, 30, 1]} />
      ))}
      <Lightformer form="rect" intensity={0.8} position={[0, 2, 12]} scale={[12, 4, 1]} />
      <Lightformer form="rect" intensity={0.5} position={[-8, 2, 0]} rotation-y={Math.PI / 2} scale={[10, 3, 1]} />
      <Lightformer form="rect" intensity={0.5} position={[8, 2, 0]} rotation-y={-Math.PI / 2} scale={[10, 3, 1]} />
    </Environment>
  )
}

export default function StudioScene({ categories, projects, products, ar, go, onNear, onTouch, api, hot, near, onHover }) {
  const [portrait, setPortrait] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(max-aspect-ratio: 1/1)').matches)
  useEffect(() => {
    const m = matchMedia('(max-aspect-ratio: 1/1)')
    const f = () => setPortrait(m.matches)
    m.addEventListener?.('change', f)
    return () => m.removeEventListener?.('change', f)
  }, [])
  const tables = useMemo(() => layoutTables(categories, portrait), [categories, portrait])
  const [ready, setReady] = useState(false)
  const lite = useMemo(() => {
    const q = typeof location !== 'undefined' ? location.search : ''
    if (/[?&]lite\b/.test(q)) return true
    return typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  }, [])
  // the heavy model (the stadium) is fetched a moment after the room is up
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1800)
    return () => clearTimeout(t)
  }, [])
  const galleryOf = useCallback((slug) => (projects.find((p) => p.slug === slug) || products.find((p) => p.slug === slug))?.gallery || [], [projects, products])

  const pick = useCallback(
    (item) => {
      const d = near && near === item.slug
      if (d) go(item.path)
      else api.current?.walkTo(item.slug)
    },
    [near, go, api],
  )
  useEffect(() => {
    if (api.current) api.current.open = (t) => go(t.path)
  })

  return (
    <Canvas
      shadows="soft"
      dpr={[1, 1.75]}
      camera={{ fov: 62, near: 0.08, far: 60, position: [0, EYE, 13.2] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.2
        scene.background = new THREE.Color('#030303')
        scene.fog = new THREE.Fog('#030303', 12, 36)
      }}
    >
      <Suspense fallback={null}>
        <Env />
        <Rig />
        <Hall lite={lite} />
        <Mark />
        {tables.map((t, i) => (
          <Table
            key={t.slug}
            item={t}
            index={i}
            gallery={galleryOf(t.slug)}
            ready={ready}
            ar={ar}
            hot={hot === t.slug}
            near={near === t.slug}
            onOver={onHover}
            onOut={() => onHover(null)}
            onPick={pick}
          />
        ))}
        {/* the floor: a tap sends the visitor there */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.002, (HALL.front + HALL.back) / 2]}
          onClick={(e) => {
            if (e.delta > 6) return
            e.stopPropagation()
            api.current?.walkToPoint(e.point.x, e.point.z)
          }}
        >
          <planeGeometry args={[HALL.x * 2, HALL.front - HALL.back]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <Walker tables={tables} api={api} onNear={onNear} onTouch={onTouch} />
      </Suspense>
    </Canvas>
  )
}
