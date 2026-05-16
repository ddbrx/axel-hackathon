import type { CSSProperties, ReactNode } from 'react'

interface Props {
  rows: { label: string; value: ReactNode }[]
}

const wrap: CSSProperties = {
  position: 'fixed',
  bottom: 12,
  left: 12,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  fontSize: 11,
  background: 'rgba(0,0,0,0.6)',
  color: '#e7e7ee',
  padding: '8px 10px',
  borderRadius: 8,
  border: '1px solid rgba(255,255,255,0.1)',
  maxWidth: 'calc(100vw - 24px)',
  zIndex: 50,
  pointerEvents: 'none',
  lineHeight: 1.5,
}

export default function DebugHud({ rows }: Props) {
  return (
    <div style={wrap}>
      {rows.map((r) => (
        <div key={r.label}>
          <span style={{ color: '#8a8a99' }}>{r.label}:</span> <span>{r.value}</span>
        </div>
      ))}
    </div>
  )
}
