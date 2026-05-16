import { createServer } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import {
  allPairedInRoom,
  attemptPair,
  pairedPeersOf,
  registerClient,
  removeClient,
  type Client,
} from './rooms.js'
import { ask } from './claude.js'
import { getPersona } from '../src/axel/personas.js'
import { getContext } from '../src/axel/contexts.js'
import type { AnyMsg, ClientMsg, ServerMsg } from '../src/pairing/protocol.js'

const PORT = Number(process.env.PORT ?? 8787)

const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, ts: Date.now() }))
    return
  }
  res.writeHead(404)
  res.end()
})

const wss = new WebSocketServer({ server: http, path: '/ws' })

const wsToClient = new WeakMap<WebSocket, Client>()

function sendTo(ws: WebSocket, msg: ServerMsg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg))
}

function send(client: Client, msg: ServerMsg) {
  sendTo(client.ws, msg)
}

function broadcastToPeers(from: Client, msg: ServerMsg) {
  for (const peer of pairedPeersOf(from)) send(peer, msg)
}

async function handleQuery(from: Client, text: string) {
  const peers = pairedPeersOf(from)
  const peerContexts = peers.map((p) => ({
    persona: p.persona,
    context: getContext(p.persona),
  }))

  // visually nudge all paired clients into thinking
  for (const c of allPairedInRoom(from.identity)) {
    send(c, { type: 'state', from: from.persona, state: 'thinking' })
  }

  try {
    const text_full = await ask({
      persona: from.persona,
      systemPersona: getPersona(from.persona),
      ownContext: getContext(from.persona),
      peerContexts,
      query: text,
      onDelta: (delta) => {
        // stream deltas to the asker only (peers don't need the text)
        send(from, { type: 'response', from: from.persona, text: delta, done: false })
      },
    })
    send(from, { type: 'response', from: from.persona, text: '', done: true })

    // Flip everyone in the room from thinking → connected
    for (const c of allPairedInRoom(from.identity)) {
      send(c, { type: 'state', from: from.persona, state: 'connected' })
    }
    console.log(`[claude] ${from.persona} answered (${text_full.length} chars)`)
  } catch (err) {
    console.error('[claude] error', err)
    send(from, { type: 'error', message: `claude failed: ${(err as Error).message}` })
    for (const c of allPairedInRoom(from.identity)) {
      send(c, { type: 'state', from: from.persona, state: 'connected' })
    }
  }
}

wss.on('connection', (ws: WebSocket) => {
  console.log('[ws] +client')
  sendTo(ws, { type: 'hello', ts: Date.now() })

  ws.on('message', (raw) => {
    let msg: AnyMsg
    try {
      msg = JSON.parse(raw.toString()) as AnyMsg
    } catch (e) {
      console.warn('[ws] bad json', e)
      sendTo(ws, { type: 'error', message: 'bad json' })
      return
    }

    if (msg.type === 'register') {
      const m = msg as ClientMsg & { type: 'register' }
      const persona: 'phone' | 'laptop' | 'home' = m.role
      const client: Client = { ws, role: m.role, persona, identity: m.identity, code: m.code }
      wsToClient.set(ws, client)
      registerClient(client)
      console.log(`[ws] register role=${m.role} identity=${m.identity} code=${m.code ?? '-'}`)
      return
    }

    const client = wsToClient.get(ws)
    if (!client) {
      sendTo(ws, { type: 'error', message: 'register first' })
      return
    }

    switch (msg.type) {
      case 'pair': {
        const m = msg
        const match = attemptPair(m.identity, m.code)
        if (!match) {
          console.log(`[ws] no match for ${m.identity}/${m.code}`)
          sendTo(ws, { type: 'error', message: `no joiner with code ${m.code}` })
          return
        }
        console.log(`[ws] paired ${match.host.role}<>${match.joiner.role} identity=${m.identity}`)
        const peers = [
          { role: match.host.role, persona: match.host.persona },
          { role: match.joiner.role, persona: match.joiner.persona },
        ]
        send(match.host, { type: 'paired', peers })
        send(match.joiner, { type: 'paired', peers })
        break
      }
      case 'query': {
        const m = msg as ClientMsg & { type: 'query' }
        console.log(`[ws] query from ${client.persona}: ${m.text.slice(0, 60)}…`)
        void handleQuery(client, m.text)
        break
      }
      case 'context':
      case 'state':
      case 'presence-lost': {
        broadcastToPeers(client, msg as ServerMsg)
        break
      }
      default:
        sendTo(ws, { type: 'error', message: `unknown msg type ${(msg as { type?: string }).type}` })
    }
  })

  ws.on('close', () => {
    const c = wsToClient.get(ws)
    if (c) {
      broadcastToPeers(c, { type: 'presence-lost', identity: c.identity })
    }
    removeClient(ws)
    wsToClient.delete(ws)
    console.log('[ws] -client')
  })
})

http.listen(PORT, () => {
  console.log(`[axel] server listening on http://localhost:${PORT}`)
  console.log(`[axel]   ws path: /ws  health: /health`)
})
