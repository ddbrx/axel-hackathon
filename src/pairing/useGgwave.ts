/// <reference types="vite/client" />
import { useCallback, useEffect, useRef, useState } from 'react'

// ggwave has no .d.ts; treat as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ggwave = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GgwaveInstance = any

export type Protocol = 'audible-fast' | 'audible-fastest' | 'ultrasound-fast'

// ggwave is an Emscripten UMD module — Vite's CJS interop trips on its
// IIFE shape ("factory is not a function" at runtime). Load it as a plain
// script tag and pull the factory off the resulting `window.ggwave_factory`.
let ggwaveModulePromise: Promise<Ggwave> | null = null
async function loadGgwave(): Promise<Ggwave> {
  if (ggwaveModulePromise) return ggwaveModulePromise
  ggwaveModulePromise = (async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any
    if (typeof w.ggwave_factory !== 'function') {
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>('script[data-ggwave]')
        if (existing) {
          existing.addEventListener('load', () => resolve(), { once: true })
          existing.addEventListener('error', () => reject(new Error('ggwave script load failed')), { once: true })
          return
        }
        const s = document.createElement('script')
        s.src = '/ggwave.js'
        s.async = true
        s.dataset.ggwave = '1'
        s.onload = () => resolve()
        s.onerror = () => reject(new Error('ggwave script load failed'))
        document.head.appendChild(s)
      })
    }
    if (typeof w.ggwave_factory !== 'function') {
      throw new Error('ggwave_factory not on window after script load')
    }
    return await w.ggwave_factory()
  })()
  return ggwaveModulePromise
}

function protocolId(ggwave: Ggwave, p: Protocol): number {
  const ids = ggwave.TxProtocolId ?? ggwave.ProtocolId
  switch (p) {
    case 'audible-fast': return ids.GGWAVE_TX_PROTOCOL_AUDIBLE_FAST ?? ids.GGWAVE_PROTOCOL_AUDIBLE_FAST
    case 'audible-fastest': return ids.GGWAVE_TX_PROTOCOL_AUDIBLE_FASTEST ?? ids.GGWAVE_PROTOCOL_AUDIBLE_FASTEST
    case 'ultrasound-fast': return ids.GGWAVE_TX_PROTOCOL_ULTRASOUND_FAST ?? ids.GGWAVE_PROTOCOL_ULTRASOUND_FAST
  }
}

// We keep the listening side persistent (one mic AudioContext stays open),
// but for transmits we build a fresh AudioContext each time. iOS Safari
// binds an AudioContext to the audio output route at creation: if the
// route changes (e.g. Bluetooth disconnect → built-in speaker), a long-
// lived context keeps outputting to the old sink and goes silent.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Ctx: typeof AudioContext = (window.AudioContext ?? (window as any).webkitAudioContext) as typeof AudioContext

let listenCtx: AudioContext | null = null
let listenInstance: GgwaveInstance | null = null
let listenGgwave: Ggwave | null = null

async function getListenSession(): Promise<{ ggwave: Ggwave; instance: GgwaveInstance; audioCtx: AudioContext }> {
  if (!listenGgwave) listenGgwave = await loadGgwave()
  if (!listenCtx || listenCtx.state === 'closed') {
    listenCtx = new Ctx()
    const params = listenGgwave.getDefaultParameters()
    params.sampleRateInp = listenCtx.sampleRate
    params.sampleRateOut = listenCtx.sampleRate
    params.soundMarkerThreshold = 4
    listenInstance = listenGgwave.init(params)
  }
  if (listenCtx.state === 'suspended') await listenCtx.resume()
  return { ggwave: listenGgwave, instance: listenInstance!, audioCtx: listenCtx }
}

// Called from a user-gesture handler. Primes audio output by playing a
// silent buffer through a throwaway context — proves the gesture unlocked
// audio without committing to a long-lived context that could go stale.
export async function unlockAudio() {
  const ctx = new Ctx()
  if (ctx.state === 'suspended') await ctx.resume()
  const buf = ctx.createBuffer(1, 1, ctx.sampleRate)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.connect(ctx.destination)
  src.start(0)
  // close after a tick — gesture unlock persists for the page, the context need not
  setTimeout(() => { void ctx.close() }, 100)
  // also pre-load the ggwave wasm so the first transmit isn't delayed
  await loadGgwave()
}

export interface UseGgwaveResult {
  ready: boolean
  error: string | null
  transmit: (payload: string, protocol?: Protocol, volume?: number) => Promise<void>
  startListening: () => Promise<void>
  stopListening: () => void
  listening: boolean
  lastDecoded: string | null
  onDecode: (cb: (text: string) => void) => () => void
}

export function useGgwave(): UseGgwaveResult {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [lastDecoded, setLastDecoded] = useState<string | null>(null)

  const decodeListenersRef = useRef(new Set<(t: string) => void>())
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)

  useEffect(() => {
    let cancelled = false
    loadGgwave()
      .then(() => { if (!cancelled) setReady(true) })
      .catch((e) => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
  }, [])

  const transmit = useCallback(async (payload: string, protocol: Protocol = 'audible-fast', volume = 25) => {
    const ggwave = await loadGgwave()
    // Fresh AudioContext per transmit — picks up the current audio route
    // (built-in speaker vs Bluetooth vs wired headphones). iOS reliably
    // binds output to whatever route is active at context-creation time.
    const audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') await audioCtx.resume()
    const params = ggwave.getDefaultParameters()
    params.sampleRateInp = audioCtx.sampleRate
    params.sampleRateOut = audioCtx.sampleRate
    params.soundMarkerThreshold = 4
    const instance = ggwave.init(params)

    const pid = protocolId(ggwave, protocol)
    const waveformBytes: Uint8Array = ggwave.encode(instance, payload, pid, volume)
    const float = new Float32Array(waveformBytes.byteLength / 4)
    new Uint8Array(float.buffer).set(waveformBytes)
    const buf = audioCtx.createBuffer(1, float.length, audioCtx.sampleRate)
    buf.copyToChannel(float, 0)
    const src = audioCtx.createBufferSource()
    src.buffer = buf
    src.connect(audioCtx.destination)
    src.start()
    await new Promise<void>((r) => { src.onended = () => r() })
    // free the context so its audio route handle is released
    try { await audioCtx.close() } catch { /* already closed */ }
  }, [])

  const startListening = useCallback(async () => {
    if (listening) return
    const sess = await getListenSession()

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      })
    } catch (e) {
      setError('mic permission denied: ' + String(e))
      throw e
    }
    mediaStreamRef.current = stream

    const source = sess.audioCtx.createMediaStreamSource(stream)
    sourceRef.current = source

    // ScriptProcessorNode is deprecated but ships everywhere and is dead simple.
    // Hackathon-tier choice; AudioWorklet would be cleaner.
    const bufSize = 4096
    const proc = sess.audioCtx.createScriptProcessor(bufSize, 1, 1)
    processorRef.current = proc

    proc.onaudioprocess = (ev) => {
      const input = ev.inputBuffer.getChannelData(0)
      // ggwave.decode takes a byte view over Float32 PCM samples
      const bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = sess.ggwave.decode(sess.instance, bytes) as any
      if (result && result.length > 0) {
        // result may be a Uint8Array of text bytes; convert
        let text: string
        if (typeof result === 'string') {
          text = result
        } else {
          text = new TextDecoder().decode(result)
        }
        setLastDecoded(text)
        decodeListenersRef.current.forEach((cb) => cb(text))
      }
    }

    source.connect(proc)
    // Connect proc to destination (required for it to run) at zero gain
    const gain = sess.audioCtx.createGain()
    gain.gain.value = 0
    proc.connect(gain).connect(sess.audioCtx.destination)

    setListening(true)
  }, [listening])

  const stopListening = useCallback(() => {
    processorRef.current?.disconnect()
    sourceRef.current?.disconnect()
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop())
    processorRef.current = null
    sourceRef.current = null
    mediaStreamRef.current = null
    setListening(false)
  }, [])

  const onDecode = useCallback((cb: (t: string) => void) => {
    decodeListenersRef.current.add(cb)
    return () => { decodeListenersRef.current.delete(cb) }
  }, [])

  useEffect(() => () => stopListening(), [stopListening])

  return { ready, error, transmit, startListening, stopListening, listening, lastDecoded, onDecode }
}
