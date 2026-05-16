import { useEffect, useMemo, useRef, useState } from 'react'
import { TheSpirit } from './TheSpirit'
import { lerpSettings, settingsFor, type AxelState, type SpiritSettingsSlice } from './spiritStates'
import type { Persona } from '../pairing/protocol'

interface Props {
  state: AxelState
  persona: Persona
  isConverged: boolean
  isPhone?: boolean
  transitionMs?: number
  // Optional override applied for convergence flips (pair/unpair) so the
  // color drift reads as a deliberate beat instead of a snappy state change.
  convergeTransitionMs?: number
  // pulse: brief "kick" applied on top of base state, e.g. on chirp detection
  pulse?: { color1?: string; color2?: string; pointSize?: number; speed?: number; key?: string | number } | null
}

export default function AxelSpirit({
  state,
  persona,
  isConverged,
  isPhone,
  transitionMs = 700,
  convergeTransitionMs = 2200,
  pulse,
}: Props) {
  const target = useMemo(() => settingsFor(state, persona, isConverged), [state, persona, isConverged])
  const [current, setCurrent] = useState<SpiritSettingsSlice>(target)
  const fromRef = useRef<SpiritSettingsSlice>(target)
  const toRef = useRef<SpiritSettingsSlice>(target)
  const startRef = useRef<number>(performance.now())
  const durationRef = useRef<number>(transitionMs)
  const lastConvergedRef = useRef<boolean>(isConverged)

  useEffect(() => {
    // If convergence flipped this update, use the slow drift duration.
    const convergeChanged = isConverged !== lastConvergedRef.current
    durationRef.current = convergeChanged ? convergeTransitionMs : transitionMs
    lastConvergedRef.current = isConverged
    fromRef.current = current
    toRef.current = target
    startRef.current = performance.now()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, isConverged, convergeTransitionMs, transitionMs])

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const t = Math.min(1, (performance.now() - startRef.current) / durationRef.current)
      const e = 1 - Math.pow(1 - t, 3) // easeOutCubic
      setCurrent(lerpSettings(fromRef.current, toRef.current, e))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])

  // Apply pulse on top of current (additive on top of the lerped base)
  const withPulse: SpiritSettingsSlice = useMemo(() => {
    if (!pulse) return current
    return {
      ...current,
      color1: pulse.color1 ?? current.color1,
      color2: pulse.color2 ?? current.color2,
      pointSize: pulse.pointSize ?? current.pointSize,
      speed: pulse.speed ?? current.speed,
    }
  }, [current, pulse])

  const phoneOverrides = isPhone
    ? { textureWidth: 128, textureHeight: 128, pointSize: Math.min(withPulse.pointSize, 2500) }
    : {}

  return (
    <TheSpirit
      settings={{
        ...withPulse,
        ...phoneOverrides,
        useTriangleParticles: false,
        followMouse: false,
        cloudShape: 'sphere',
        particleShape: 'circle',
      }}
    />
  )
}
