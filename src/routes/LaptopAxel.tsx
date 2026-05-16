import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { unlockAudio, useGgwave } from '../pairing/useGgwave'
import { usePairingSocket } from '../pairing/usePairingSocket'
import AxelSpirit from '../spirit/AxelSpirit'
import type { AxelState } from '../spirit/spiritStates'
import DebugHud from '../ui/DebugHud'
import ChatPanel from '../ui/ChatPanel'

const CODE_PATTERN = /^[A-Z0-9]{6}$/

export default function LaptopAxel() {
  const identity = (typeof window !== 'undefined' ? window.location.hash.slice(1) : '') || 'guest'

  const gg = useGgwave()
  const ws = usePairingSocket({ role: 'laptop', persona: 'laptop', identity })
  const [armed, setArmed] = useState(false)
  const [lastHeard, setLastHeard] = useState<string | null>(null)
  const [pulseActive, setPulseActive] = useState(false)
  const pulseTimerRef = useRef<number | null>(null)

  // chat / response state
  const [response, setResponse] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [responseDone, setResponseDone] = useState(false)
  const [thinking, setThinking] = useState(false)

  const arm = useCallback(async () => {
    await unlockAudio()
    await gg.startListening()
    setArmed(true)
  }, [gg])

  // ggwave decode → pair attempt
  useEffect(() => {
    return gg.onDecode((text) => {
      const trimmed = text.trim()
      setLastHeard(trimmed)
      if (CODE_PATTERN.test(trimmed)) {
        console.log(`[laptop] heard code ${trimmed} → sending pair`)
        ws.send({ type: 'pair', identity, code: trimmed })
        setPulseActive(true)
        if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = window.setTimeout(() => setPulseActive(false), 700)
      }
    })
  }, [gg, ws, identity])

  // listen for streaming responses from server
  useEffect(() => {
    return ws.onMessage((m) => {
      if (m.type === 'response') {
        if (!m.done) {
          setStreaming(true)
          setThinking(false)
          setResponse((prev) => prev + m.text)
        } else {
          setStreaming(false)
          setResponseDone(true)
        }
      }
    })
  }, [ws])

  // Reset response/thinking when the pair is lost so re-demos read clean
  useEffect(() => {
    if (!ws.paired) {
      setResponse('')
      setStreaming(false)
      setResponseDone(false)
      setThinking(false)
    }
  }, [ws.paired])

  const submitQuery = useCallback((text: string) => {
    setResponse('')
    setResponseDone(false)
    setThinking(true)
    setStreaming(false)
    ws.send({ type: 'query', from: 'laptop', text })
  }, [ws])

  const state: AxelState = useMemo(() => {
    if (streaming) return 'responding'
    if (thinking) return 'thinking'
    if (ws.paired && pulseActive) return 'chirp-detected'
    if (ws.paired) return 'connected'
    if (pulseActive) return 'chirp-detected'
    if (armed && gg.listening) return 'listening'
    return 'idle'
  }, [streaming, thinking, ws.paired, pulseActive, armed, gg.listening])

  return (
    <>
      <AxelSpirit state={state} persona="laptop" isConverged={ws.paired} />

      <main style={{
        position: 'relative', zIndex: 10, minHeight: '100dvh', display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end',
        gap: 24, padding: 32, pointerEvents: 'none',
      }}>
        <div style={{ textAlign: 'center', pointerEvents: 'auto' }}>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            laptop-Axel
          </p>
          <h1 style={{ margin: '8px 0 6px', fontSize: 22, fontWeight: 500 }}>{state}</h1>
          {ws.paired && ws.peers.length > 0 && (
            <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--accent)', letterSpacing: '0.04em' }}>
              ↔ paired with {ws.peers.map((p) => `${p.persona}-Axel`).join(', ')}
            </p>
          )}

          {!armed && (
            <button onClick={arm} disabled={!gg.ready} style={{ minWidth: 220 }}>
              {gg.ready ? 'Start listening' : 'loading…'}
            </button>
          )}

          {gg.error && <p style={{ color: '#ffadad', fontSize: 13 }}>{gg.error}</p>}
        </div>

        {armed && (
          <ChatPanel
            enabled={ws.paired}
            onSubmit={submitQuery}
            response={response}
            streaming={streaming}
            done={responseDone}
            voice
          />
        )}
      </main>

      <DebugHud rows={[
        { label: 'identity', value: identity },
        { label: 'ws', value: ws.connected ? 'open' : 'closed' },
        { label: 'gg.ready', value: String(gg.ready) },
        { label: 'listening', value: String(gg.listening) },
        { label: 'paired', value: String(ws.paired) },
        { label: 'state', value: state },
        { label: 'last heard', value: lastHeard ?? '—' },
      ]} />
    </>
  )
}
