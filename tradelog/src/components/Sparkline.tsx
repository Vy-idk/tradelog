import { useId } from 'react'

/** A compact trace of observed prices, never a fabricated series. */
export function Sparkline({ values, up }: { values?: number[]; up: boolean }) {
  const id = useId()
  if (!values || values.length < 2) return null
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  const points = values.map(
    (value, i) =>
      `${((i / (values.length - 1)) * 100).toFixed(1)},${(span ? 29 - ((value - min) / span) * 25 : 16).toFixed(1)}`,
  )
  const path = 'M' + points.join(' L')
  return (
    <svg
      className="sparkline"
      viewBox="0 0 100 36"
      preserveAspectRatio="none"
      aria-hidden
      style={{ color: up ? 'var(--color-gain)' : 'var(--color-loss)' }}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + ' L100 36 H0Z'} fill={`url(#${id})`} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
