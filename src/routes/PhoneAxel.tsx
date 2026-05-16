import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useGgwave, unlockAudio } from '../pairing/useGgwave'
import { usePairingSocket } from '../pairing/usePairingSocket'
import { makeRoomCode } from '../pairing/protocol'
import AxelSpirit from '../spirit/AxelSpirit'
import type { AxelState } from '../spirit/spiritStates'
import DebugHud from '../ui/DebugHud'

export default function PhoneAxel() {
  const identity = (typeof window !== 'undefined' ? window.location.hash.slice(1) : '') || 'guest'

  const codeRef = useRef<string>(makeRoomCode())
  const code = codeRef.current

  const gg = useGgwave()
  const ws = usePairingSocket({ role: 'phone', persona: 'phone', identity, code })

  const [chirping, setChirping] = useState(false)
  const [chirped, setChirped] = useState(false)

  const findLaptop = useCallback(async () => {
    await unlockAudio()
    setChirping(true)
    try {
      await gg.transmit(code, 'audible-fast', 15)
      setChirped(true)
    } finally {
      setChirping(false)
    }
  }, [code, gg])

  const state: AxelState = useMemo(() => {
    if (ws.paired) return 'connected'
    if (chirping) return 'chirp-detected'
    if (chirped) return 'listening'
    return 'idle'
  }, [ws.paired, chirping, chirped])

  // dummy effect kept to silence imports
  useEffect(() => {}, [])

  return (
    <>
      <AxelSpirit
        state={state}
        persona="phone"
        isConverged={ws.paired}
        isPhone
      />

      <main style={{
        position: 'relative', zIndex: 10, minHeight: '100dvh', display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end',
        gap: 24, padding: 40, pointerEvents: 'none',
      }}>
        <div style={{ textAlign: 'center', pointerEvents: 'auto' }}>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>phone-Axel</p>
          <h1 style={{ margin: '8px 0 6px', fontSize: 22, fontWeight: 500 }}>{state}</h1>
          {ws.paired && ws.peers.length > 0 && (
            <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--accent)', letterSpacing: '0.04em' }}>
              ↔ paired with {ws.peers.map((p) => `${p.persona}-Axel`).join(', ')}
            </p>
          )}
          {ws.paired ? (
            <button
              onClick={() => ws.leave()}
              style={{ minWidth: 220, background: 'rgba(255, 173, 173, 0.14)' }}
            >
              Walk away
            </button>
          ) : (
            <button
              onClick={findLaptop}
              disabled={!gg.ready || chirping}
              style={{ minWidth: 220 }}
            >
              {chirping ? 'chirping…' : chirped ? 're-chirp' : 'Find my laptop'}
            </button>
          )}
          {!gg.ready && <p style={{ color: 'var(--muted)', fontSize: 13 }}>loading audio engine…</p>}
          {gg.error && <p style={{ color: '#ffadad', fontSize: 13 }}>{gg.error}</p>}
        </div>
      </main>

      <DebugHud rows={[
        { label: 'identity', value: identity },
        { label: 'code', value: code },
        { label: 'ws', value: ws.connected ? 'open' : 'closed' },
        { label: 'gg.ready', value: String(gg.ready) },
        { label: 'paired', value: String(ws.paired) },
        { label: 'state', value: state },
      ]} />
    </>
  )
}
