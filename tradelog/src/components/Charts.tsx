import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useAmounts } from '../lib/amounts.ts'
import type { CurveMode, CurveRow } from '../lib/analytics.ts'
import { parseIsoDate } from '../lib/dates.ts'
import { formatDateRange, formatMonth, formatRatioPercent } from '../lib/format.ts'
import type { Outcome, PeriodPnl, TradeStats } from '../lib/pnl.ts'
import { niceTicks } from '../lib/ticks.ts'
import { pnlColor } from './styles.ts'

const curveNames = { pnl: 'Cumulative net P&L', equity: 'Equity', drawdown: 'Drawdown' }
const axisDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const axisYear = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' })

function scale(values: number[]) {
  let min = values[0]
  let max = min
  for (const value of values) {
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  const { ticks } = niceTicks(min, max)
  const bottom = ticks[0]
  const span = ticks.at(-1)! - bottom
  const y = (value: number) => (span ? 100 - ((value - bottom) / span) * 100 : 50)
  return { ticks, y }
}

function MoneyAxis({ ticks, currency }: { ticks: number[]; currency: string }) {
  const amounts = useAmounts()
  if (amounts.hidden) return null
  const format = amounts.axisMoney(ticks, currency)
  return (
    <div className="an-y" aria-hidden="true">
      {ticks.toReversed().map((value, i) => (
        <span key={i}>{format(value)}</span>
      ))}
    </div>
  )
}

function GridLines({ ticks }: { ticks: number[] }) {
  return (
    <div className="an-grid-lines" aria-hidden="true">
      {ticks.map((_, i) => (
        <span key={i} />
      ))}
    </div>
  )
}

function datesForAxis(first: CurveRow, last: CurveRow) {
  if (first.date === last.date) return ['Open', last.kind === 'live' ? 'Now' : 'Close']
  const intervals = last.elapsed >= 8 ? 4 : 1
  const format = last.elapsed >= 365 ? axisYear : axisDate
  return Array.from({ length: intervals + 1 }, (_, index) => {
    const date = parseIsoDate(first.date)
    date.setDate(date.getDate() + Math.max(0, Math.round((index / intervals) * last.elapsed) - 1))
    return format.format(index === intervals ? parseIsoDate(last.date) : date)
  })
}

function nearest(rows: CurveRow[], elapsed: number) {
  let lo = 0
  let hi = rows.length - 1
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (rows[mid].elapsed < elapsed) lo = mid
    else hi = mid
  }
  return elapsed - rows[lo].elapsed < rows[hi].elapsed - elapsed ? lo : hi
}

type CurveProps = { rows: CurveRow[]; mode: CurveMode; currency: string }

/** The SVG contains scaled coordinates only. All money, including accessible labels, is masked together. */
export function EquityChart({ rows, mode, currency }: CurveProps) {
  const gradient = `curve${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const amounts = useAmounts()
  const [active, setActive] = useState<number | null>(null)
  const lastIndex = rows.length - 1
  const first = rows[0]
  const last = rows[lastIndex]
  const { ticks, path, x, y } = useMemo(() => {
    const { ticks, y } = scale(rows.map((r) => r.value))
    const x = (r: CurveRow) => (r.elapsed / (last.elapsed || 1)) * 100
    // If the first exit is weeks into a period, avoid drawing gains back to
    // its opening date. The flat span adds no synthetic point to the scrubber.
    const path = rows
      .map((r, index) => {
        const point = `${x(r)},${y(r.value)}`
        if (index !== 1 || r.elapsed <= 1) return point
        return `${((r.elapsed - 1) / last.elapsed) * 100},${y(first.value)} ${point}`
      })
      .join(' ')
    return { ticks, path, x, y }
  }, [rows, first.value, last.elapsed])

  const selected = Math.min(active ?? lastIndex, lastIndex)
  const row = rows[selected]
  const left = x(row)
  const top = y(row.value)
  const label =
    row.kind === 'start'
      ? 'Opening value'
      : row.kind === 'live'
        ? 'With open trades'
        : formatDateRange(row.date)
  const value =
    mode === 'equity'
      ? amounts.money(row.value, currency)
      : amounts.signedMoney(row.value, currency)
  const color =
    mode === 'drawdown' || last.value < first.value ? 'var(--color-loss)' : 'var(--color-accent)'
  const fillBase = mode === 'drawdown' ? y(0) : 100

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    setActive(nearest(rows, ((event.clientX - bounds.left) / bounds.width) * last.elapsed))
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        setActive(Math.min(selected + 1, lastIndex))
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        setActive(Math.max(selected - 1, 0))
        break
      case 'Home':
        setActive(0)
        break
      case 'End':
        setActive(lastIndex)
        break
      case 'Escape':
        setActive(null)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <div className="an-plot an-curve">
      <MoneyAxis ticks={ticks} currency={currency} />
      <div
        role="slider"
        aria-label={curveNames[mode]}
        aria-valuemin={0}
        aria-valuemax={lastIndex}
        aria-valuenow={selected}
        aria-valuetext={`${label}, ${value}`}
        tabIndex={0}
        className="an-graph"
        onKeyDown={navigate}
        onPointerDown={inspect}
        onPointerMove={inspect}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setActive(null)
        }}
        onPointerCancel={() => setActive(null)}
        onBlur={() => setActive(null)}
        onFocus={(event) => {
          if (event.target.matches(':focus-visible')) setActive(lastIndex)
        }}
      >
        <GridLines ticks={ticks} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient
              id={gradient}
              x1="0"
              y1={mode === 'drawdown' ? 1 : 0}
              x2="0"
              y2={mode === 'drawdown' ? 0 : 1}
            >
              <stop offset="0%" stopColor={color} stopOpacity=".25" />
              <stop offset="100%" stopColor={color} stopOpacity=".01" />
            </linearGradient>
          </defs>
          <polygon fill={`url(#${gradient})`} points={`0,${fillBase} ${path} 100,${fillBase}`} />
          <line
            x1={0}
            x2={100}
            y1={y(first.value)}
            y2={y(first.value)}
            stroke="var(--color-muted)"
            strokeDasharray="4 5"
            opacity=".65"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            fill="none"
            points={path}
            stroke={color}
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {active !== null && (
          <>
            <span className="an-crosshair" style={{ left: `${left}%` }} />
            <div
              className="an-tip"
              style={{
                left: `${left}%`,
                transform: `translateX(-${left}%)`,
                ...(top < 45 ? { bottom: 0 } : { top: 0 }),
              }}
            >
              {label}
              <strong>{value}</strong>
              {mode === 'equity' && selected > 0 && (
                <span className={pnlColor(row.value - first.value)}>
                  {amounts.signedMoney(row.value - first.value, currency)}
                </span>
              )}
            </div>
          </>
        )}
        <span className="an-dot" style={{ left: `${left}%`, top: `${top}%`, color }} />
        <div className="an-x" aria-hidden="true">
          {datesForAxis(first, last).map((date, i) => (
            <span key={i}>{date}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Bars share a zero baseline and the selected month with the trading calendar. */
export function MonthlyPnlChart({
  months,
  currency,
  rate,
  selected,
  onSelect,
}: {
  months: PeriodPnl[]
  currency: string
  rate: number
  selected: string
  onSelect: (month: string) => void
}) {
  const amounts = useAmounts()
  const { ticks, y } = scale([0, ...months.map((m) => m.pnl * rate)])
  const zero = y(0)
  return (
    <div className="an-plot an-months">
      <MoneyAxis ticks={ticks} currency={currency} />
      <div className="an-bars">
        <GridLines ticks={ticks} />
        <span className="an-zero" style={{ top: `${zero}%` }} />
        {months.map(({ month, count, pnl }, i) => {
          const top = y(pnl * rate)
          const money = amounts.signedMoney(pnl * rate, currency)
          const label = `${formatMonth(month, 'long')}, ${money}, ${count} ${count === 1 ? 'trade' : 'trades'}`
          return (
            <button
              type="button"
              key={month}
              aria-label={label}
              title={label}
              aria-pressed={month === selected}
              onClick={() => onSelect(month)}
            >
              <span
                className={`an-bar ${pnlColor(pnl)}`}
                style={{ top: `${Math.min(zero, top)}%`, height: `${Math.abs(zero - top)}%` }}
              />
              <span className={i % 2 === 1 && months.length > 6 ? 'an-skip' : ''}>
                {formatMonth(month)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function OutcomeRing({
  stats,
  onSelect,
}: {
  stats: TradeStats
  onSelect: (outcome: Outcome) => void
}) {
  const [focus, setFocus] = useState<Outcome | null>(null)
  const slices = [
    { key: 'wins', name: 'Wins', count: stats.wins, color: 'var(--color-gain)' },
    { key: 'losses', name: 'Losses', count: stats.losses, color: 'var(--color-loss)' },
    { key: 'breakeven', name: 'Break-even', count: stats.breakeven, color: 'var(--color-muted)' },
  ] as const
  const split = slices.filter((s) => s.count).length > 1
  return (
    <div className="an-outcomes">
      <div className="an-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {slices.map(({ key, color, count }, index) => {
            const percent = (count / stats.closedCount) * 100
            const offset = slices.slice(0, index).reduce((n, s) => n + s.count, 0)
            const gap = split ? Math.min(1, percent / 2) : 0
            return (
              count > 0 && (
                <circle
                  key={key}
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke={color}
                  strokeWidth={focus === key ? 10 : 9}
                  pathLength={100}
                  strokeDasharray={`${percent - gap} 100`}
                  strokeDashoffset={(-offset / stats.closedCount) * 100 - gap / 2}
                  opacity={focus && focus !== key ? 0.45 : 1}
                  onPointerEnter={() => setFocus(key)}
                  onPointerLeave={() => setFocus(null)}
                  onClick={() => onSelect(key)}
                />
              )
            )
          })}
        </svg>
        <strong>{formatRatioPercent(stats[focus ?? 'wins'] / stats.closedCount)}</strong>
        {focus === 'losses' ? 'Loss rate' : focus === 'breakeven' ? 'Break-even' : 'Win rate'}
      </div>
      <ul>
        {slices.map(({ key, name, count, color }) => (
          <li key={key}>
            <button
              type="button"
              aria-haspopup="dialog"
              disabled={!count}
              onFocus={() => setFocus(key)}
              onBlur={() => setFocus(null)}
              onPointerEnter={() => count && setFocus(key)}
              onPointerLeave={() => setFocus(null)}
              onClick={() => onSelect(key)}
            >
              <span style={{ background: color }} />
              {name}
              <strong>{count}</strong>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
