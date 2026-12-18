import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { Point } from '../lib/dashboard.ts'
import { addDays, daysBetween, parseIsoDate } from '../lib/dates.ts'
import { useAmounts } from '../lib/amounts.ts'
import { niceTicks } from '../lib/ticks.ts'

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const monthDate = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' })
const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export default function PortfolioChart({
  points,
  currency,
  rate,
  equity,
}: {
  points: Point[]
  currency: string
  rate: number
  equity: boolean
}) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 740, h: 230 })
  const [focus, setFocus] = useState<number | null>(null)
  const amounts = useAmounts()

  useLayoutEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) setBox({ w: Math.round(width), h: Math.round(height) })
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  const { w, h } = box
  const small = w < 530
  const first = points[0]
  const last = points.at(-1)!
  let low = first.value
  let high = first.value
  for (const p of points) {
    low = Math.min(low, p.value)
    high = Math.max(high, p.value)
  }
  const { ticks } = niceTicks(low * rate, high * rate, 6)
  const axis = amounts.axisMoney(ticks, currency)
  const labels = ticks.map(axis)
  const left = amounts.hidden
    ? 3
    : Math.max(...labels.map((s) => s.length)) * (small ? 6.4 : 7) + (small ? 8 : 12)
  const right = w - 11
  const base = h - 31
  const top = 12
  const span = last.x || 1
  const x = (elapsed: number) => left + (elapsed / span) * (right - left)
  const y = (amount: number) =>
    base - ((amount - ticks[0]) / (ticks.at(-1)! - ticks[0] || 1)) * (base - top)
  const positions = points.map((p) => ({ x: x(p.x), y: y(p.value * rate) }))
  const round = (v: number) => +v.toFixed(2)
  // Round just the corners of the line, preserving the extrema and every close.
  const line = positions
    .map(({ x, y }, i) => {
      if (!i) return `M${round(x)} ${round(y)}`
      const prev = positions[i - 1]
      const dx = Math.min(4, (x - prev.x) * 0.31)
      return `C${round(prev.x + dx)} ${round(prev.y)} ${round(x - dx)} ${round(y)} ${round(x)} ${round(y)}`
    })
    .join(' ')
  const area = line + ` V${base} H${left} Z`
  const days = daysBetween(first.date, last.date)
  const steps = Math.max(1, Math.min(days, small ? 3 : 6))
  const dates = Array.from({ length: steps + 1 }, (_, i) => {
    if (!days) return i ? 'Now' : 'Start'
    const date = addDays(first.date, Math.round((days * i) / steps))
    return (days > 365 ? monthDate : shortDate).format(parseIsoDate(date))
  })
  const selected = focus !== null ? points[focus] : null
  const dot = positions[selected ? focus! : positions.length - 1]
  const text = (p: Point) => amounts.money(p.value * rate, currency)
  function scrub(e: PointerEvent<HTMLDivElement>) {
    const here = e.clientX - e.currentTarget.getBoundingClientRect().left
    let lo = 0
    let hi = positions.length - 1
    while (hi > lo) {
      const mid = Math.floor((lo + hi) / 2)
      if (here < (positions[mid].x + positions[mid + 1].x) / 2) hi = mid
      else lo = mid + 1
    }
    setFocus(lo)
  }
  const active = selected ?? last
  return (
    <div
      ref={ref}
      className="portfolio-chart"
      tabIndex={0}
      role="slider"
      aria-label={equity ? 'Portfolio history' : 'Realized profit and loss'}
      aria-valuemin={0}
      aria-valuemax={points.length - 1}
      aria-valuenow={selected ? focus! : points.length - 1}
      aria-valuetext={`${longDate.format(parseIsoDate(active.date))}, ${text(active)}`}
      onPointerMove={scrub}
      onPointerDown={scrub}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setFocus(null)
      }}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setFocus(points.length - 1)
      }}
      onPointerCancel={() => setFocus(null)}
      onBlur={() => setFocus(null)}
      onKeyDown={(e) => {
        const index = focus ?? points.length - 1
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp')
          setFocus(Math.min(index + 1, points.length - 1))
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setFocus(Math.max(0, index - 1))
        else if (e.key === 'Escape') setFocus(null)
        else if (e.key === 'Home') setFocus(0)
        else if (e.key === 'End') setFocus(points.length - 1)
        else return
        e.preventDefault()
      }}
    >
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".27" />
            <stop offset=".65" stopColor="currentColor" stopOpacity=".085" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
          </linearGradient>
          <pattern id={id + 'dots'} width="5" height="5" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".7" fill="currentColor" opacity=".14" />
          </pattern>
        </defs>
        {ticks.map((tick, i) => (
          <g key={i}>
            {!amounts.hidden && (
              <text x={0} y={y(tick) + 4}>
                {labels[i]}
              </text>
            )}
            <line
              x1={left}
              x2={right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#ffffff20"
              strokeDasharray="3 5"
            />
          </g>
        ))}
        {dates.map((date, i) => (
          <text
            key={i}
            x={x((span * i) / steps)}
            y={h - 4}
            textAnchor={i === 0 ? 'start' : i === steps ? 'end' : 'middle'}
          >
            {date}
          </text>
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={area} fill={`url(#${id}dots)`} />
        <path
          d={line}
          stroke="currentColor"
          strokeWidth={small ? 2 : 2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {selected && (
          <line
            x1={dot.x}
            x2={dot.x}
            y1={top}
            y2={base}
            stroke="currentColor"
            strokeDasharray="3 4"
            opacity=".72"
          />
        )}
        <circle cx={dot.x} cy={dot.y} r="10" fill="currentColor" opacity=".18" />
        <circle cx={dot.x} cy={dot.y} r="5" fill="currentColor" stroke="#15181b" strokeWidth="2" />
      </svg>
      {selected && (
        <div
          className="cursor-card"
          style={{
            left: Math.max(0, Math.min(w - 164, dot.x - 82)),
            top: dot.y < 94 ? dot.y + 16 : dot.y - 92,
          }}
        >
          <span>{longDate.format(parseIsoDate(selected.date))}</span>
          <strong>{text(selected)}</strong>
          <span>
            {selected.kind === 'now' && equity
              ? 'Current estimate'
              : selected.kind === 'start'
                ? 'Starting point'
                : equity
                  ? 'Realized equity'
                  : 'Realized P&L'}
          </span>
        </div>
      )}
    </div>
  )
}
