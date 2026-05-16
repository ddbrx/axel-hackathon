import Anthropic from '@anthropic-ai/sdk'

// Sonnet 4.6: fast enough for a stage demo. Opus 4.7 is more capable but
// adds TTFT we can't afford between the user's voice query and the spirit's
// "responding" pulse. Adaptive thinking is disabled and effort is low for
// the same reason — answers are 1–2 sentences, no chain-of-thought required.
const MODEL = 'claude-sonnet-4-6'

let client: Anthropic | null = null
function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set')
    client = new Anthropic({ apiKey })
  }
  return client
}

export interface AskArgs {
  persona: 'phone' | 'laptop' | 'home'
  systemPersona: string
  ownContext: string
  peerContexts: { persona: 'phone' | 'laptop' | 'home'; context: string }[]
  query: string
  onDelta: (delta: string) => void
}

export async function ask(args: AskArgs): Promise<string> {
  const { systemPersona, ownContext, peerContexts, query, onDelta } = args
  const cli = getClient()

  // Prompt caching: each stable block gets a cache breakpoint so the prefix
  // is reused across queries for the same paired session. Max 4 breakpoints
  // per request — we have persona + own + at most 2 peer contexts = 4.
  const systemBlocks: Anthropic.TextBlockParam[] = [
    {
      type: 'text',
      text: systemPersona,
      cache_control: { type: 'ephemeral' },
    },
    {
      type: 'text',
      text: `--- Your own device context (${args.persona}) ---\n${ownContext}`,
      cache_control: { type: 'ephemeral' },
    },
  ]
  for (const peer of peerContexts) {
    systemBlocks.push({
      type: 'text',
      text: `--- Context shared from peer Axel (${peer.persona}) ---\n${peer.context}`,
      cache_control: { type: 'ephemeral' },
    })
  }

  let full = ''
  const stream = cli.messages.stream({
    model: MODEL,
    max_tokens: 400,
    system: systemBlocks,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: query }],
  })

  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
      const t = ev.delta.text
      full += t
      onDelta(t)
    }
  }

  return full
}
