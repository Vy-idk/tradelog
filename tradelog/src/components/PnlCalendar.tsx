import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { calendarMonth, type Analysis } from '../lib/analytics.ts'
import { parseIsoDate } from '../lib/dates.ts'
import { formatDateRange, formatMonth } from '../lib/format.ts'
import { BREAKEVEN } from '../lib/pnl.ts'
import { useReportAmounts } from '../lib/useReportAmounts.ts'
import { MonthlyPnlChart } from './Charts.tsx'
import ReportTrades from './ReportTrades.tsx'
import { pnlColor } from './styles.ts'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const tradeCount = (n: number) => `${n} ${n === 1 ? 'trade' : 'trades'}`

/** Keep cells legible at phone width. Selecting a day reveals the exact, localised amount. */
function compactPnl(value: number) {
  const size = Math.abs(value)
  if (size < BREAKEVEN) return '0'
  const amount = size < 1 ? '<1' : size < 999.5 ? Math.round(size) : compact.format(size)
  return `${value < 0 ? '−' : '+'}${amount}`
}

type MonthProps = {
  data: Analysis
  monthIndex: number
  onMonth: (month: string) => void
}

function MonthPicker({ data: { months }, monthIndex, onMonth }: MonthProps) {
  const current = months[monthIndex]
  if (months.length < 2) return <span>{formatMonth(current.month, 'long')}</span>
  return (
    <div className="an-pager">
      <button
        type="button"
        aria-label="Previous month"
        disabled={monthIndex === 0}
        onClick={() => onMonth(months[monthIndex - 1].month)}
      >
        <ChevronLeft size={17} />
      </button>
      <label className="an-select">
        {formatMonth(current.month, 'long')}
        <ChevronDown size={14} />
        <select
          aria-label="Calendar month"
          value={current.month}
          onChange={(event) => onMonth(event.target.value)}
        >
          {months
            .filter((m) => m.count || m.month === current.month)
            .map(({ month }) => (
              <option key={month} value={month}>
                {formatMonth(month, 'long')}
              </option>
            ))}
        </select>
      </label>
      <button
        type="button"
        aria-label="Next month"
        disabled={monthIndex === months.length - 1}
        onClick={() => onMonth(months[monthIndex + 1].month)}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  )
}

export function PnlCalendar(props: MonthProps) {
  const { data, monthIndex } = props
  const { hidden, signed } = useReportAmounts(data)
  const [selected, setSelected] = useState<string | null>(null)
  const { month, pnl, count } = data.months[monthIndex]
  const { dates, active, max, offset } = calendarMonth(month, data.days)
  const selection = active.find((day) => day.date === selected)
  const wins = active.filter((day) => day.pnl >= BREAKEVEN).length
  const losses = active.filter((day) => day.pnl <= -BREAKEVEN).length
  return (
    <section className="an-card an-calendar" id="pnl-calendar" tabIndex={-1}>
      <div className="an-heading">
        <h2>P&amp;L calendar</h2>
        <MonthPicker {...props} />
      </div>
      <p className="an-sub">
        <strong className={pnlColor(pnl)}>{signed(pnl)}</strong>
        <span>
          {tradeCount(count)} · {data.currency}
        </span>
      </p>
      <div className="an-dates">
        {weekdays.map((day) => (
          <span key={day}>{day}</span>
        ))}
        {dates.map(({ date, number, day }) => {
          const label = day
            ? `${formatDateRange(date)}, ${tradeCount(day.trades.length)}, ${signed(day.pnl)}`
            : formatDateRange(date)
          const compactValue = day ? (hidden ? '•••' : compactPnl(day.pnl * data.rate)) : ''
          const shade = day && max ? Math.round(10 + 18 * Math.sqrt(Math.abs(day.pnl) / max)) : 10
          return (
            <button
              key={date}
              type="button"
              className={day ? pnlColor(day.pnl) : ''}
              disabled={!day}
              aria-label={day ? formatDateRange(date) + ' ' + compactValue : label}
              aria-description={day ? label : undefined}
              aria-current={date === data.today ? 'date' : undefined}
              aria-haspopup={day ? 'dialog' : undefined}
              title={day ? label : undefined}
              style={{
                gridColumnStart: number === 1 ? offset + 1 : undefined,
                background: day
                  ? `color-mix(in srgb, currentColor ${shade}%, transparent)`
                  : undefined,
              }}
              onClick={() => setSelected(date)}
            >
              <span>{number}</span>
              {day && <b>{compactValue}</b>}
            </button>
          )
        })}
      </div>
      {count > 0 ? (
        <div className="an-day-key">
          <span>
            <i className="text-gain" />
            {wins} winning
          </span>
          <span>
            <i className="text-loss" />
            {losses} losing
          </span>
          {active.length > wins + losses && <span>{active.length - wins - losses} flat</span>}
          <span>Select a day for trades</span>
        </div>
      ) : (
        <p className="an-sub">No trades closed this month.</p>
      )}
      <ReportTrades
        data={data}
        selection={
          selection
            ? {
                title: longDate.format(parseIsoDate(selection.date)),
                trades: selection.trades.map((point) => data.byId.get(point.tradeId)!),
              }
            : null
        }
        dismiss={() => setSelected(null)}
      />
    </section>
  )
}

const WINDOW = 12

export function MonthlyCard({ data, monthIndex, onMonth }: MonthProps) {
  const { signed } = useReportAmounts(data)
  const { months, currency, rate } = data
  const { month, pnl, count } = months[monthIndex]
  // Page backwards in years so the latest page always has the last twelve months.
  const end = months.length - Math.floor((months.length - 1 - monthIndex) / WINDOW) * WINDOW
  const start = Math.max(0, end - WINDOW)
  const visible = months.slice(start, end)
  const first = visible[0].month
  const last = visible.at(-1)!.month
  const period =
    first === last
      ? formatMonth(first, 'long')
      : first.slice(0, 4) === last.slice(0, 4)
        ? first.slice(0, 4)
        : `${formatMonth(first, 'year')} – ${formatMonth(last, 'year')}`
  function viewDays() {
    const calendar = document.getElementById('pnl-calendar')
    calendar?.focus({ preventScroll: true })
    calendar?.scrollIntoView({ block: 'start' })
  }
  return (
    <section className="an-card an-history">
      <div className="an-heading">
        <h2>Monthly P&amp;L</h2>
        {months.length > WINDOW ? (
          <div className="an-pager">
            <button
              type="button"
              disabled={start === 0}
              aria-label="Earlier months"
              onClick={() => onMonth(months[start - 1].month)}
            >
              <ChevronLeft size={17} />
            </button>
            <span>{period}</span>
            <button
              type="button"
              disabled={end === months.length}
              aria-label="Later months"
              onClick={() => onMonth(months[end].month)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        ) : (
          <span>{period}</span>
        )}
      </div>
      <MonthlyPnlChart
        months={visible}
        currency={currency}
        rate={rate}
        selected={month}
        onSelect={onMonth}
      />
      <div className="an-month-summary">
        <div aria-live="polite">
          <span>
            {formatMonth(month, 'long')} · {tradeCount(count)}
          </span>
          <strong className={pnlColor(pnl)}>{signed(pnl)}</strong>
        </div>
        <button type="button" onClick={viewDays}>
          View days <ArrowUpRight size={15} />
        </button>
      </div>
    </section>
  )
}
