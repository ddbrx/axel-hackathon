import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnyMsg, ClientMsg, Persona, Role, ServerMsg } from './protocol'

function wsUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${scheme}//${window.location.host}/ws`
}

export interface UsePairingSocketArgs {
  role: Role
  persona: Persona
  identity: string
  code?: string
  autoRegister?: boolean
}

export interface UsePairingSocketResult {
  connected: boolean
  paired: boolean
  peers: { role: Role; persona: Persona }[]
  lastMessage: ServerMsg | null
  send: (msg: ClientMsg) => void
  onMessage: (cb: (m: ServerMsg) => void) => () => void
  leave: () => void
}

// Internal flag we tag onto each WS so its own close handler can tell
// whether *we* closed it intentionally vs. it dropped on its own.
interface FlaggedWebSocket extends WebSocket {
  __axelIntentional?: boolean
}

export function usePairingSocket(args: UsePairingSocketArgs): UsePairingSocketResult {
  const { role, persona, identity, code, autoRegister = true } = args
  const [connected, setConnected] = useState(false)
  const [paired, setPaired] = useState(false)
  const [peers, setPeers] = useState<{ role: Role; persona: Persona }[]>([])
  const [lastMessage, setLastMessage] = useState<ServerMsg | null>(null)

  const wsRef = useRef<FlaggedWebSocket | null>(null)
  const listenersRef = useRef(new Set<(m: ServerMsg) => void>())
  const reconnectTimerRef = useRef<number | null>(null)
  const reconnectAttemptRef = useRef(0)
  const mountedRef = useRef(false)

  const clearReconnect = () => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
  }

  useEffect(() => {
    mountedRef.current = true
    let cancelled = false

    const openOne = () => {
      if (cancelled) return
      const ws = new WebSocket(wsUrl()) as FlaggedWebSocket
      wsRef.current = ws

      ws.onopen = () => {
        if (cancelled) {
          ws.__axelIntentional = true
          ws.close()
          return
        }
        setConnected(true)
        reconnectAttemptRef.current = 0
        if (autoRegister) {
          const reg: ClientMsg = { type: 'register', role, identity, code }
          ws.send(JSON.stringify(reg))
        }
      }

      ws.onmessage = (ev) => {
        if (cancelled) return
        try {
          const msg = JSON.parse(ev.data) as ServerMsg
          setLastMessage(msg)
          listenersRef.current.forEach((cb) => cb(msg))
          if (msg.type === 'paired') {
            setPaired(true)
            setPeers(msg.peers.filter((p) => p.role !== role))
          } else if (msg.type === 'presence-lost') {
            setPaired(false)
            setPeers([])
          }
        } catch (e) {
          console.error('[ws] bad message', e, ev.data)
        }
      }

      ws.onclose = () => {
        if (wsRef.current === ws) {
          setConnected(false)
          setPaired(false)
          setPeers([])
        }
        if (cancelled) return
        if (ws.__axelIntentional) return
        // exponential-ish backoff, capped
        const n = reconnectAttemptRef.current++
        const delay = Math.min(8000, 1000 * (n + 1))
        console.log(`[ws] unexpected close, reconnect in ${delay}ms`)
        reconnectTimerRef.current = window.setTimeout(openOne, delay)
      }
    }

    openOne()

    return () => {
      cancelled = true
      clearReconnect()
      const ws = wsRef.current
      if (ws) {
        ws.__axelIntentional = true
        try { ws.close() } catch { /* ignore */ }
      }
      wsRef.current = null
    }
  }, [role, persona, identity, code, autoRegister])

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn('[ws] send dropped, not open', msg)
      return
    }
    ws.send(JSON.stringify(msg))
  }, [])

  const onMessage = useCallback((cb: (m: ServerMsg) => void) => {
    listenersRef.current.add(cb)
    return () => { listenersRef.current.delete(cb) }
  }, [])

  const leave = useCallback(() => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'presence-lost', identity }))
    }
    setPaired(false)
    setPeers([])
  }, [identity])

  void (null as unknown as AnyMsg)

  return { connected, paired, peers, lastMessage, send, onMessage, leave }
}
