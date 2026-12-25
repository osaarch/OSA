import { useSyncExternalStore } from 'react'

// ─────────────────────────────────────────────────────────────────────────────
//  THEMES     one switch, two ways to see the site, the Malwiya and the stadium:
//    dark   black, and a warm earth-toned light: the Malwiya alone is lit, and only the stadium's glazing glows
//    day    white, with earth and sand in the late-afternoon light
//  `dark.v` is the eased 0 → 1 mix the scenes read every frame; `dark.on` is the choice.
// ─────────────────────────────────────────────────────────────────────────────
export const THEMES = ['day', 'dark']
const KEY = 'osa-theme'
const DEFAULT = 'dark' // a first-time visitor, or a saved choice that no longer exists

const read = () => {
  try {
    const t = new URLSearchParams(window.location.search).get('theme')
    if (THEMES.includes(t)) return t
  } catch (e) {
    /* no URL to read */
  }
  try {
    const t = localStorage.getItem(KEY)
    return THEMES.includes(t) ? t : DEFAULT
  } catch (e) {
    return DEFAULT
  }
}

let snap = read()
export const dark = { on: snap === 'dark', v: snap === 'dark' ? 1 : 0, t: 0 }

const listeners = new Set()
const mark = () => {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('is-dark', dark.on)
}
mark()

export function setTheme(name) {
  if (!THEMES.includes(name)) return
  dark.on = name === 'dark'
  snap = name
  try {
    localStorage.setItem(KEY, name)
  } catch (e) {
    /* storage may be unavailable */
  }
  mark()
  listeners.forEach((l) => l())
}

export const toggleTheme = () => setTheme(snap === 'dark' ? 'day' : 'dark')

// is the theme still easing in or out? (the frame loops keep drawing while it is)
export const themeBusy = () => dark.v !== (dark.on ? 1 : 0)

// Called by every frame loop; time-based so several callers in one frame step it only once.
export function stepTheme() {
  const now = performance.now()
  const dt = Math.min(0.1, Math.max(0, (now - (dark.t || now)) / 1000))
  dark.t = now
  const target = dark.on ? 1 : 0
  if (dark.v !== target) {
    dark.v += (target - dark.v) * (1 - Math.exp(-dt * 1.7))
    if (Math.abs(target - dark.v) < 0.002) dark.v = target
  }
  return dark.v
}

const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
// the name of the theme ('day' | 'dark')
export function useTheme() {
  return useSyncExternalStore(subscribe, () => snap)
}
