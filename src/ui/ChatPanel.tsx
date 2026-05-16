import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useSpeech } from '../voice/useSpeech'

interface Props {
  enabled: boolean
  onSubmit: (text: string) => void
  response: string
  streaming: boolean
  done: boolean
  voice?: boolean
}

export default function ChatPanel({ enabled, onSubmit, response, streaming, done, voice = true }: Props) {
  const [text, setText] = useState('')
  const speech = useSpeech()
  const inputRef = useRef<HTMLInputElement>(null)
  const lastSpokenRef = useRef<string>('')

  // sync transcript → text input while listening
  useEffect(() => {
    if (speech.listening && speech.transcript) setText(speech.transcript)
  }, [speech.listening, speech.transcript])

  // submit on STT end (when we have a transcript and listening just stopped)
  useEffect(() => {
    if (!speech.listening && speech.transcript && speech.transcript.length > 2 && text === speech.transcript) {
      onSubmit(speech.transcript.trim())
      setText('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.listening])

  // speak completed response
  useEffect(() => {
    if (!voice) return
    if (done && response && response !== lastSpokenRef.current) {
      lastSpokenRef.current = response
      speech.speak(response)
    }
  }, [done, response, voice, speech])

  const handle = (e: FormEvent) => {
    e.preventDefault()
    const v = text.trim()
    if (!v) return
    onSubmit(v)
    setText('')
  }

  const toggleMic = () => {
    if (speech.listening) speech.stopListening()
    else speech.startListening()
  }

  return (
    <div style={{
      width: '100%', maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 12,
      pointerEvents: 'auto',
    }}>
      {response && (
        <div style={{
          background: 'rgba(0,0,0,0.55)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 12,
          padding: '14px 18px',
          fontSize: 16,
          lineHeight: 1.5,
          minHeight: 40,
          whiteSpace: 'pre-wrap',
        }}>
          {response}
          {streaming && <span style={{ opacity: 0.5 }}>▎</span>}
        </div>
      )}

      <form onSubmit={handle} style={{ display: 'flex', gap: 8 }}>
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!enabled}
          placeholder={enabled ? 'Ask either Axel…' : 'pair first'}
          style={{
            flex: 1, font: 'inherit', color: 'inherit',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 999, padding: '12px 18px',
            outline: 'none',
          }}
        />
        {voice && speech.sttSupported && (
          <button
            type="button"
            onClick={toggleMic}
            disabled={!enabled}
            style={{
              minWidth: 56, padding: '12px 16px',
              background: speech.listening ? 'rgba(255, 173, 173, 0.18)' : undefined,
            }}
            title={speech.listening ? 'stop listening' : 'voice'}
          >
            {speech.listening ? '●' : '🎙'}
          </button>
        )}
        <button type="submit" disabled={!enabled || !text.trim()}>
          ask
        </button>
      </form>
    </div>
  )
}
