import { NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three'
import { duskUniforms } from './world'
import brickUrl from '../assets/malwiya/brick.jpg'
import brickBumpUrl from '../assets/malwiya/brick_bump.jpg'
import plasterUrl from '../assets/malwiya/plaster.jpg'
import plasterBumpUrl from '../assets/malwiya/plaster_bump.jpg'

// ─────────────────────────────────────────────────────────────────────────────
//  THE MATERIAL OF THE MALWIYA
//  The tower is baked mud brick (Abbasid Samarra, 9th c.),
//  so the stone textures the SketchUp model came with (a yellow rubble wall and a khaki
//  plaster) are replaced by two seamless earth textures made for this site:
//    brick   — fired-clay brick in a running bond, brick-to-brick tone changes, sand-filled
//              joints, erosion pits and weathering streaks (one tile = about 3 m, 8 courses)
//    plaster — dried earth plaster with hairline cracks and grit, for the ramp and the plinth tops
//  Each has a matching bump map so the low sun picks out every course. The model's own UVs
//  (≈ 0.33 tiles per metre) are untouched, so the geometry and its mapping stay as authored.
// ─────────────────────────────────────────────────────────────────────────────

let cache = null

export function loadEarth(anisotropy = 8) {
  if (!cache) {
    const loader = new TextureLoader()
    const get = (url, color) =>
      loader.loadAsync(url).then((t) => {
        t.wrapS = t.wrapT = RepeatWrapping
        t.colorSpace = color ? SRGBColorSpace : NoColorSpace
        t.anisotropy = anisotropy
        return t
      })
    cache = Promise.all([get(brickUrl, true), get(brickBumpUrl, false), get(plasterUrl, true), get(plasterBumpUrl, false)]).then(
      ([bm, bb, pm, pb]) => ({
        // Quiet surfaces: the relief is gentle and the brick-to-brick colour differences are pulled
        // toward the average tone (`soft`), so the earth reads as one calm material, not an emboss.
        // (linear-space averages of the two textures)
        brick: { map: bm, bumpMap: bb, bumpScale: 0.7, soft: { mean: [0.296, 0.196, 0.103], k: 0.5 } },
        plaster: { map: pm, bumpMap: pb, bumpScale: 0.45, soft: { mean: [0.45, 0.28, 0.147], k: 0.55 } },
      }),
    )
  }
  return cache
}

// The "last light" line that climbs the tower at dusk (see grade.js): everything below the
// terminator height goes dark.

// Baked brick that has stood for eleven centuries: broad changes of tone from one firing to the next, rain
// streaks under every ledge, a paler, wind-scoured top and salt-damp at the foot. And, after dark, the lamps:
// a ring of them on the ground throws light up the walls, strong at the foot and gone near the top.
export const LAMPS = /* glsl */ `
uniform float uLamp; uniform vec3 uLampC;
// world to the mosque's own axes (Site.jsx, TURN): the wall toward the minaret is z = -43.4, the mosque lies beyond it
vec2 SITE(vec2 p){ return vec2(-0.94665 * p.x - 0.32226 * p.y, 0.32226 * p.x - 0.94665 * p.y); }
vec3 lampLight(vec3 p, vec3 n){
  vec2 out2 = normalize(p.xz + 1e-4);
  float ang = atan(p.z, p.x);
  float rr = length(p.xz);
  // the ring round the minaret, twelve lamps, 36 m out
  float cell = 6.2831853 / 12.0;
  vec3 s = vec3(0.0);
  for (int i = -1; i <= 1; i++) {
    float a = (floor(ang / cell) + 0.5 + float(i)) * cell;
    vec3 l = vec3(cos(a) * 36.0, 0.6, sin(a) * 36.0) - p;
    float d2 = dot(l, l);
    float ndl = max(dot(n, l) / sqrt(d2), 0.0);
    s += uLampC * ndl * 1050.0 / (d2 + 120.0) * exp(-max(p.y, 0.0) / 30.0);
  }
  // a second, softer light from the top gallery
  s += uLampC * exp(-(p.y - 50.0) * (p.y - 50.0) / 25.0) * 0.55 * step(rr, 9.0);
  // the wall of the mosque: a small lamp at the foot of every bay
  vec2 q = SITE(p.xz - vec2(0.0, 0.85)); vec2 nq = SITE(n.xz);
  float ed = min(abs(q.y + 43.4), min(abs(q.y + 282.4), abs(abs(q.x) - 78.0)));
  float inZ = step(-286.0, q.y) * step(q.y, -39.0) * step(abs(q.x), 82.0);
  float b = abs(nq.x) > abs(nq.y) ? abs(fract((q.y + 43.4) / 18.385) - 0.5) * 18.385 : abs(fract(q.x / 17.333 + 0.5) - 0.5) * 17.333;
  s += uLampC * inZ * smoothstep(5.0, 1.0, ed) * (1.0 - abs(n.y)) * exp(-max(p.y, 0.0) / 3.6) * exp(-b * b / (7.0 + max(p.y, 0.0) * 5.0)) * 0.9;
  return s * uLamp;
}
// what the same lamps leave on the ground: a soft pool, a little brighter by each lamp
vec3 lampPool(vec3 p){
  float r = length(p.xz); float d = r - 30.0;
  float a = abs(fract(atan(p.z, p.x) / 6.2831853 * 12.0) - 0.5) * 2.0;
  float pool = exp(-d * d / (d < 0.0 ? 900.0 : 1500.0)) * (0.30 + 0.22 * exp(-d * d / 60.0) * (1.0 - smoothstep(0.0, 0.55, a)));
  vec2 q = SITE(p.xz - vec2(0.0, 0.85));
  float hz = max(abs(q.x) - 78.0, max(q.y + 43.4, -282.4 - q.y));
  pool += 0.12 * exp(-abs(hz) / 5.0) * step(q.y, -36.0);
  return uLampC * uLamp * pool;
}`
const AGE = /* glsl */ `
float ah(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float an(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ah(i), ah(i + vec2(1.0, 0.0)), f.x), mix(ah(i + vec2(0.0, 1.0)), ah(i + vec2(1.0, 1.0)), f.x), f.y); }
float af(vec2 p){ return an(p) * 0.5 + an(p * 2.1 + 7.0) * 0.3 + an(p * 4.3 + 3.0) * 0.2; }
`
export function applyDusk(mat, soft) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDuskMix = duskUniforms.uDuskMix
    shader.uniforms.uTermY = duskUniforms.uTermY
    shader.uniforms.uTermSoft = duskUniforms.uTermSoft
    shader.uniforms.uLamp = duskUniforms.uLamp
    shader.uniforms.uLampC = duskUniforms.uLampC
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWY;\nvarying vec3 vWP;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWY = vWP.y;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vWY;\nuniform float uDuskMix;\nuniform float uTermY;\nuniform float uTermSoft;\nvarying vec3 vWP;\n' + LAMPS + AGE,
      )
      .replace(
        '#include <color_fragment>',
        // brick-to-brick colour differences are pulled toward the average tone (see loadEarth)
        '#include <color_fragment>\n' +
          (soft
            ? `diffuseColor.rgb = mix(vec3(${soft.mean.map((v) => v.toFixed(3)).join(',')}), diffuseColor.rgb, ${soft.k.toFixed(3)});\n`
            : '') +
          `{
            float wa = atan(vWP.z, vWP.x);
            float wr = length(vWP.xz);
            float arc = wr < 45.0 ? wa * max(wr, 4.0) : vWP.x + vWP.z;
            float broad = af(vec2(arc * 0.11, vWP.y * 0.16));
            float patchy = af(vec2(arc * 0.5 + 9.0, vWP.y * 0.62));
            float streak = af(vec2(arc * 1.3, vWP.y * 0.07 + 2.0));
            vec3 age = mix(vec3(0.80, 0.76, 0.72), vec3(1.16, 1.12, 1.05), broad);
            age *= 0.88 + 0.26 * patchy;
            age *= 1.0 - 0.26 * smoothstep(0.52, 0.8, streak);
            age *= mix(vec3(0.78, 0.74, 0.70), vec3(1.0), smoothstep(0.0, 1.6 + 1.2 * patchy, vWP.y));
            age = mix(age, age * vec3(1.10, 1.08, 1.04), smoothstep(24.0, 50.0, vWP.y));
            diffuseColor.rgb *= age;
          }\n`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += diffuseColor.rgb * lampLight(vWP, inverseTransformDirection(normal, viewMatrix));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float duskLit = smoothstep(uTermY - uTermSoft * 0.35, uTermY + uTermSoft, vWY);
         outgoingLight *= mix(1.0, max(duskLit, 0.13), uDuskMix);
         #include <opaque_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => 'malwiya-dusk-4' + (soft ? soft.k : '')
  return mat
}
