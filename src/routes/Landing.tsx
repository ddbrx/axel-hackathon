import { Link } from 'react-router-dom'

export default function Landing() {
  return (
    <main style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 28,
      padding: 24,
      textAlign: 'center',
    }}>
      <h1 style={{ fontSize: 'clamp(36px, 7vw, 64px)', margin: 0, fontWeight: 600, letterSpacing: '-0.02em' }}>
        Axel
      </h1>
      <p style={{ color: 'var(--muted)', maxWidth: 520, margin: 0, lineHeight: 1.55, fontSize: 16 }}>
        Every device runs its own Axel. They meet in physical proximity, verify they belong to the same human, and share the context they each hold.
      </p>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link to="/laptop#alice" style={{ textDecoration: 'none' }}>
          <button style={{ minWidth: 180 }}>Open as laptop-Axel</button>
        </Link>
        <Link to="/phone#alice" style={{ textDecoration: 'none' }}>
          <button style={{ minWidth: 180 }}>Open as phone-Axel</button>
        </Link>
      </div>

      <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 12, maxWidth: 480, lineHeight: 1.5 }}>
        Open the laptop route on a MacBook and the phone route on an iPhone. Tap <em>Start listening</em> on the laptop, then <em>Find my laptop</em> on the phone — a brief audible chirp pairs them. Then ask the laptop a question that needs context from both.
      </p>

      <p style={{ color: 'var(--muted)', fontSize: 11, marginTop: 4, opacity: 0.5 }}>
        Internet of Agents · AGI House · 2026
      </p>
    </main>
  )
}
