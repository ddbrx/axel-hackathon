export type AxelState =
  | 'idle'
  | 'listening'
  | 'chirp-detected'
  | 'exchanging'
  | 'connected'
  | 'thinking'
  | 'responding'

export interface SpiritSettingsSlice {
  color1: string
  color2: string
  speed: number
  attraction: number
  idleAttraction: number
  idleRadius: number
  radius: number
  pointSize: number
  dieSpeed: number
  curlSize: number
  followMouse: boolean
  idleNdcX: number
  idleNdcY: number
  backgroundColor: string
  fogDensity: number
}

const BASE: SpiritSettingsSlice = {
  color1: '#3a3a4a',
  color2: '#8888aa',
  speed: 0.6,
  attraction: 0.4,
  idleAttraction: 0.2,
  idleRadius: 2.5,
  radius: 0.8,
  pointSize: 4000,
  dieSpeed: 0.015,
  curlSize: 0.02,
  followMouse: false,
  idleNdcX: 0,
  idleNdcY: 0,
  backgroundColor: '#0b0b0f',
  fogDensity: 0.001,
}

// Each persona has its own "resting" palette. After pair they converge.
export const PERSONA_RESTING: Record<'phone' | 'laptop' | 'home', { color1: string; color2: string }> = {
  phone:  { color1: '#3a2a4a', color2: '#ffadad' },  // warm pink/violet
  laptop: { color1: '#2a3a4a', color2: '#8888aa' },  // cool blue/violet
  home:   { color1: '#2a4a3a', color2: '#caffbf' },  // warm green
}

export const CONVERGED = { color1: '#caffbf', color2: '#ffd6a5' } as const

export function settingsFor(
  state: AxelState,
  persona: 'phone' | 'laptop' | 'home',
  isConverged: boolean,
): SpiritSettingsSlice {
  const resting = PERSONA_RESTING[persona]
  const palette = isConverged ? CONVERGED : resting

  switch (state) {
    case 'idle':
      return { ...BASE, ...palette, speed: 0.6, attraction: 0.4, idleRadius: 2.5, pointSize: 4000 }

    case 'listening':
      return { ...BASE, ...palette, color2: '#a0c4ff', speed: 1.2, attraction: 0.2, idleAttraction: 0.1, idleRadius: 3.5, pointSize: 4500 }

    case 'chirp-detected':
      return { ...BASE, color1: '#ffffff', color2: '#a0c4ff', speed: 2.5, attraction: 1.5, idleAttraction: 0.05, idleRadius: 1.0, pointSize: 6000 }

    case 'exchanging':
      return { ...BASE, color1: '#a0c4ff', color2: '#ffd6a5', speed: 1.8, attraction: 0.8, idleAttraction: 0.4, idleRadius: 2.0, pointSize: 5000 }

    case 'connected':
      return { ...BASE, ...palette, speed: 1.0, attraction: 1.2, idleAttraction: 0.6, idleRadius: 1.8, pointSize: 5000 }

    case 'thinking':
      return { ...BASE, ...palette, color1: '#ffd6a5', color2: '#ffadad', speed: 0.4, attraction: 2.0, idleAttraction: 1.0, idleRadius: 0.8, pointSize: 5500 }

    case 'responding':
      return { ...BASE, ...palette, color1: '#ffffff', color2: '#caffbf', speed: 1.5, attraction: 1.0, idleAttraction: 0.5, idleRadius: 1.5, pointSize: 5500 }
  }
}

// Hex color lerp helper for animating settings between states.
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(v).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t)
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function lerpSettings(a: SpiritSettingsSlice, b: SpiritSettingsSlice, t: number): SpiritSettingsSlice {
  return {
    color1: lerpColor(a.color1, b.color1, t),
    color2: lerpColor(a.color2, b.color2, t),
    backgroundColor: lerpColor(a.backgroundColor, b.backgroundColor, t),
    speed: lerpNum(a.speed, b.speed, t),
    attraction: lerpNum(a.attraction, b.attraction, t),
    idleAttraction: lerpNum(a.idleAttraction, b.idleAttraction, t),
    idleRadius: lerpNum(a.idleRadius, b.idleRadius, t),
    radius: lerpNum(a.radius, b.radius, t),
    pointSize: lerpNum(a.pointSize, b.pointSize, t),
    dieSpeed: lerpNum(a.dieSpeed, b.dieSpeed, t),
    curlSize: lerpNum(a.curlSize, b.curlSize, t),
    fogDensity: lerpNum(a.fogDensity, b.fogDensity, t),
    followMouse: b.followMouse,
    idleNdcX: lerpNum(a.idleNdcX, b.idleNdcX, t),
    idleNdcY: lerpNum(a.idleNdcY, b.idleNdcY, t),
  }
}
