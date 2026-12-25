import { Color, DoubleSide, Matrix4, MeshStandardMaterial, Vector3 } from 'three'

// ─────────────────────────────────────────────────────────────────────────────
//  THE MATERIALS OF AL-RAFIDAIN STADIUM
//  Everything is clay and earth: rammed-earth strata on the tilted walls, dust-pale
//  tops, pitted and cracked, with a rough, matte, hand-finished surface. All of it is
//  generated in the shader from world position (no textures), so the model stays
//  light and the grain stays sharp at any distance.
//  At night the same walls glow red from within — driven by one uniform (uNight).
// ─────────────────────────────────────────────────────────────────────────────

// uniforms shared by every material of the scene (written once per frame by the rig)
// a phone gets the same surfaces with less noise in them
export const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

export const SU = {
  uTime: { value: 0 },
  uNight: { value: 0 }, // 0 day … 1 the red-lit night
  uCrowd: { value: 0 }, // 0 … 1 the bowl fills with spectators
  uBlack: { value: 0 }, // 1 = everything gone
  uDark: { value: 0 }, // 1 = the dark theme: every surface turns black
  uAmber: { value: 0 }, // 1 = the dark theme: black everywhere, only the glazing lit in an earth-amber
  uReach: { value: 1 }, // how far the red wash on the ground reaches (1 = 320 m)
  uRed: { value: new Color('#ff3326') },
  uSkyH: { value: new Color('#f0d2a0') },
  uSkyZ: { value: new Color('#cfae86') },
  uFlood: { value: 0 }, // 0 … 1 the match lights inside the bowl
  // for the crowd, the flags and the teams (Life.jsx), which carry their own small shaders
  uAmb: { value: new Color('#888888') },
  uKey: { value: new Color('#888888') },
  uFogC: { value: new Color('#000000') },
  uFogD: { value: 0 },
  uPx: { value: 800 },
  uRefl: { value: null }, // the mirrored world, drawn for the river
  uReflM: { value: new Matrix4() },
  uReflOn: { value: 0 },
  uHaloC: { value: new Color('#ffd9a8') },
  life: null, // moves the players
  lines: null, // the light lines under the roof
}

const NOISE = /* glsl */ `
varying vec3 vWP;
uniform float uTime; uniform float uNight; uniform float uCrowd; uniform float uBlack; uniform float uDark; uniform float uAmber; uniform float uReach; uniform float uFlood; uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn;
uniform vec3 uRed; uniform vec3 uSkyH; uniform vec3 uSkyZ;

float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// value noise with analytic derivatives (x = value, yz = d/dx d/dy)
vec3 noised(vec2 x){
  vec2 p = floor(x); vec2 w = fract(x);
  vec2 u = w*w*w*(w*(w*6.0-15.0)+10.0);
  vec2 du = 30.0*w*w*(w*(w-2.0)+1.0);
  float a = h21(p), b = h21(p+vec2(1.0,0.0)), c = h21(p+vec2(0.0,1.0)), d = h21(p+vec2(1.0,1.0));
  float k1 = b-a, k2 = c-a, k4 = a-b-c+d;
  return vec3(a + k1*u.x + k2*u.y + k4*u.x*u.y, du*vec2(k1 + k4*u.y, k2 + k4*u.x));
}
vec3 fbmd(vec2 p){
  float a = 0.5, fr = 1.0; vec3 s = vec3(0.0);
  for(int i = 0; i < OCT; i++){
    vec3 n = noised(p * fr + vec2(float(i) * 17.1, float(i) * 9.2));
    s += a * vec3(n.x, n.yz * fr);
    fr *= 2.03; a *= 0.5;
  }
  return s;
}
float fbm1(vec2 p){ return fbmd(p).x; }

// triplanar height + world-space gradient of the surface grain
float grain3(vec3 p, vec3 n, float sc, out vec3 g){
#ifdef LITE
  // on a phone: only the axis the face looks along, a third of the work
  vec3 m = abs(n); vec3 q;
  if (m.y >= m.x && m.y >= m.z) { q = fbmd(p.xz * sc); g = vec3(q.y, 0.0, q.z) * sc; }
  else if (m.x >= m.z) { q = fbmd(vec2(p.z, p.y) * sc); g = vec3(0.0, q.z, q.y) * sc; }
  else { q = fbmd(vec2(p.x, p.y) * sc); g = vec3(q.y, q.z, 0.0) * sc; }
  return q.x;
#endif
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
  vec3 a = fbmd(p.xz * sc);            // top / bottom
  vec3 b = fbmd(vec2(p.z, p.y) * sc);  // faces looking along x
  vec3 c = fbmd(vec2(p.x, p.y) * sc);  // faces looking along z
  g = w.y * vec3(a.y, 0.0, a.z) + w.x * vec3(0.0, b.z, b.y) + w.z * vec3(c.y, c.z, 0.0);
  g *= sc;
  return w.y * a.x + w.x * b.x + w.z * c.x;
}
vec3 bumpN(vec3 N, vec3 g, float k){ return normalize(N - k * (g - dot(g, N) * N)); }
// the architect's layer colour, turned into a tint for the earth: lighter layers stay lighter, darker ones
// darker, and a little of the hue comes through — the surface itself is still the same clay and dust
vec3 layerTint(vec3 c, float lumAmt, float hueAmt){
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 hue = c / max(l, 0.04);
  return mix(vec3(1.0), hue, hueAmt) * mix(1.0, 0.45 + 1.15 * l, lumAmt);
}
`

// `keep` (0…1) is how much of a surface's own glow survives the dark theme (the glazing keeps all of it).
// `flood` is how strongly the match lights fall on it inside the two bowls (0 = not at all).
function patch(mat, { pars = '', body = '', emissive = '', keep = 0, flood = 0, skyward = 1 }) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, SU)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LITE ? '#define LITE\n#define OCT 3\n' : '#define OCT 4\n'}${NOISE}\n${pars}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 nW = inverseTransformDirection(normal, viewMatrix);
        float camD = length(vViewPosition);
        vec3 vcol = diffuseColor.rgb; // the Rhino layer colour (white where the mesh carries none)
        vec3 glow = vec3(0.0);
        {
        ${body}
        }
        // the match lights: high all round the bowl, a little warm; the undersides of the roof take the light
        // that comes back up from the stands
        vec3 fl = vec3(0.0);
        ${
          flood
            ? `{
          float in1 = 1.0 - smoothstep(158.0, 172.0, length(vWP.xz * vec2(1.0, 1.12)));
          float in2 = 0.8 * (1.0 - smoothstep(84.0, 96.0, length(vWP.xz - vec2(-547.1, 23.7))));
          vec2 hc = in1 > 0.0 ? -normalize(vWP.xz + 1e-3) : -normalize(vWP.xz - vec2(-547.1, 23.7) + 1e-3);
          float face = 0.34 + 0.5 * max(nW.y, 0.0) + 0.34 * max(dot(nW.xz, hc), 0.0);
          float under = max(-nW.y, 0.0);
          in1 = max(in1, step(0.35, under) * (1.0 - smoothstep(196.0, 222.0, length(vWP.xz))));
          face *= mix(1.0, ${skyward.toFixed(1)}, smoothstep(0.1, 0.4, nW.y)); // the tops of the roof stay in the dark
          vec3 tone = mix(vec3(1.0, 0.97, 0.92) * face, vec3(1.0, 0.86, 0.70) * (0.24 + 0.22 * under), step(0.35, under));
          fl = diffuseColor.rgb * tone * uFlood * max(in1, in2) * ${flood.toFixed(2)};
        }`
            : ''
        }
        // the dark theme: every surface goes black, with a satin sheen so the forms still catch a thin
        // rim of cold light along their edges (and nothing glows red)
        diffuseColor.rgb *= 1.0 - 0.93 * uDark;
        roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor, 0.3, 0.6), uDark);
        vec3 dRim = vec3(0.42, 0.47, 0.56) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * 0.16 * uDark;
        // the dark theme: black, but for a thin amber edge and a trace of amber on the upward faces,
        // so the black forms still read against the black sky
        float aOff = uAmber * (1.0 - ${keep.toFixed(2)});
        diffuseColor.rgb *= 1.0 - 0.86 * aOff;
        vec3 aRim = vec3(0.86, 0.53, 0.24) * (pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0) * 0.05 + 0.002 * smoothstep(0.3, 0.9, nW.y)) * aOff;
        glow *= 1.0 - aOff;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += fl * (1.0 - uBlack) + glow * (1.0 - uBlack) * (1.0 - uDark) + (dRim + aRim) * (1.0 - uBlack);${emissive}`,
      )
  }
  mat.customProgramCacheKey = () => 'stadium-' + mat.name
  return mat
}

const base = (name, extra = {}) =>
  new MeshStandardMaterial({ name, color: '#ffffff', roughness: 0.96, metalness: 0, side: DoubleSide, flatShading: true, ...extra })

// ── clay: the tilted roof planes and walls ───────────────────────────────────
function clay() {
  return patch(base('clay'), {
    body: /* glsl */ `
      vec3 g; float hgt = grain3(vWP, nW, 0.55, g);
      float top = smoothstep(0.45, 0.85, nW.y);
      float fade = 1.0 - smoothstep(70.0, 420.0, camD);
      normal = normalize((viewMatrix * vec4(bumpN(nW, g, 0.07 * fade), 0.0)).xyz);
      nW = inverseTransformDirection(normal, viewMatrix);

      // rammed-earth strata: soft horizontal layers, warped by the grain
      float lay = vWP.y * 0.42 + fbm1(vWP.xz * 0.03) * 4.0 + hgt * 1.2;
      float strata = sin(lay * 6.2831) * 0.5 + 0.5;
      float coarse = fbm1(vec2(vWP.x + vWP.z, vWP.y) * 0.08);
      vec3 cLight = vec3(0.66, 0.54, 0.41);
      vec3 cMid   = vec3(0.50, 0.38, 0.28);
      vec3 cDark  = vec3(0.36, 0.25, 0.17);
      vec3 col = mix(cMid, cLight, smoothstep(0.25, 0.8, hgt * 0.7 + coarse * 0.5));
      col = mix(col, cDark, 0.38 * strata * (1.0 - top) * (0.4 + hgt));
      // wind-blown dust settles on the upward faces
      col = mix(col, vec3(0.74, 0.64, 0.50), 0.6 * top * (0.55 + 0.45 * coarse));
      // the undersides over the stands are smooth, pale plaster
      col = mix(col, vec3(0.44, 0.40, 0.35) * (0.9 + 0.2 * hgt), smoothstep(0.3, 0.6, -nW.y));
      diffuseColor.rgb = col;
      roughnessFactor = 0.97;

      // night: the walls glow from within, the roofs stay dark
      // (the lamps stand at the foot of the walls: the red climbs them and thins out toward the edge)
      float side = 1.0 - smoothstep(0.30, 0.72, nW.y);
      float low = 0.12 + 1.1 * exp(-max(vWP.y, 0.0) / 24.0);
      glow = uRed * uNight * side * low * (0.5 + 0.6 * fbm1(vWP.xz * 0.05 + vWP.y * 0.06)) * 0.8 * (col * 1.6 + 0.12);
    `,
    flood: 1.0,
    skyward: 0,
  })
}

// ── the seating bowl: deep red, filling with spectators ──────────────────────
// The people sit in the seat rows (concentric about the pitch), one every ~1.5 m, in the
// quiet colours of ordinary clothes — bone, sand, faded brick, charcoal, dusty teal, olive —
// so a full stand reads as a crowd, not as a pattern. Seen from far away (when a person is
// smaller than a pixel) they melt into an average tone rather than vanishing.
function bowl(cx = 0, cz = 0, name = 'bowl') {
  return patch(base(name), {
    body: /* glsl */ `
      vec2 bp = vWP.xz - vec2(${cx.toFixed(2)}, ${cz.toFixed(2)}); // the rows run round this stadium's own centre
      float top = smoothstep(0.2, 0.7, nW.y);
      float rr = length(bp * vec2(1.0, 1.25));
      float rows = 0.5 + 0.5 * sin(rr * 3.4);
      // concrete steps and rows of folded red seats; the people themselves are real figures (Life.jsx)
      float n = fbm1(bp * 0.5 + vWP.y * 0.3);
      vec3 conc = mix(vec3(0.22, 0.205, 0.19), vec3(0.34, 0.32, 0.295), n);
      vec3 seat = mix(vec3(0.30, 0.025, 0.03), vec3(0.42, 0.04, 0.045), 0.5 * rows + 0.5 * n);
      float slab = step(15.6, vWP.y) * step(vWP.y, 18.75) + step(31.6, vWP.y) * step(vWP.y, 34.7) + step(41.0, vWP.y) * step(vWP.y, 44.1);
      vec3 col = mix(conc, seat, top * 0.85 * (1.0 - clamp(slab, 0.0, 1.0)));
      // from far away a figure is less than a pixel: the full stand then has the mean colour of its crowd,
      // broken up by a fine grain
      float far = smoothstep(240.0, 900.0, camD) * uCrowd * top;
      ${name === 'bowl' ? 'vec3 mean = vWP.y > 44.0 ? vec3(0.60, 0.02, 0.03) : vWP.y > 18.9 ? vec3(0.66, 0.65, 0.63) : vec3(0.03);' : 'vec3 mean = mix(vec3(0.52, 0.045, 0.05), vec3(0.70, 0.66, 0.62), step(0.5, h21(floor(bp / 1.6))));'}
      col = mix(col, mean, far * 0.8);
      float yy = vWP.y;
      col *= 1.0 - 0.5 * smoothstep(9.0, 15.9, yy) * step(yy, 17.0) - 0.5 * smoothstep(25.0, 31.8, yy) * step(yy, 33.4) - 0.42 * smoothstep(37.0, 41.2, yy) * step(yy, 43.0) - 0.4 * smoothstep(50.0, 66.0, yy);
      diffuseColor.rgb = col;
      roughnessFactor = 0.9;
      glow = uRed * uNight * 0.035 * (0.4 + 0.6 * rows);
    `,
    flood: 1.05,
  })
}

// ── the glazing: black by day, lit from inside by night ──────────────────────
// Black glass with only a faint sheen of sky at grazing angles; once the red night comes it lights
// up from within in one even colour (no panes, no mullions, no lines — just a soft drift of
// brightness across the facade).
const GLASS_LIT = 'vec3(1.0, 0.66, 0.36)' // the warm rooms behind the glass, as in the project's own night render
const GLASS_AMBER = 'vec3(0.95, 0.5, 0.17)' // the dark theme: the glazing lit in an earth-amber, the one colour besides black
function glass() {
  return patch(base('glass', { roughness: 0.08, metalness: 0.3 }), {
    body: /* glsl */ `
      vec3 V = normalize(vViewPosition);
      float fres = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.6);

      float flat_ = step(0.72, abs(nW.y));
      vec2 tg = vec2(-nW.z, nW.x); float tl = length(tg);
      tg = tl > 0.12 ? tg / tl : vec2(1.0, 0.0);
      float along = mix(dot(vWP.xz, tg), vWP.x, flat_);
      float up = mix(vWP.y, vWP.z, flat_);
      float drift = fbm1(vec2(along * 0.035, up * 0.05) + 4.0);

      diffuseColor.rgb = vec3(0.010, 0.010, 0.012);
      roughnessFactor = 0.08;

      vec3 sky = mix(uSkyH, uSkyZ, 0.25 + 0.6 * clamp(vWP.y / 70.0, 0.0, 1.0));
      float lit = smoothstep(0.2, 0.95, uNight);
      glow = sky * (0.012 + 0.2 * fres) * (1.0 - 0.6 * lit)
           + mix(${GLASS_LIT}, ${GLASS_AMBER}, uAmber) * lit * (0.30 + 0.62 * drift) * (0.62 + 0.5 * exp(-max(vWP.y, 0.0) / 30.0)) * (0.9 + 0.1 * (1.0 - fres)) * (1.0 - 0.5 * uAmber);
    `,
    keep: 1,
  })
}

// ── the lettering on the facade ──────────────────────────────────────────────
function lettering() {
  return patch(base('text'), {
    body: /* glsl */ `
      diffuseColor.rgb = vec3(0.82, 0.72, 0.58);
      glow = mix(vec3(1.0, 0.86, 0.68), vec3(0.95, 0.58, 0.25), uAmber) * uNight * 1.7;
    `,
    keep: 0.9,
  })
}

// ── the pitch: sage turf with soft mown bands and faint chalk, in a margin of dry clay ───
// (105 × 68 m, long axis along x, centred on the middle of the bowl floor)
// centre and long axis come from the architect's own pitch outline (GRAS STAD): the main stadium's is turned 15.2° from the x axis
function pitch(cx = -0.45, cz = 0.0, ax = 0.965, az = -0.2622, name = 'pitch') {
  return patch(base(name, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
    body: /* glsl */ `
      vec2 q0 = vWP.xz - vec2(${cx.toFixed(2)}, ${cz.toFixed(2)});
      const vec2 AX = vec2(${ax.toFixed(4)}, ${az.toFixed(4)});
      vec2 q = vec2(dot(q0, AX), dot(q0, vec2(-AX.y, AX.x)));
      float n = fbm1(vWP.xz * 0.7); float n2 = fbm1(vWP.xz * 3.5);
      float band = step(0.5, fract(q.x / 15.0));
      vec3 turf = mix(vec3(0.075, 0.175, 0.045), vec3(0.108, 0.235, 0.060), band) * (0.86 + 0.24 * n) * (0.9 + 0.2 * n2);
      float wear = exp(-pow(length((abs(q) - vec2(47.0, 0.0)) / vec2(5.0, 4.0)), 2.0)) + 0.5 * exp(-pow(length(q) / 5.0, 2.0));
      turf = mix(turf, vec3(0.24, 0.24, 0.10), 0.35 * clamp(wear, 0.0, 1.0) * (0.5 + n));
      vec3 earth = mix(vec3(0.20, 0.17, 0.145), vec3(0.27, 0.235, 0.20), n) * (0.94 + 0.1 * n2);

      vec2 dq = abs(q) - vec2(57.0, 39.0);
      float sdT = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0);
      float turfM = 1.0 - smoothstep(-0.8, 0.8, sdT);
      // the running track: brick-red, eight lanes
      vec2 dt = abs(q) - vec2(44.0, 26.0);
      float sdR = length(max(dt, 0.0)) + min(max(dt.x, dt.y), 0.0) - 17.0;
      float trackM = smoothstep(0.0, 0.3, sdR) * (1.0 - smoothstep(9.8, 10.1, sdR)) * (1.0 - turfM);
      vec3 track = vec3(0.34, 0.075, 0.045) * (0.86 + 0.2 * n) * (0.94 + 0.12 * n2);
      float lw = max(0.05, fwidth(sdR) * 0.7);
      float lane = 1.0 - smoothstep(lw * 0.5, lw * 1.4, abs(fract(sdR / 1.22 + 0.5) - 0.5) * 1.22);
      track = mix(track, vec3(0.8), lane * 0.55 * min(1.0, 0.07 / lw + 0.25));
      vec3 col = mix(mix(earth, track, trackM), turf, turfM);

      // chalk lines (FIFA proportions)
      float w = max(0.3, fwidth(q.x) * 0.85);
      vec2 d0 = abs(q) - vec2(52.5, 34.0);
      float L = abs(length(max(d0, 0.0)) + min(max(d0.x, d0.y), 0.0));
      L = min(L, abs(q.x));                                  // halfway line
      L = min(L, abs(length(q) - 9.15));                     // centre circle
      float spot = length(q) - 0.35;
      for (int i = 0; i < 2; i++) {
        float sg = i == 0 ? -1.0 : 1.0;
        vec2 pa = q - vec2(sg * 44.25, 0.0);                 // penalty area 16.5 x 40.3
        vec2 da = abs(pa) - vec2(8.25, 20.15);
        L = min(L, abs(length(max(da, 0.0)) + min(max(da.x, da.y), 0.0)));
        vec2 pg = q - vec2(sg * 49.75, 0.0);                 // goal area 5.5 x 18.3
        vec2 dg = abs(pg) - vec2(2.75, 9.15);
        L = min(L, abs(length(max(dg, 0.0)) + min(max(dg.x, dg.y), 0.0)));
        float arc = abs(length(q - vec2(sg * 41.5, 0.0)) - 9.15);
        L = min(L, arc + (sg * q.x > 36.0 ? 100.0 : 0.0));   // the "D" outside the area
        spot = min(spot, length(q - vec2(sg * 41.5, 0.0)) - 0.35);
      }
      float line = (1.0 - smoothstep(w * 0.55, w * 1.15, L)) + (1.0 - smoothstep(0.0, w * 0.6, spot));
      float mark = clamp(line, 0.0, 1.0) * turfM;
      col = mix(col, vec3(0.72, 0.72, 0.68), mark * 0.8);

      // the dark theme: black turf, and only the markings and the faint mown bands lit, in the one amber
      float dkP = uAmber * (1.0 - smoothstep(0.35, 0.8, uFlood));
      diffuseColor.rgb = mix(col, vec3(0.008, 0.006, 0.004), dkP);
      roughnessFactor = 0.95;
      // by night the pitch keeps a dim, even light of its own, and a trace of the red
      vec3 gNight = col * uNight * 0.06;
      vec3 gDark = vec3(0.95, 0.5, 0.17) * (0.9 * mark + 0.07 * turfM * (0.55 + 0.45 * band));
      glow = mix(gNight, gDark, dkP);
    `,
    keep: 1,
    flood: 1.0,
  })
}

// ── ground: dry earth, dunes of fine ripple, a red wash at night ─────────────
function ground() {
  return patch(base('ground'), {
    body: /* glsl */ `
      vec3 g; float hgt = grain3(vWP, nW, 0.9, g);
      float fade = 1.0 - smoothstep(40.0, 300.0, camD);
      normal = normalize((viewMatrix * vec4(bumpN(nW, g, 0.12 * fade), 0.0)).xyz);
      float big = fbm1(vWP.xz * 0.0035);
      float mid = fbm1(vWP.xz * 0.025 + 3.0);
      vec3 sandA = vec3(0.78, 0.64, 0.46), sandB = vec3(0.6, 0.46, 0.33), sandC = vec3(0.47, 0.35, 0.26);
      vec3 col = mix(sandB, sandA, smoothstep(0.2, 0.85, mid * 0.7 + hgt * 0.4));
      col = mix(col, sandC, smoothstep(0.35, 0.8, big) * 0.65);
      col *= layerTint(vcol, 0.5, 0.3);
      diffuseColor.rgb = col;
      roughnessFactor = 1.0;
      float near = exp(-pow(length(vWP.xz) / (320.0 * uReach), 2.0));
      glow = uRed * uNight * near * near * 0.05 * (0.5 + 0.5 * mid);
    `,
  })
}

// ── the coloured spheres of the model: they keep the colours the architect gave them ──────────────
function beads() {
  return patch(base('beads', { roughness: 0.55 }), {
    body: /* glsl */ `
      diffuseColor.rgb = vcol;
      roughnessFactor = 0.55;
      glow = vcol * uNight * 0.5;
    `,
  })
}

// ── planting: dry olive and straw ────────────────────────────────────────────
function grass() {
  return patch(base('grass'), {
    body: /* glsl */ `
      float n = fbm1(vWP.xz * 0.05); float n2 = fbm1(vWP.xz * 0.6);
      vec3 col = mix(vec3(0.17, 0.175, 0.09), vec3(0.37, 0.31, 0.17), smoothstep(0.3, 0.8, n));
      col *= 0.88 + 0.24 * n2;
      col *= layerTint(vcol, 0.7, 0.2);
      diffuseColor.rgb = col;
      roughnessFactor = 1.0;
      float near = exp(-pow(length(vWP.xz) / (320.0 * uReach), 2.0));
      glow = uRed * uNight * near * near * 0.02;
    `,
  })
}

// ── paths and roads: dark, dusty earth ───────────────────────────────────────
function paving() {
  return patch(base('paving'), {
    body: /* glsl */ `
      float n = fbm1(vWP.xz * 0.15);
      vec3 col = mix(vec3(0.20, 0.16, 0.13), vec3(0.31, 0.25, 0.19), n);
      diffuseColor.rgb = col * layerTint(vcol, 0.85, 0.3);
      roughnessFactor = 0.95;
      float near = exp(-pow(length(vWP.xz) / (320.0 * uReach), 2.0));
      glow = (uRed * 0.05 + vec3(1.0, 0.7, 0.42) * 0.035) * uNight * near;
    `,
  })
}

// ── the river: dark, still, carrying the sky — and the red of the night ──────
function water() {
  return patch(base('water', { roughness: 0.07 }), {
    body: /* glsl */ `
      // two sets of ripples crossing each other, and a slow swell that can still be read from far away
      vec2 q = vWP.xz * 0.20 + vec2(uTime * 0.10, uTime * 0.06);
      vec3 r1 = fbmd(q); vec3 r2 = fbmd(q * 2.6 - uTime * 0.13);
      vec3 r3 = noised(vWP.xz * vec2(0.035, 0.06) + uTime * 0.05);
      float nearW = 1.0 - smoothstep(80.0, 700.0, camD);
      vec2 sl = (r1.yz * 0.6 + r2.yz * 0.55) * nearW + r3.yz * 0.35;
      vec3 wn = normalize(vec3(-sl.x * 0.11, 1.0, -sl.y * 0.11));
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      nW = wn;
      vec3 V = normalize(cameraPosition - vWP);
      float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(wn, V), 0.0, 1.0), 5.0);
      float lum = clamp(dot(uSkyH, vec3(0.33)) * 1.6, 0.0, 1.0);
      vec3 deep = mix(vec3(0.006, 0.010, 0.012), vec3(0.030, 0.105, 0.108), lum); // clear, green-blue river water by day
      diffuseColor.rgb = deep * 0.5;
      roughnessFactor = 0.12;
      // the real reflection: the world drawn upside down, broken up by the ripples
      vec4 rp = uReflM * vec4(vWP, 1.0);
      vec2 ru = rp.xy / rp.w + sl * vec2(0.020, 0.045) / (1.0 + camD / 260.0);
      float st = 0.010;
      vec3 mir = (texture2D(uRefl, ru).rgb * 2.0 + texture2D(uRefl, ru + vec2(0.0, st)).rgb + texture2D(uRefl, ru - vec2(0.0, st)).rgb) * 0.25;
      vec3 R = reflect(-V, wn);
      vec3 plain = mix(uSkyH, uSkyZ, clamp(R.y * 1.6, 0.0, 1.0));
      vec3 refl = mix(plain, mir, uReflOn);
      // the lit bowl laid on the water as a long, broken track of light
      vec3 toL = normalize(vec3(0.0, 85.0, 0.0) - vWP);
      float tr = pow(max(dot(normalize(vec3(R.x, R.y * 0.55, R.z)), normalize(vec3(toL.x, toL.y * 0.55, toL.z))), 0.0), 90.0);
      float glint = smoothstep(0.55, 0.95, r2.x * 0.6 + r1.x * 0.6) * nearW + 0.4;
      vec3 track = vec3(1.0, 0.72, 0.42) * tr * glint * uFlood * 2.2 * (1.0 - lum);
      // a thin line of light on the crests, so the surface is always seen to be water
      float crest = smoothstep(0.62, 0.86, r1.x * 0.55 + r2.x * 0.55) * nearW;
      glow = refl * clamp(fres * 1.15 + mix(0.34, 0.06, lum), 0.0, 1.0) + deep * mix(0.5, 0.85, lum) + track + (uSkyH * 0.25 + vec3(0.030, 0.027, 0.023)) * crest * 0.5;
    `,
    keep: 1,
  })
}


// ── the plaza, steps and plastered walls around the stadium: pale, dusty lime-plaster ──
function plaza() {
  return patch(base('stone'), {
    body: /* glsl */ `
      vec3 g; float hgt = grain3(vWP, nW, 0.8, g);
      float fade = 1.0 - smoothstep(50.0, 320.0, camD);
      normal = normalize((viewMatrix * vec4(bumpN(nW, g, 0.06 * fade), 0.0)).xyz);
      nW = inverseTransformDirection(normal, viewMatrix);
      float n = fbm1(vWP.xz * 0.09 + vWP.y * 0.05);
      float top = smoothstep(0.4, 0.85, nW.y);
      vec3 col = mix(vec3(0.60, 0.50, 0.38), vec3(0.74, 0.65, 0.52), smoothstep(0.2, 0.8, n * 0.7 + hgt * 0.4));
      col = mix(col, vec3(0.78, 0.69, 0.56), 0.35 * top);
      col *= layerTint(vcol, 0.45, 0.2);
      diffuseColor.rgb = col;
      roughnessFactor = 0.96;
      float near = exp(-pow(length(vWP.xz) / (320.0 * uReach), 2.0));
      float side = 1.0 - smoothstep(0.3, 0.72, nW.y);
      glow = (uRed * (0.03 + 0.28 * side) + vec3(1.0, 0.72, 0.46) * 0.06) * uNight * near * (0.6 + 0.6 * n);
    `,
  })
}

// ── the entrances: dark, deep-set openings in the bowl's skin ────────────────
function doors() {
  return patch(base('doors'), {
    body: /* glsl */ `
      float n = fbm1(vWP.xz * 0.6 + vWP.y * 0.3);
      vec3 col = mix(vec3(0.10, 0.07, 0.05), vec3(0.19, 0.13, 0.09), n);
      diffuseColor.rgb = col;
      roughnessFactor = 0.85;
      // by night a warm light spills out of the entrances
      glow = vec3(1.0, 0.55, 0.28) * uNight * (0.35 + 0.35 * n);
    `,
  })
}

// ── the surrounding blocks of the city: plain earth masses in the haze ───────
function blocks() {
  return patch(base('blocks'), {
    body: /* glsl */ `
      float n = fbm1(vWP.xz * 0.05 + vWP.y * 0.12);
      float top = smoothstep(0.5, 0.9, nW.y);
      vec3 col = mix(vec3(0.50, 0.40, 0.30), vec3(0.66, 0.55, 0.42), n);
      col = mix(col, vec3(0.72, 0.62, 0.48), 0.5 * top);
      diffuseColor.rgb = col;
      roughnessFactor = 1.0;
      float near = exp(-pow(length(vWP.xz) / 520.0, 2.0));
      glow = uRed * uNight * near * 0.1;
    `,
  })
}

export function createMaterials() {
  return {
    roof: clay(), bowl: bowl(), bowl2: bowl(-547.1, 23.7, 'bowl2'), wall: glass(), pitch: pitch(),
    pitch2: pitch(-547.1, 23.7, 0.9877, -0.1563, 'pitch2'), text: lettering(), ground: ground(), grass: grass(),
    paving: paving(), poles: paving(), beads: beads(), water: water(), stone: plaza(), doors: doors(), blocks: blocks(),
  }
}

export const SUN_DIR = new Vector3()
