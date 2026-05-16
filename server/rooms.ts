import type { WebSocket } from 'ws'
import type { Persona, Role } from '../src/pairing/protocol'

export interface Client {
  ws: WebSocket
  role: Role
  persona: Persona
  identity: string
  code?: string
}

interface Room {
  host?: Client
  joinersByCode: Map<string, Client>
  pairedClients: Set<Client>
}

const rooms = new Map<string, Room>()

function getRoom(identity: string): Room {
  let room = rooms.get(identity)
  if (!room) {
    room = { joinersByCode: new Map(), pairedClients: new Set() }
    rooms.set(identity, room)
  }
  return room
}

export function registerClient(client: Client) {
  const room = getRoom(client.identity)
  if (client.role === 'laptop' || client.role === 'home') {
    room.host = client
  } else if (client.role === 'phone') {
    if (client.code) room.joinersByCode.set(client.code, client)
  }
  return room
}

export function attemptPair(identity: string, code: string): { host: Client; joiner: Client } | null {
  const room = rooms.get(identity)
  if (!room?.host) return null
  const joiner = room.joinersByCode.get(code)
  if (!joiner) return null
  room.pairedClients.add(room.host)
  room.pairedClients.add(joiner)
  return { host: room.host, joiner }
}

export function pairedPeersOf(client: Client): Client[] {
  const room = rooms.get(client.identity)
  if (!room) return []
  return Array.from(room.pairedClients).filter((c) => c !== client)
}

export function allPairedInRoom(identity: string): Client[] {
  const room = rooms.get(identity)
  if (!room) return []
  return Array.from(room.pairedClients)
}

export function removeClient(ws: WebSocket) {
  for (const room of rooms.values()) {
    if (room.host?.ws === ws) {
      room.pairedClients.delete(room.host)
      room.host = undefined
    }
    for (const [code, joiner] of Array.from(room.joinersByCode.entries())) {
      if (joiner.ws === ws) {
        room.pairedClients.delete(joiner)
        room.joinersByCode.delete(code)
      }
    }
  }
}
