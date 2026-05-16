export type Role = 'phone' | 'laptop' | 'home'

export type Persona = 'phone' | 'laptop' | 'home'

export interface RegisterMsg {
  type: 'register'
  role: Role
  identity: string
  code?: string  // joiners include the code they're about to chirp
}

export interface PairMsg {
  type: 'pair'
  identity: string
  code: string  // the code the host heard via ggwave
}

export interface PairedMsg {
  type: 'paired'
  peers: { role: Role; persona: Persona }[]
}

export interface ContextMsg {
  type: 'context'
  from: Persona
  context: string  // the canned device-context blob
}

export interface QueryMsg {
  type: 'query'
  from: Persona
  text: string
}

export interface ResponseMsg {
  type: 'response'
  from: Persona  // which axel is responding
  text: string
  done: boolean
}

export interface StateMsg {
  type: 'state'
  from: Persona
  state: 'idle' | 'listening' | 'chirp-detected' | 'exchanging' | 'connected' | 'thinking' | 'responding'
}

export interface PresenceLostMsg {
  type: 'presence-lost'
  identity: string
}

export interface ErrorMsg {
  type: 'error'
  message: string
}

export interface HelloMsg {
  type: 'hello'
  ts: number
}

export type ClientMsg = RegisterMsg | PairMsg | ContextMsg | QueryMsg | StateMsg | PresenceLostMsg
export type ServerMsg = PairedMsg | ContextMsg | QueryMsg | ResponseMsg | StateMsg | PresenceLostMsg | ErrorMsg | HelloMsg
export type AnyMsg = ClientMsg | ServerMsg

export function makeRoomCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'  // no ambiguous chars
  let out = ''
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}
