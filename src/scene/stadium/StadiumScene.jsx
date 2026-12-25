import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  HalfFloatType,
  Color,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import '../tonemap'
import Sky from '../Sky'
import Grains from '../Grains'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import Foliage from './Foliage'
import Life from './Life'
import { createMaterials, SU } from './materials'
import { createGrade, gradeAt, sunAzimuth } from './grade'
import { dark, setRainZone, stepNight, themeBusy } from '../../night'
import { samplePath, ORBIT_START } from './path'
import { CHAPTERS, sj, stadiumLoad, stadiumWorld } from './state'
import { clamp, smoothstep, stepJourney } from '../../journey'
import { audio } from '../../audio'
import { getLang, tNow } from '../../i18n'

const IS_COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
const SHADOW_SIZE = IS_COARSE ? 2048 : 4096
const root = typeof document !== 'undefined' ? document.documentElement : null
const STILL = typeof window !== 'undefined' && /[?&]still\b/.test(window.location.search)
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const UP = new Vector3(0, 1, 0)
const GRAIN_DARK_LIGHT = new Color('#d29c66') // in the dark theme the specks are earth-amber
const DARK_AMBER = new Color('#f09a42')
const HALO_AMBER = new Color('#ffb46a')

// ── the pitch ────────────────────────────────────────────────────────────────
// The Rhino model leaves the floor of the bowl open. The pitch is a flat shape cut to the outline of
// the bowl's lowest ring (read from the model itself), tucked 1.2 m under the first terrace.
function makePitch(bowlGeo, material) {
  const pos = bowlGeo.attributes.position
  const seen = new Set()
  const pts = []
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) >= 0.5) continue
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const k = x.toFixed(1) + ',' + z.toFixed(1)
    if (seen.has(k)) continue
    seen.add(k)
    pts.push([x, z])
  }
  if (pts.length < 8) return null
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length
  const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length
  pts.sort((a, b) => Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx))
  const shape = new Shape()
  pts.forEach(([x, z], i) => {
    const dx = x - cx
    const dz = z - cz
    const l = Math.hypot(dx, dz) || 1
    const px = x + (dx / l) * 1.2
    const pz = z + (dz / l) * 1.2
    if (i === 0) shape.moveTo(px, -pz)
    else shape.lineTo(px, -pz)
  })
  const geo = new ShapeGeometry(shape)
  geo.rotateX(-Math.PI / 2)
  const mesh = new Mesh(geo, material)
  mesh.name = 'pitch'
  mesh.position.y = 0.72 // on top of the model's own floor slab (0.6 m), which would otherwise hide it
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}

// ── the model ────────────────────────────────────────────────────────────────
// Built from the project's own Rhino file (STADUAM.3dm): the stadium, its roof planes,
// the bowl, the glazing, the lettering and the site (ground, planting, river, paths).
function StadiumModel({ mats, onGround, onTint, onModel, lifeReady }) {
  const { gl, camera, scene } = useThree()
  const [group, setGroup] = useState(null)

  useEffect(() => {
    let dead = false
    stadiumLoad.set({ progress: 0, ready: false, error: null })
    ;(async () => {
      try {
        const url = __SINGLE__
          ? (await import('./singleStadium.js')).glbUrl
          : `${import.meta.env.BASE_URL}assets/stadium/stadium.glb`
        const gltf = await new Promise((resolve, reject) =>
          new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
            url,
            resolve,
            (e) => {
              if (e && e.lengthComputable) stadiumLoad.set({ progress: Math.min(0.88, (e.loaded / e.total) * 0.88) })
            },
            reject,
          ),
        )
        if (dead) return
        const g = gltf.scene
        let grassGeo = null
        let bowlGeo = null
        let groundGeo = null
        g.traverse((o) => {
          if (!o.isMesh) return
          const key = o.name
          if (key === 'bowl') bowlGeo = o.geometry
          if (key === 'ground') groundGeo = o.geometry
          o.material = mats[key] || mats.ground
          // the Rhino layer colours ride along as vertex colours (the shaders read them as a tint)
          o.material.vertexColors = !!o.geometry.attributes.color
          o.castShadow = key === 'roof' || key === 'bowl' || key === 'bowl2' || key === 'wall' || key === 'text' || key === 'doors' || key === 'stone'
          o.receiveShadow = key !== 'water'
          o.frustumCulled = false
          if (key === 'grass') grassGeo = o.geometry
        })
        const pitchMesh = bowlGeo && makePitch(bowlGeo, mats.pitch)
        if (pitchMesh) g.add(pitchMesh)
        // the second, smaller stadium 550 m to the west has its own 105 × 68 m pitch (outline GRAS STAD in the Rhino file)
        const pitch2 = new Mesh(new PlaneGeometry(108, 71), mats.pitch2)
        pitch2.rotation.x = -Math.PI / 2
        pitch2.rotation.z = Math.atan2(0.1563, 0.9877) // long axis along (0.9877, −0.1563) in x, z
        pitch2.position.set(-547.1, 0.55, 23.7)
        pitch2.name = 'pitch2'
        pitch2.receiveShadow = true
        pitch2.frustumCulled = false
        g.add(pitch2)
        stadiumLoad.set({ progress: 0.93 })
        // the earth beyond the site carries the site's own layer colour, so the two meet without a seam
        const ca = groundGeo && groundGeo.attributes.color
        if (ca && ca.count) {
          let r = 0
          let gg = 0
          let b = 0
          let n = 0
          const step = Math.max(1, Math.floor(ca.count / 400))
          for (let i = 0; i < ca.count; i += step) {
            r += ca.getX(i)
            gg += ca.getY(i)
            b += ca.getZ(i)
            n++
          }
          onTint([r / n, gg / n, b / n])
        }
        setGroup(g)
        onGround(grassGeo)
        onModel(g)
        // the people, the flags and the teams are placed while the loader is still up
        for (let i = 0; i < 100 && !lifeReady.current; i++) await new Promise((r) => setTimeout(r, 50))
        await new Promise((r) => setTimeout(r, 60))
        try {
          await gl.compileAsync(scene, camera)
        } catch (e) {
          /* first frame will compile instead */
        }
        if (dead) return
        // compile what a real frame needs (the shadow passes included) while the loader is still up,
        // so the first scroll does not freeze on a black screen
        stadiumLoad.set({ progress: 0.97 })
        // (a tab in the background never fires animation frames: do not wait for one for more than a moment)
        await new Promise((r) => {
          requestAnimationFrame(() => setTimeout(r, 40))
          setTimeout(r, 700)
        })
        try {
          gl.render(scene, camera)
        } catch (e) {
          /* the first real frame will do it */
        }
        if (!dead) stadiumLoad.set({ progress: 1, ready: true })
      } catch (err) {
        console.error('Stadium model failed:', err)
        if (!dead) stadiumLoad.set({ error: String(err && err.message ? err.message : err) })
      }
    })()
    return () => {
      dead = true
    }
  }, [mats, gl, camera, scene, onGround, onTint, onModel, lifeReady])

  return group ? <primitive object={group} /> : null
}

// ── the ground beyond the model's own site: more of the same earth, lost in the haze ──
function FarGround({ material, tint }) {
  const geo = useMemo(() => {
    const g = new CircleGeometry(36000, 64)
    if (tint) {
      const n = g.attributes.position.count
      const c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) c.set(tint, i * 3)
      g.setAttribute('color', new BufferAttribute(c, 3))
    }
    return g
  }, [tint])
  return <mesh rotation-x={-Math.PI / 2} position={[0, -19, 0]} material={material} geometry={geo} frustumCulled={false} />
}

// ── dust floating around the camera ──────────────────────────────────────────
const dustVert = /* glsl */ `
attribute vec2 aPhase;
uniform float uTime; uniform float uScale; uniform vec3 uCam;
varying float vAlpha;
void main(){
  vec3 p = position;
  float B = 900.0;
  p.x += uTime * 3.2; p.z += uTime * 1.1;
  p.x += sin(uTime * 0.17 + aPhase.x * 6.283) * 6.0;
  p.y += sin(uTime * 0.23 + aPhase.x * 11.0) * 3.0;
  p = mod(p - uCam + B * 0.5, B) - B * 0.5 + uCam;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  gl_PointSize = clamp(1.6 * aPhase.y * uScale / max(dist, 0.1), 0.0, 12.0);
  vAlpha = (1.0 - smoothstep(180.0, 440.0, dist)) * smoothstep(6.0, 40.0, dist) * smoothstep(-15.0, 45.0, p.y);
  gl_Position = projectionMatrix * mv;
}`
const dustFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uLinear;
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d); a *= a;
  gl_FragColor = vec4(pow(uColor, vec3(1.0 + 1.2 * uLinear)), a * vAlpha * uOpacity);
}`
function StadiumDust({ materialRef, count = 2600 }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    const pos = new Float32Array(count * 3)
    const ph = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 900
      pos[i * 3 + 1] = Math.pow(Math.random(), 1.5) * 380
      pos[i * 3 + 2] = (Math.random() - 0.5) * 900
      ph[i * 2] = Math.random()
      ph[i * 2 + 1] = 0.5 + Math.random() * 1.2
    }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aPhase', new BufferAttribute(ph, 2))
    return g
  }, [count])
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uScale: { value: 900 },
          uCam: { value: new Vector3() },
          uColor: { value: new Color('#ffe0b0') },
          uOpacity: { value: 0.3 },
          uLinear: { value: 0 },
        },
        vertexShader: dustVert,
        fragmentShader: dustFrag,
      }),
    [],
  )
  if (materialRef) materialRef.current = material
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
}

// ── lights ───────────────────────────────────────────────────────────────────
function Lights({ sunRef, hemiRef, fillRef }) {
  useLayoutEffect(() => {
    const sun = sunRef.current
    const cam = sun.shadow.camera
    cam.left = -330
    cam.right = 330
    cam.top = 330
    cam.bottom = -330
    cam.near = 50
    cam.far = 1900
    cam.updateProjectionMatrix()
    sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE)
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.35
  }, [sunRef])
  return (
    <>
      <directionalLight ref={sunRef} castShadow intensity={3} color="#ffd9a0" />
      <hemisphereLight ref={hemiRef} intensity={0.8} />
      <directionalLight ref={fillRef} intensity={0.3} color="#e8c9a0" />
    </>
  )
}

// a planar reflection about the river's level, with the near plane laid on the water so nothing below it shows
const RIVER = -3.2
function drawMirror(m, gl, scene, camera, f, sky) {
  if (!m.hide) {
    m.hide = []
    scene.traverse((o) => {
      if (o.name === 'water' || /^(crowd|walkers)/.test(o.name) || o.name === 'teams') m.hide.push(o)
      else if (o.isPoints) m.hide.push(o)
    })
    if (!m.hide.some((o) => o.name === 'water')) {
      m.hide = null
      return
    }
  }
  const c = m.cam
  c.position.set(camera.position.x, 2 * RIVER - camera.position.y, camera.position.z)
  c.up.set(0, -1, 0)
  c.lookAt(c.position.x + f.x, c.position.y - f.y, c.position.z + f.z)
  c.near = camera.near
  c.far = camera.far
  c.updateMatrixWorld()
  c.projectionMatrix.copy(camera.projectionMatrix)
  SU.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
  m.pl.setFromNormalAndCoplanarPoint(UP, m.p.set(0, RIVER, 0)).applyMatrix4(c.matrixWorldInverse)
  const k = m.v4.set(m.pl.normal.x, m.pl.normal.y, m.pl.normal.z, m.pl.constant)
  const pe = c.projectionMatrix.elements
  const q = m.q.set((Math.sign(k.x) + pe[8]) / pe[0], (Math.sign(k.y) + pe[9]) / pe[5], -1, (1 + pe[10]) / pe[14])
  k.multiplyScalar(2 / k.dot(q))
  pe[2] = k.x
  pe[6] = k.y
  pe[10] = k.z + 1
  pe[14] = k.w
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
  const was = m.hide.map((o) => o.visible)
  m.hide.forEach((o) => (o.visible = false))
  sky.position.copy(c.position)
  const auto = gl.shadowMap.autoUpdate
  gl.shadowMap.autoUpdate = false
  SU.uRefl.value = null
  gl.setRenderTarget(m.rt)
  gl.clear()
  gl.render(scene, c)
  gl.setRenderTarget(null)
  gl.shadowMap.autoUpdate = auto
  SU.uRefl.value = m.rt.texture
  sky.position.copy(camera.position)
  m.hide.forEach((o, i) => (o.visible = was[i]))
}

// ── one component owns the frame: spring → grade → camera (+ mouse) → world → render ──
function Rig({ grade, refs }) {
  const { sunRef, hemiRef, fillRef, fogRef, skyMesh, skyMat, dustMat, grainMesh, grainMat } = refs
  const { camera, size, setDpr, gl, scene } = useThree()
  const P = useMemo(() => ({}), [])
  const v = useMemo(() => ({ sun: new Vector3(), f: new Vector3(), r: new Vector3() }), [])
  const st = useRef({
    mx: 0, my: 0, px: 0, py: 0, cx: 2, cy: 2, vx: 0, vy: 0, has: false,
    hudT: 0, audioT: 0, cheered: false, chap: -1, lang: '',
    dprAvg: 0.016, dprN: 0, dpr: gl.getPixelRatio(), dprMax: gl.getPixelRatio(),
  }).current

  useEffect(() => {
    const onMove = (e) => {
      st.mx = (e.clientX / window.innerWidth) * 2 - 1
      st.my = (e.clientY / window.innerHeight) * 2 - 1
      if (!st.has) {
        st.has = true
        st.cx = st.mx
        st.cy = -st.my
        st.vx = st.vy = 0
      }
    }
    const onLeave = () => {
      st.has = false
      st.cx = st.cy = 2
      st.vx = st.vy = 0
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
    }
  }, [st])

  useEffect(() => {
    stadiumWorld.forceFrames = 4
  }, [size.width, size.height])

  // light that spills: the lamps, the glazing and the bowl bloom a little. Left out on phones and as soon as
  // a weaker GPU has had to lower the resolution.
  const post = useMemo(() => {
    if (IS_COARSE || (typeof location !== 'undefined' && /[?&]nobloom\b/.test(location.search))) return null
    const rt = new WebGLRenderTarget(2, 2, { type: HalfFloatType, samples: 4 })
    const c = new EffectComposer(gl, rt)
    c.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.32, 0.55, 0.82)
    c.addPass(bloom)
    c.addPass(new OutputPass())
    return { c, bloom, w: 0, h: 0, r: 0, on: true }
  }, [gl, scene, camera])
  useEffect(() => () => post && post.c.dispose(), [post])

  // the river's mirror: the site drawn a second time from under the water line, at a third of the size. Only
  // while the river can be seen, and only where the machine has room for it (the same rule as the bloom).
  const mirror = useMemo(() => {
    if (!post) return null
    const cam = new PerspectiveCamera()
    return { cam, rt: new WebGLRenderTarget(640, 360, { type: HalfFloatType }), p: new Vector3(), t: new Vector3(), f: new Vector3(), pl: new Plane(), v4: new Vector4(), q: new Vector4(), hide: null }
  }, [post])
  useEffect(() => () => mirror && mirror.rt.dispose(), [mirror])

  useFrame(({ clock }, dtRaw) => {
    if (!stadiumWorld.active || !stadiumLoad.get().ready) return
    const dt = Math.min(dtRaw, 0.1)
    const t = clock.elapsedTime

    const moved = stepJourney(dt, 7.4, sj) || themeBusy()
    const nm = stepNight()
    const dk = dark.v
    const u = sj.current
    gradeAt(u, grade, nm, dk)
    setRainZone(1 - grade.black) // night rain only falls during the journey, never on the black page after it

    // soundtrack: a modern groove from the first bar (kick, darbuka, shaker under a pad and a plucked
    // arpeggio), then clapping, a roaring crowd, fills and brass as the stands fill, a whistle as they
    // light up, and finally the music alone; the wind and the falling sand stay under all of it
    st.audioT += dt
    if (st.audioT > 0.12) {
      st.audioT = 0
      const live = 1 - grade.black
      audio.setScene({
        wind: (0.15 + 0.3 * grade.dust) * (1 - 0.3 * smoothstep(0.55, 0.9, u)) * live,
        music: 0.7 + 0.3 * smoothstep(0, 0.3, u),
        clarity: 1,
        // the modern groove is there from the first bar — calm (kick, darbuka, shaker) — and grows
        pulse: 0.5 + 0.45 * smoothstep(0.3, 0.8, u) * live + 0.25 * grade.black,
        crowd: (0.08 + 0.5 * smoothstep(0.1, 0.62, u) + 0.3 * smoothstep(0.62, 0.86, u)) * (1 - 0.8 * grade.black),
        drive: (0.2 + 0.72 * smoothstep(0.26, 0.8, u)) * (1 - 0.45 * grade.black),
        end: grade.black, // the ending: the music resolves on the logo screen
      })
      // the whistle and the roar, once, as the camera reaches the full stands
      if (u > 0.7 && !st.cheered) {
        st.cheered = true
        audio.cheer()
      } else if (u < 0.66) st.cheered = false
    }

    const settledBlack = u >= 0.9995 && sj.target >= 0.9995 && !moved
    if (settledBlack && stadiumWorld.forceFrames <= 0) return
    // tests on a software renderer (?still): draw only when something changed
    if (STILL && !moved && stadiumWorld.forceFrames <= 0) return

    // pointer: smoothed parallax + a fast "cursor wind"
    st.px += (st.mx - st.px) * (1 - Math.exp(-dt * 3.0))
    st.py += (st.my - st.py) * (1 - Math.exp(-dt * 3.0))
    if (st.has) {
      const kc = 1 - Math.exp(-dt * 16)
      const ncx = st.cx + (st.mx - st.cx) * kc
      const ncy = st.cy + (-st.my - st.cy) * kc
      const k = 1 - Math.exp(-dt * 9)
      st.vx += ((ncx - st.cx) / dt - st.vx) * k
      st.vy += ((ncy - st.cy) / dt - st.vy) * k
      st.cx = ncx
      st.cy = ncy
    } else {
      st.vx *= 0.9
      st.vy *= 0.9
    }
    let vlen = Math.hypot(st.vx, st.vy)
    const vclamp = vlen > 1.0 ? 1.0 / vlen : 1
    vlen = Math.min(vlen, 1.0)

    // camera
    samplePath(u, P)
    const pm = 1 - 0.75 * smoothstep(0.62, 0.7, u)
    const yaw = (st.px * 0.06 + Math.sin(t * 0.21) * 0.005) * pm
    const pitch = (st.py * 0.035 + Math.sin(t * 0.17 + 1) * 0.004) * pm
    const rx = Math.cos(P.theta)
    const rz = -Math.sin(P.theta)
    camera.position.set(
      P.x + rx * st.px * 0.012 * P.r * pm,
      P.y - st.py * 0.006 * P.r * pm,
      P.z + rz * st.px * 0.012 * P.r * pm,
    )
    v.f.set(P.tx, P.ty, P.tz).sub(camera.position)
    v.f.applyAxisAngle(UP, -yaw)
    v.r.crossVectors(v.f, UP).normalize()
    v.f.applyAxisAngle(v.r, -pitch)
    camera.lookAt(camera.position.x + v.f.x, camera.position.y + v.f.y, camera.position.z + v.f.z)
    camera.fov = P.fov
    const dist = camera.position.length()
    camera.near = clamp(dist * 0.03, 0.5, 30)
    camera.far = 42000
    camera.updateProjectionMatrix()

    // world
    const el = grade.sunElevation
    const ce = Math.cos(el)
    const az = sunAzimuth(P.theta, u)
    v.sun.set(ce * Math.sin(az), Math.sin(el), ce * Math.cos(az))
    const sun = sunRef.current
    sun.position.copy(v.sun).multiplyScalar(800)
    sun.position.y += 20
    sun.color.copy(grade.sunColor)
    sun.intensity = grade.sunIntensity
    sun.target.position.set(0, 20, 0)
    sun.target.updateMatrixWorld()
    // nothing that throws a shadow ever moves, only the sun: the shadow map is drawn again when the sun has
    // really turned (and for the first frames, while things arrive), not on every frame
    if (st.shN === undefined) {
      st.shN = 0
      st.shDir = new Vector3(9, 9, 9)
      gl.shadowMap.autoUpdate = false
    }
    st.shN++
    if (st.shKids !== scene.children.length || st.shN < 4) {
      st.shKids = scene.children.length
      st.shDir.set(9, 9, 9)
    }
    if (st.shDir.distanceToSquared(v.sun) > (IS_COARSE ? 1.6e-4 : 1e-6) && (!IS_COARSE || st.shN % 4 === 0 || st.shN < 8)) {
      st.shDir.copy(v.sun)
      gl.shadowMap.needsUpdate = true
    }
    // inside the bowl nothing of the site outside can be seen: it is not drawn at all
    const inside = camera.position.y < 62 && Math.hypot(camera.position.x, camera.position.z) < 125
    if (st.inside !== inside && SU.stats) {
      st.shDir.set(9, 9, 9)
      st.inside = inside
      scene.traverse((o) => {
        if (/^(ground|grass|water|paving|poles|text|bowl2|pitch2|crowd2|walkers-out|palm-.*)$/.test(o.name)) o.visible = !inside
        else if (o.name === 'teams' || o.name === 'pitchside') o.visible = true
      })
    }

    const hemi = hemiRef.current
    hemi.color.copy(grade.hemiSky)
    hemi.groundColor.copy(grade.hemiGround)
    hemi.intensity = grade.hemiIntensity

    const fill = fillRef.current
    fill.position.set(-v.sun.x * 300, 140, -v.sun.z * 300)
    fill.intensity = grade.fillIntensity

    const fog = fogRef.current
    fog.color.copy(grade.fog)
    fog.density = grade.fogDensity

    skyMesh.current.position.copy(camera.position)
    const sm = skyMat.current.uniforms
    sm.uHorizon.value.copy(grade.skyHorizon)
    sm.uZenith.value.copy(grade.skyZenith)
    sm.uSunCol.value.copy(grade.sunColor)
    sm.uSunDir.value.copy(v.sun)
    sm.uGlow.value = grade.glow
    sm.uTime.value = t
    sm.uClouds.value = (1 - grade.night) * (1 - grade.black)
    sm.uStars.value = grade.night * (1 - nm) * (1 - grade.black)

    SU.uTime.value = t
    SU.uNight.value = grade.redLight
    SU.uCrowd.value = grade.crowd
    SU.uBlack.value = grade.black
    SU.uFlood.value = grade.flood
    SU.uAmb.value.copy(grade.hemiSky).multiplyScalar(grade.hemiIntensity * 0.34)
    SU.uKey.value.copy(grade.sunColor).multiplyScalar(grade.sunIntensity * 0.24)
    SU.uFogC.value.copy(grade.fog)
    SU.uFogD.value = grade.fogDensity
    SU.uHaloC.value.set('#ffb880').lerp(HALO_AMBER, dk)
    if (SU.life) SU.life(t)
    if (SU.lines) {
      SU.lines.color.set('#ffc98a').multiplyScalar(1.6 * grade.flood)
      SU.lines.opacity = grade.flood
      SU.lines.visible = grade.flood > 0.02
    }
    SU.uReach.value = 1 + 0.9 * smoothstep(0.78, 0.94, u) // the red wash on the ground widens as the camera draws back
    SU.uAmber.value = dk
    SU.uRed.value.set('#ff9450').lerp(DARK_AMBER, dk)
    SU.uSkyH.value.copy(grade.skyHorizon)
    SU.uSkyZ.value.copy(grade.skyZenith)

    const w = size.width
    const h = size.height
    const dm = dustMat.current.uniforms
    dm.uTime.value = t
    dm.uScale.value = (h * gl.getPixelRatio() * 0.5) / Math.tan((P.fov * Math.PI) / 360)
    dm.uCam.value.copy(camera.position)
    dm.uColor.value.copy(grade.sunColor)
    dm.uOpacity.value = 0.34 * grade.dust * clamp(grade.sunIntensity / 2.5, 0, 1) * (1 - 0.5 * dk)

    const grainAmp = 0.7 * grade.dust * (1 - 0.65 * dk)
    grainMesh.current.visible = grainAmp > 0.01
    if (grainMesh.current.visible) {
      const gu = grainMat.current.uniforms
      gu.uTime.value = t
      gu.uAspect.value = w / h
      gu.uPx.value = gl.getPixelRatio()
      gu.uStorm.value = 0
      gu.uAmp.value = grainAmp
      gu.uMouse.value.set(st.cx, st.cy)
      gu.uMouseVel.value.set(st.vx * vclamp, st.vy * vclamp)
      gu.uParallax.value.set(st.px, -st.py)
      gu.uLight.value.set('#f3e4c2').lerp(GRAIN_DARK_LIGHT, dk)
      gu.uDark.value.set('#8f7650').lerp(gu.uLight.value, Math.max(grade.night, nm, dk))
    }

    // DOM overlays (CSS variables, no React)
    if (moved || stadiumWorld.forceFrames > 0) {
      root.style.setProperty('--pj', u.toFixed(4))
      root.style.setProperty('--pj-black', grade.black.toFixed(4))
      root.classList.toggle('pj-done', grade.black > 0.98) // the journey is over: the page below is flat
      root.style.setProperty('--pj-logo', smoothstep(0.984, 1.0, u).toFixed(3))
      root.style.setProperty('--pj-hud', (1 - smoothstep(0.9, 0.968, u)).toFixed(3))
      root.style.setProperty('--pj-ink', u > 0.46 || nm > 0.5 || dk > 0.5 ? '1' : '0')
    }
    st.hudT += dt
    if (st.hudT > 0.06) {
      st.hudT = 0
      const set = (id, tx) => {
        const e = document.getElementById(id)
        if (e && e.textContent !== tx) e.textContent = tx
      }
      let deg = ((P.theta * 180) / Math.PI) % 360
      if (deg < 0) deg += 360
      const unit = tNow().unit
      set('pj-dist', `${fmt.format(Math.hypot(camera.position.x, camera.position.z))} ${unit}`)
      set('pj-alt', `${fmt.format(camera.position.y)} ${unit}`)
      set('pj-brg', `${String(Math.round(deg) % 360).padStart(3, '0')}°`)
      const ci = Math.max(0, CHAPTERS.findIndex((c) => u >= c.from && u < c.to))
      if (ci !== st.chap || st.lang !== getLang()) {
        st.chap = ci
        st.lang = getLang()
        set('pj-chap-n', CHAPTERS[ci].n)
        set('pj-chap-t', tNow().chapters[ci])
      }
    }

    // adaptive resolution: protect the frame rate on weaker GPUs
    st.dprAvg += (dt - st.dprAvg) * 0.04
    st.dprN++
    if (st.dprN > (IS_COARSE ? 28 : 90)) {
      st.dprN = 0
      if (st.dprAvg > 0.032 && st.dpr <= 1 && post) post.on = false
      if (st.dprAvg > (IS_COARSE ? 0.024 : 0.032) && st.dpr > (IS_COARSE ? 0.75 : 0.85)) {
        st.dpr = Math.max(IS_COARSE ? 0.75 : 0.85, st.dpr - 0.25)
        setDpr(st.dpr)
      } else if (st.dprAvg < 0.0175 && st.dpr < st.dprMax) {
        st.dpr = Math.min(st.dprMax, st.dpr + 0.25)
        setDpr(st.dpr)
      }
    }

    if (stadiumWorld.forceFrames > 0) stadiumWorld.forceFrames--
    const r0 = STILL ? performance.now() : 0
    SU.uPx.value = (h * gl.getPixelRatio() * 0.5) / Math.tan((P.fov * Math.PI) / 360)
    const river = mirror && post.on && !(u > 0.6 && u < 0.875) && grade.black < 0.98
    SU.uReflOn.value = river ? 1 : 0
    if (river) drawMirror(mirror, gl, scene, camera, v.f, skyMesh.current)
    const lin = post && post.on ? 1 : 0
    dm.uLinear.value = lin
    if (lin) {
      const r = gl.getPixelRatio()
      if (post.w !== w || post.h !== h || post.r !== r) {
        Object.assign(post, { w, h, r })
        post.c.setPixelRatio(r)
        post.c.setSize(w, h)
      }
      post.bloom.strength = 0.1 + 0.3 * grade.night
      post.c.render(dt)
    } else gl.render(scene, camera)
    if (STILL && window.__stadium) window.__stadium.frameMs = performance.now() - r0
  }, 1)

  return null
}

export default function StadiumScene() {
  const refs = {
    sunRef: useRef(),
    hemiRef: useRef(),
    fillRef: useRef(),
    fogRef: useRef(),
    skyMesh: useRef(),
    skyMat: useRef(),
    dustMat: useRef(),
    grainMesh: useRef(),
    grainMat: useRef(),
  }
  const grade = useMemo(() => createGrade(), [])
  const mats = useMemo(() => createMaterials(), [])
  const [grassGeo, setGrassGeo] = useState(null)
  const [farTint, setFarTint] = useState(null)
  const [model, setModel] = useState(null)
  const lifeReady = useRef(false)
  const onLife = useCallback(() => {
    lifeReady.current = true
    stadiumWorld.forceFrames = 4
  }, [])
  const start = useMemo(() => {
    const p = {}
    samplePath(0, p)
    return [p.x, p.y, p.z]
  }, [])

  return (
    <Canvas
      className="stage stage-project"
      shadows
      dpr={[1, Math.min(IS_COARSE ? 1.5 : 2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)]}
      camera={{ fov: 24, near: 10, far: 42000, position: start }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={({ gl, scene, camera }) => {
        gl.setClearColor('#000000')
        gl.toneMapping = NeutralToneMapping
        gl.toneMappingExposure = 1
        gl.shadowMap.type = IS_COARSE ? PCFShadowMap : PCFSoftShadowMap
        scene.background = null
        if (typeof window !== 'undefined' && /[?&]debug\b/.test(window.location.search))
          window.__stadium = { SU, gl, scene, camera, THREE, sj, samplePath, ORBIT_START, world: stadiumWorld, load: stadiumLoad }
      }}
    >
      <fogExp2 ref={refs.fogRef} attach="fog" args={['#e9d2a8', 0.0004]} />
      <Sky meshRef={refs.skyMesh} materialRef={refs.skyMat} />
      <Lights sunRef={refs.sunRef} hemiRef={refs.hemiRef} fillRef={refs.fillRef} />
      <FarGround material={mats.ground} tint={farTint} />
      <StadiumDust materialRef={refs.dustMat} />
      <StadiumModel mats={mats} onGround={setGrassGeo} onTint={setFarTint} onModel={setModel} lifeReady={lifeReady} />
      <Life model={model} onReady={onLife} />
      <Foliage groundGeometry={grassGeo} />
      <Grains meshRef={refs.grainMesh} materialRef={refs.grainMat} />
      <Rig grade={grade} refs={refs} />
    </Canvas>
  )
}
