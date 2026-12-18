import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Analysis } from '../lib/analytics.ts'
import { formatDays, formatFactor, formatRatioPercent, formatSignedPercent } from '../lib/format.ts'
import {
  BREAKEVEN,
  pnlByHolding,
  pnlBySide,
  pnlByStrategy,
  pnlBySymbol,
  pnlByTag,
  pnlByWeekday,
  tradesForGroup,
  type Outcome,
  type PnlRow,
} from '../lib/pnl.ts'
import { useReportAmounts } from '../lib/useReportAmounts.ts'
import { OutcomeRing } from './Charts.tsx'
import ReportTrades from './ReportTrades.tsx'
import { SymbolMark } from './SymbolMark.tsx'
import { pnlColor } from './styles.ts'

const outcomeTitles = {
  wins: 'Winning trades',
  losses: 'Losing trades',
  breakeven: 'Break-even trades',
}

export function TradeOutcomes({ data }: { data: Analysis }) {
  const { stats, drawdown } = data
  const { signed, money } = useReportAmounts(data)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const selection = useMemo(
    () =>
      !outcome
        ? null
        : {
            title: outcomeTitles[outcome],
            trades: tradesForGroup(data.ranged, 'outcome', outcome),
            showDates: true,
          },
    [data.ranged, outcome],
  )
  return (
    <section className="an-card an-results">
      <div className="an-heading">
        <h2>Trade outcomes</h2>
        <span>{stats.closedCount} closed</span>
      </div>
      <OutcomeRing stats={stats} onSelect={setOutcome} />
      <dl className="an-pairs">
        <div>
          <dt title="Gross profit divided by the size of gross losses">Profit factor</dt>
          <dd>{stats.profitFactor === null ? '—' : formatFactor(stats.profitFactor)}</dd>
        </div>
        <div>
          <dt>Average trade</dt>
          <dd className={pnlColor(stats.avgTrade!)}>{signed(stats.avgTrade)}</dd>
        </div>
        <div>
          <dt>Max drawdown</dt>
          <dd className={pnlColor(drawdown.amount)}>
            {Math.abs(drawdown.amount) < BREAKEVEN ? (
              'None'
            ) : (
              <>
                {drawdown.pct !== null && <small>{formatSignedPercent(drawdown.pct)} </small>}
                {signed(drawdown.amount)}
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Fees paid</dt>
          <dd>{money(stats.totalFees)}</dd>
        </div>
      </dl>
      <ReportTrades data={data} selection={selection} dismiss={() => setOutcome(null)} />
    </section>
  )
}

const daysHeld = (days: number | null) => (days === null ? '—' : formatDays(days))

export function TradeStatistics({ data }: { data: Analysis }) {
  const { stats, holding, runs } = data
  const { signed } = useReportAmounts(data)
  const size = Math.abs(runs.current)
  const streak =
    runs.current > 0
      ? size === 1
        ? '1 win'
        : `${size} wins`
      : size === 1
        ? '1 loss'
        : `${size} losses`
  const rows = [
    ['Average P&L', signed(stats.avgWin), signed(stats.avgLoss)],
    ['Largest trade', signed(stats.largestWin), signed(stats.largestLoss)],
    ['Gross P&L', signed(stats.grossProfit), signed(stats.grossLoss)],
    ['Average hold', daysHeld(holding.wins), daysHeld(holding.losses)],
    ['Longest streak', runs.longestWin, runs.longestLoss],
  ]
  return (
    <section className="an-card an-stats">
      <div className="an-heading">
        <h2>Wins and losses</h2>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col" className="text-gain">
              Winners
            </th>
            <th scope="col" className="text-loss">
              Losers
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, win, loss]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{win}</td>
              <td>{loss}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="an-pairs">
        <div>
          <dt>Average hold · all trades</dt>
          <dd>{daysHeld(holding.all)}</dd>
        </div>
        <div>
          <dt title="By exit date, skipping break-even trades">Current streak</dt>
          <dd className={pnlColor(runs.current)}>{runs.current ? streak : '—'}</dd>
        </div>
      </dl>
    </section>
  )
}

const weekdayName = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const holdingLabels = ['Same day', '1–7 days', '8–30 days', '31+ days']

const views = {
  symbol: { label: 'Symbol', group: pnlBySymbol },
  strategy: { label: 'Strategy', group: pnlByStrategy },
  tag: { label: 'Tag', group: pnlByTag },
  side: { label: 'Side', group: pnlBySide },
  weekday: { label: 'Weekday', group: pnlByWeekday },
  holding: { label: 'Hold time', group: pnlByHolding },
}
type View = keyof typeof views

function rowTitle(view: View, key: string) {
  switch (view) {
    case 'strategy':
      return key || 'No strategy'
    case 'tag':
      return key ? `#${key}` : 'No tag'
    case 'side':
      return key === 'long' ? 'Long' : 'Short'
    case 'weekday':
      return weekdayName.format(new Date(2026, 0, 4 + Number(key))) // Sunday + day
    case 'holding':
      return holdingLabels[Number(key)]
    default:
      return key
  }
}

type By = 'count' | 'rate' | 'pnl'
type Order = { by: By; ascending: boolean }
const columns: { label: string; by: By }[] = [
  { label: 'Trades', by: 'count' },
  { label: 'Win %', by: 'rate' },
  { label: 'Net P&L', by: 'pnl' },
]
const valueOf = (row: PnlRow, by: By) => (by === 'rate' ? row.wins / row.count : row[by])

const LIMIT = 6
export function BreakdownCard({ data }: { data: Analysis }) {
  const [view, setView] = useState<View>('symbol')
  const [order, setOrder] = useState<Order | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const { signed } = useReportAmounts(data)
  const selection = useMemo(
    () =>
      detail === null
        ? null
        : {
            title: rowTitle(view, detail),
            trades: tradesForGroup(data.ranged, view, detail),
            showDates: true,
          },
    [detail, view, data.ranged],
  )
  const rows = useMemo(() => {
    const groups = views[view].group(data.ranged)
    if (!order) return groups
    const direction = order.ascending ? 1 : -1
    return groups.sort((a, b) => direction * (valueOf(a, order.by) - valueOf(b, order.by)))
  }, [view, data.ranged, order])
  const max = rows.reduce((biggest, row) => Math.max(biggest, Math.abs(row.pnl)), 0)
  const shown = expanded ? rows : rows.slice(0, LIMIT)
  const label = views[view].label

  return (
    <section className="an-card an-breakdown">
      <div className="an-heading">
        <h2>Breakdown</h2>
        <label className="an-select">
          {label}
          <ChevronDown size={15} />
          <select
            aria-label="Break down P&L by"
            value={view}
            onChange={(event) => {
              setView(event.target.value as View)
              setOrder(null)
              setExpanded(false)
            }}
          >
            {Object.entries(views).map(([value, item]) => (
              <option value={value} key={value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            {columns.map((col) => {
              const sorted = order?.by === col.by
              const Arrow = order?.ascending ? ArrowUp : ArrowDown
              return (
                <th
                  key={col.by}
                  scope="col"
                  aria-sort={sorted ? (order.ascending ? 'ascending' : 'descending') : undefined}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOrder({
                        by: col.by,
                        ascending: Boolean(sorted && !order.ascending),
                      })
                    }
                  >
                    {sorted && <Arrow size={12} />}
                    {col.label}
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.key} onClick={() => setDetail(row.key)}>
              <th scope="row">
                <button
                  type="button"
                  className="an-group-label"
                  aria-haspopup="dialog"
                  aria-description="Show matching trades"
                >
                  {view === 'symbol' && <SymbolMark symbol={row.key} size={23} />}
                  <span>{rowTitle(view, row.key)}</span>
                  <ChevronRight size={13} />
                </button>
              </th>
              <td>{row.count}</td>
              <td>{formatRatioPercent(row.wins / row.count)}</td>
              <td className={pnlColor(row.pnl)}>
                <strong>{signed(row.pnl)}</strong>
                <div className="an-scale">
                  <span style={{ width: max ? `${(Math.abs(row.pnl) / max) * 100}%` : 0 }} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > LIMIT && (
        <button
          type="button"
          className="an-more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show less' : `View all ${rows.length}`}
          <ChevronDown size={15} />
        </button>
      )}
      {view === 'tag' && <p className="an-sub">Each trade counts once per tag.</p>}
      {view === 'weekday' && <p className="an-sub">Grouped by exit date.</p>}
      <ReportTrades data={data} selection={selection} dismiss={() => setDetail(null)} />
    </section>
  )
}
