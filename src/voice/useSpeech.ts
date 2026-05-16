import { useCallback, useEffect, useRef, useState } from 'react'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SpeechRecognitionCtor: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (typeof window !== 'undefined' && ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)) || null

export interface UseSpeechResult {
  sttSupported: boolean
  ttsSupported: boolean
  listening: boolean
  transcript: string
  startListening: () => void
  stopListening: () => void
  speak: (text: string, voiceName?: string) => void
  cancelSpeech: () => void
}

export function useSpeech(): UseSpeechResult {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recogRef = useRef<any>(null)

  const sttSupported = !!SpeechRecognitionCtor
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

  const startListening = useCallback(() => {
    if (!sttSupported || listening) return
    const r = new SpeechRecognitionCtor()
    r.continuous = false
    r.interimResults = true
    r.lang = 'en-US'
    r.onresult = (ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => {
      let text = ''
      for (let i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript
      setTranscript(text)
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    recogRef.current = r
    setTranscript('')
    r.start()
    setListening(true)
  }, [sttSupported, listening])

  const stopListening = useCallback(() => {
    recogRef.current?.stop?.()
    setListening(false)
  }, [])

  const speak = useCallback((text: string, voiceName?: string) => {
    if (!ttsSupported) return
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 1.05
    u.pitch = 1
    if (voiceName) {
      const v = speechSynthesis.getVoices().find((v) => v.name === voiceName)
      if (v) u.voice = v
    }
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
  }, [ttsSupported])

  const cancelSpeech = useCallback(() => {
    if (ttsSupported) speechSynthesis.cancel()
  }, [ttsSupported])

  useEffect(() => () => {
    recogRef.current?.stop?.()
    cancelSpeech()
  }, [cancelSpeech])

  return { sttSupported, ttsSupported, listening, transcript, startListening, stopListening, speak, cancelSpeech }
}
