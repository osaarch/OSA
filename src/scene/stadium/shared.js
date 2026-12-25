import { SU } from './materials'

// ─────────────────────────────────────────────────────────────────────────────
//  what the people, the match and the show all share: the pitch's own axes, the light, the haze
// ─────────────────────────────────────────────────────────────────────────────
export const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
export const PITCH = { cx: -0.45, cz: 0, ax: 0.965, az: -0.2622, y: 0.78 } // the architect's own pitch outline
export const PITCH_YAW = Math.atan2(-PITCH.az, PITCH.ax)

export const LIGHT = /* glsl */ `
uniform float uTime; uniform float uCrowd; uniform float uFlood; uniform float uBlack; uniform float uNight;
uniform vec3 uAmb; uniform vec3 uKey; uniform vec3 uFogC; uniform float uFogD;
// the back rows of a tier sit in the shade of the one above
float tier(float y){ return 1.0 - 0.5 * smoothstep(9.0, 15.9, y) * step(y, 17.0) - 0.5 * smoothstep(25.0, 31.8, y) * step(y, 33.4) - 0.42 * smoothstep(37.0, 41.2, y) * step(y, 43.0) - 0.45 * smoothstep(50.0, 66.0, y); }
vec3 haze(vec3 c, float d){ float f = 1.0 - exp(-uFogD * uFogD * d * d); return mix(c, uFogC, f) * (1.0 - uBlack); }
`
export const uniforms = (extra) => ({
  uTime: SU.uTime, uCrowd: SU.uCrowd, uFlood: SU.uFlood, uBlack: SU.uBlack, uNight: SU.uNight,
  uAmb: SU.uAmb, uKey: SU.uKey, uFogC: SU.uFogC, uFogD: SU.uFogD, ...extra,
})
export const TAIL = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`

export const toWorld = (x, z) => [PITCH.cx + x * PITCH.ax - z * PITCH.az, PITCH.cz + x * PITCH.az + z * PITCH.ax]
export const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}
export const flatFrag = (body) => `${LIGHT} uniform sampler2D uMap; varying vec2 vUv; varying float vD; void main(){ vec4 c = vec4(1.0); ${body} gl_FragColor = vec4(haze(c.rgb, vD), c.a); ${TAIL} }`
export const flatVert = `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`

