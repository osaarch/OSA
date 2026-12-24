import { monotone } from '../../journey'

// ─────────────────────────────────────────────────────────────────────────────
//  THE STADIUM'S CAMERA PATH — a pure function of progress u ∈ [0,1], so scrolling
//  back replays it exactly in reverse. The model is centred on the bowl (x=0, z=0);
//  the roof planes rise to ~100 m and the whole composition spans ~600 m.
//
//  Position = (sinθ · r, h, cosθ · r)      Look-at = (0, ty, 0)
//
//    0.00 – 0.10   far, long lens: the whole site — river, plazas, palm groves — small in the haze,
//                  then drawing in
//    0.10 – 0.62   the approach, in one full turn around the stadium
//    0.60 – 0.70   it climbs over the tilted roof planes and drops through the open roof
//    0.70 – 0.76   down to the grass, a few metres from the players
//    0.76 – 0.85   up over the heads of the crowd, until it stands square to the great flag opposite
//    0.85 – 0.95   the zoom out: up through the opening, back and away, until the full stadium is a bright
//                  bowl in the whole site — both stadiums, the river, the plazas, the palm groves
//    0.95 – 0.985  the light goes out over the site, and the logo comes up out of the black
// ─────────────────────────────────────────────────────────────────────────────
const U = [0.0, 0.1, 0.22, 0.36, 0.5, 0.585, 0.645, 0.695, 0.735, 0.785, 0.84, 0.885, 0.95, 1.0]
const R = [1500, 1200, 850, 570, 400, 270, 105, 46, 47, 88, 89, 112, 1000, 1200]
const H = [290, 250, 195, 140, 112, 140, 150, 48, 7, 30, 33, 185, 950, 1050]
const TY = [18, 20, 24, 28, 32, 34, 20, 8, 4, 19, 19, 6, 0, 0]
// at the end the camera looks over the whole site, between the two stadiums, not at the bowl
const TX = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -140, -260]
const TZ = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10, 20]
const FOV = [24, 25, 28, 32, 36, 41, 50, 58, 54, 62, 58, 50, 40, 38]

const lnR = monotone(
  U,
  R.map((r) => Math.log(r)),
)
const hOf = monotone(U, H)
const tyOf = monotone(U, TY)
const txOf = monotone(U, TX)
const tzOf = monotone(U, TZ)
const fovOf = monotone(U, FOV)

// the journey starts facing the lettering on the tall facade (the −z side of the model)
export const ORBIT_START = 3.41
export const ORBIT_TOTAL = Math.PI * 2 + 0.35

// one full turn, timed so that it closes (2π) exactly while the camera is over the stand facing the flag
const turned = monotone([0, 0.1, 0.22, 0.36, 0.5, 0.62, 0.735, 0.785, 0.84, 1.0], [0, 0.36, 1.02, 2.1, 3.4, 4.6, 5.72, 6.02, 6.27, ORBIT_TOTAL])
export function orbitAngle(u) {
  return ORBIT_START + turned(u)
}

export function samplePath(u, out) {
  const r = Math.exp(lnR(u))
  const th = orbitAngle(u)
  out.theta = th
  out.r = r
  out.x = Math.sin(th) * r
  out.z = Math.cos(th) * r
  out.y = hOf(u)
  out.ty = tyOf(u)
  out.tx = txOf(u)
  out.tz = tzOf(u)
  out.fov = fovOf(u)
  return out
}
