import type { Persona } from '../pairing/protocol'

// Hackathon-meta seeding: the demo *is* the project being built.
// Crafted so a query like "did anyone reach out about what I'm building?"
// pulls from BOTH contexts — phone has the text, laptop has the project state.

const PHONE_CONTEXT = `
Recent activity on the user's iPhone today at AGI House (Internet of Agents hackathon, 2026-05-16):

Texts (most recent first):
- 23 min ago — Sarah (Coframe): "hey, walking the floor in 30 — when can I see the Axel demo? need to plan the showcase order"
- 1h ago — Mateo (judge): "saw your team's project name on the board — 'Axel' — agent-UX category right? what's the elevator pitch?"
- 2h ago — Priya: "good luck today!! 🙌"
- 3h ago — Mom: "remember to eat lunch"

Calls: 1 missed call from Sarah (Coframe), 21 min ago.

Calendar (today):
- 14:00–19:00 — Hackathon build window (current)
- 19:30 — Demo showcase + judging
- 20:30 — Awards

Recent navigation: AGI House SF (arrived 5h ago).

Mobile browser: read the hackathon brief twice this morning. Last tab: ggwave's GitHub repo (data-over-sound library you're using).
`.trim()

const LAPTOP_CONTEXT = `
Recent activity on the user's MacBook (last 4 hours at the hackathon):

Open editor (VS Code):
- Workspace: ~/code/internet-of-agents-hackathon
- Project: Axel — federated device-bound agents that discover each other via ggwave and exchange context
- Active file: src/routes/LaptopAxel.tsx
- Recent files: useGgwave.ts, usePairingSocket.ts, AxelSpirit.tsx, spiritStates.ts

Git:
- Branch: main
- Recent commits (latest first):
  - "feat: claude integration + tts on laptop"
  - "feat: spirit state machine wired to pairing"
  - "feat: ggwave audible-fast pairing end-to-end"
  - "init: vite + react 19 + ws server + tunnel"

Browser tabs (8 open):
- AGI House Internet of Agents brief (Coframe)
- ggwave repo
- @react-three/fiber docs
- Anthropic API reference (claude-sonnet-4-6)
- Staxel monorepo (TheSpirit particle component you reused)
- two Stack Overflow tabs on WebAudio + iOS Safari quirks
- ChatGPT (one tab, not Claude — open hypocrite)

Recent terminal commands: npm run dev, cloudflared tunnel --url http://localhost:5173, gh pr view.

Slack: 3 unreads in the AGI House hackathon channel. No DMs.
`.trim()

const HOME_CONTEXT = `
Smart-speaker / home environment (user is not currently home — they're at AGI House):

Presence: empty since 10:14 this morning.
Music: nothing playing.
Lights: all off.
Thermostat: 68°F, eco mode.
Reminders: "water plants" (snoozed twice). "submit hackathon team form" (already done).
`.trim()

export function getContext(persona: Persona): string {
  switch (persona) {
    case 'phone': return PHONE_CONTEXT
    case 'laptop': return LAPTOP_CONTEXT
    case 'home': return HOME_CONTEXT
  }
}
