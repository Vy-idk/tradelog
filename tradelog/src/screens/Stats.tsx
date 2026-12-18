import {
  CalendarRange,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  Wallet,
  X,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EquityChart } from '../components/Charts.tsx'
import Modal from '../components/Modal.tsx'
import { MonthlyCard, PnlCalendar } from '../components/PnlCalendar.tsx'
import { StaleLabel } from '../components/Price.tsx'
import Screen, { EmptyState } from '../components/Screen.tsx'
import { BreakdownCard, TradeOutcomes, TradeStatistics } from '../components/StatCard.tsx'
import { pnlColor, primaryActionClass } from '../components/styles.ts'
import { useFxRates, useFxRefresh } from '../db/fx.ts'
import { priceFailure, useLivePrices, usePriceRefresh, usePriceStatus } from '../db/quotes.ts'
import type { StatsRange } from '../db/schema.ts'
import { updateSettings, useLoadedSettings } from '../db/settings.ts'
import { useTrades } from '../db/trades.ts'
import { analyze, curveRows, type Analysis, type CurveMode } from '../lib/analytics.ts'
import { useAmounts } from '../lib/amounts.ts'
import { isIsoDate, today } from '../lib/dates.ts'
import { formatDateRange, formatDays, formatSignedPercent } from '../lib/format.ts'
import { accountValue, openCost, TRADE_CURRENCY, type AccountValue } from '../lib/fx.ts'
import { distinctSorted } from '../lib/journal.ts'
import { BREAKEVEN, isClosed } from '../lib/pnl.ts'
import { isStale } from '../lib/prices.ts'
import { useNow } from '../lib/useNow.ts'
import { useOnline } from '../lib/useOnline.ts'
import { useReportAmounts } from '../lib/useReportAmounts.ts'
import './analytics.css'

const ranges: { value: StatsRange; label: string; name: string }[] = [
  { value: '30d', label: '30D', name: 'Last 30 days' },
  { value: '90d', label: '90D', name: 'Last 90 days' },
  { value: 'ytd', label: 'YTD', name: 'Year to date' },
  { value: '1y', label: '1Y', name: 'Last 365 days' },
  { value: 'all', label: 'All', name: 'All time' },
]

function RangeSwitch({ range }: { range: StatsRange }) {
  return (
    <div className="an-switch an-range" role="group" aria-label="Period">
      {ranges.map(({ value, label, name }) => (
        <button
          key={value}
          type="button"
          title={name}
          aria-label={label + ' · ' + name}
          aria-pressed={value === range}
          onClick={() => updateSettings({ statsRange: value })}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function CurrencySwitch({ data }: { data: Analysis }) {
  if (data.currencies.length < 2) return null
  return (
    <label className="an-select">
      {data.currency}
      <ChevronDown size={15} />
      <select
        aria-label="Display currency"
        value={data.currency}
        onChange={(event) => updateSettings({ statsCurrency: event.target.value })}
      >
        {data.currencies.map((code) => (
          <option key={code}>{code}</option>
        ))}
      </select>
    </label>
  )
}

type ReportProps = { data: Analysis; account: AccountValue | null; stale: ReactNode }

/** The current account always uses the full history, regardless of the range. */
function AccountSummary({ data, account, stale }: ReportProps) {
  const { signed, money } = useReportAmounts(data)
  if (!account) return null
  const { value, cash, positions, realized, unrealized, open, priced } = account
  const unpriced = open - priced
  if (!data.known && !open) {
    return (
      <p className="an-account an-sub">
        <Link to="/settings">Add a balance</Link> to track account equity and returns.
      </p>
    )
  }
  return (
    <details className="an-account">
      <summary>
        <Wallet size={15} />
        {data.known && (
          <span>
            Account value <strong>{money(value)}</strong>
          </span>
        )}
        {open > 0 && (
          <span className="an-open">
            Open P&amp;L{' '}
            <strong className={pnlColor(unrealized)}>{priced ? signed(unrealized) : '—'}</strong>
          </span>
        )}
        {unpriced > 0 && <span>{unpriced} at cost</span>}
        {stale}
        <ChevronDown size={15} />
      </summary>
      <dl className="an-pairs">
        {cash !== null ? (
          <>
            <div>
              <dt>Cash</dt>
              <dd>{money(cash)}</dd>
            </div>
            <div>
              <dt>Open positions at cost</dt>
              <dd>{money(openCost(data.ranged))}</dd>
            </div>
            <div>
              <dt>Open positions now</dt>
              <dd>{money(positions)}</dd>
            </div>
          </>
        ) : (
          data.known && (
            <div>
              <dt>Starting balance</dt>
              <dd>{money(value - realized - unrealized)}</dd>
            </div>
          )
        )}
        <div>
          <dt>Realized P&amp;L · all time</dt>
          <dd>{signed(realized)}</dd>
        </div>
        <div>
          <dt>Open trades with prices</dt>
          <dd>
            {priced} of {open}
          </dd>
        </div>
      </dl>
      {unpriced > 0 && (
        <p className="an-sub">Unpriced trades count at cost and add no open P&amp;L.</p>
      )}
      {!data.known && <Link to="/settings">Add a balance to see account value</Link>}
    </details>
  )
}

const modes: { value: CurveMode; label: string }[] = [
  { value: 'pnl', label: 'P&L' },
  { value: 'equity', label: 'Equity' },
  { value: 'drawdown', label: 'Drawdown' },
]

function CalculationNotes({ data }: { data: Analysis }) {
  const [open, setOpen] = useState(false)
  const { money } = useReportAmounts(data)
  return (
    <>
      <button
        className="an-help"
        type="button"
        aria-label="How performance is calculated"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <CircleHelp size={15} />
      </button>
      <Modal open={open} title="Performance metrics" onClose={() => setOpen(false)}>
        <button
          type="button"
          aria-label="Close"
          className="icon-btn modal-close"
          onClick={() => setOpen(false)}
        >
          <X size={18} />
        </button>
        <div className="space-y-3 text-sm text-muted">
          <p>
            Net P&amp;L includes every exit in the period, including partial closes, after fees.
            {data.known && data.start > 0 && ` Return uses opening equity of ${money(data.start)}.`}
          </p>
          <p>
            Equity adds realized P&amp;L to the opening value. Only the last point can include open
            trades. Unpriced positions count at cost.
          </p>
          <p>
            Drawdown measures the drop from the highest realized balance so far, using daily closes.
          </p>
          <p>
            Win rate includes break-even trades in the total. Streaks skip them. Profit factor
            divides total profits by total losses in absolute terms.
          </p>
        </div>
      </Modal>
    </>
  )
}

function Performance(props: ReportProps) {
  const { data, account } = props
  const { drawdown, stats, currency, start, known, from } = data
  const [mode, setMode] = useState<CurveMode>('pnl')
  const amounts = useAmounts()
  const { signed, money } = useReportAmounts(data)
  const live = account && account.priced > 0 ? account.value : undefined
  const rows = useMemo(() => curveRows(data, mode, live), [data, mode, live])
  const last = rows.at(-1)!
  const isEquity = mode === 'equity'
  const isRisk = mode === 'drawdown'
  const noDecline = Math.abs(drawdown.amount) < BREAKEVEN
  const pct = known && start > 0 ? (stats.totalPnl / start) * 100 : null

  let heading = 'Net realized P&L'
  let metric = signed(stats.totalPnl)
  let badge = pct
  let description: ReactNode = (
    <>
      <CalendarRange size={14} />
      {formatDateRange(from, last.date)} · {data.days.size}{' '}
      {data.days.size === 1 ? 'trading day' : 'trading days'}
    </>
  )
  if (isEquity) {
    heading = known ? 'Account equity' : 'Cumulative P&L'
    metric = amounts.money(last.value, currency)
    badge = null
    description = (
      <>
        Started at {money(start)}
        {last.kind === 'live' ? ' · Last point includes open trades' : ' · Closed trades only'}
      </>
    )
  } else if (isRisk) {
    heading = 'Max drawdown'
    metric = noDecline ? 'None' : signed(drawdown.amount)
    badge = noDecline ? null : drawdown.pct
    description = noDecline ? (
      'No end-of-day decline'
    ) : (
      <>
        {formatDateRange(drawdown.peakDate ?? from, drawdown.troughDate)}
        {' · '}
        {data.recoveryDays === null
          ? 'Peak not recovered'
          : `Recovered ${formatDays(data.recoveryDays)} after trough`}
      </>
    )
  }

  return (
    <section className="an-card an-performance">
      <div className="an-heading">
        <div className="an-title">
          <h2>{heading}</h2>
          <CalculationNotes data={data} />
        </div>
        <div role="group" aria-label="Performance chart" className="an-switch">
          {modes.map(({ value, label }) => (
            <button
              type="button"
              key={value}
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="an-metric">
        <strong>{metric}</strong>
        {badge !== null && (
          <span
            className={pnlColor(badge)}
            title={!isRisk ? `Return on opening equity of ${money(start)}` : undefined}
          >
            {formatSignedPercent(badge)}
          </span>
        )}
      </div>
      <div className="an-sub">{description}</div>
      <EquityChart key={mode + from} rows={rows} mode={mode} currency={currency} />
      <AccountSummary {...props} />
    </section>
  )
}

function AnalyticsGrid(props: ReportProps) {
  const { data } = props
  const [selected, setSelected] = useState<string | null>(null)
  const index = data.months.findIndex((row) => row.month === selected)
  const monthIndex = index < 0 ? data.months.length - 1 : index
  const month = { data, monthIndex, onMonth: setSelected }
  return (
    <div className="an-dashboard">
      <Performance {...props} />
      <TradeOutcomes data={data} />
      <PnlCalendar {...month} />
      <BreakdownCard data={data} />
      <MonthlyCard {...month} />
      <TradeStatistics data={data} />
    </div>
  )
}

function EmptyReport({ data, account, stale }: ReportProps) {
  const hasOpen = data.stats.openCount > 0
  return (
    <>
      {account && (hasOpen || data.known) && (
        <div className="an-card">
          <AccountSummary data={data} account={account} stale={stale} />
        </div>
      )}
      {data.everClosed ? (
        <EmptyState
          icon={<CalendarRange />}
          title="No exits in this period"
          text="Choose a longer period to include earlier trades."
          action={
            <button
              type="button"
              className={primaryActionClass}
              onClick={() => updateSettings({ statsRange: 'all' })}
            >
              Show all time
            </button>
          }
        />
      ) : (
        <EmptyState
          icon={<ChartNoAxesCombined />}
          title={hasOpen ? 'Close a trade to see performance' : 'Your first trade starts the chart'}
          text="As trades close, track net returns, drawdowns and results by day, symbol or strategy."
          action={
            <Link to={hasOpen ? '/journal' : '/trade/new'} className={primaryActionClass}>
              {hasOpen ? 'Go to journal' : 'Log a trade'}
            </Link>
          }
        />
      )}
    </>
  )
}

function Stats() {
  const trades = useTrades()
  const settings = useLoadedSettings()
  const rates = useFxRates()
  const amounts = useAmounts()
  const online = useOnline()
  const status = usePriceStatus()
  const now = useNow(15_000)
  const date = today(new Date(now))

  const data = useMemo(() => {
    if (!trades || !settings || rates === undefined) return undefined
    return analyze(trades, settings, rates, date)
  }, [trades, settings, rates, date])
  useFxRefresh(Boolean(data && data.currencies.length > 1))

  const symbols = useMemo(
    () => distinctSorted((trades ?? []).filter((t) => !isClosed(t)).map((t) => t.symbol)),
    [trades],
  )
  const prices = useLivePrices(symbols, now)?.prices
  usePriceRefresh(
    symbols,
    { apiKey: settings?.finnhubApiKey ?? '', relayUrl: settings?.priceRelayUrl ?? '' },
    online,
    status.retryAt,
  )
  const account = useMemo(() => {
    if (!trades || !settings || !prices) return null
    const quotes = new Map([...prices].map(([s, p]) => [s, p.price]))
    return accountValue(settings, trades, quotes, TRADE_CURRENCY, rates)
  }, [trades, settings, prices, rates])

  if (!data || !settings) return <Screen title="Analytics" />

  // A recent cached price can already be stale after a failed regular or extended refresh.
  let stale: ReactNode = null
  let manual = false
  let oldest = Infinity
  for (const symbol of symbols) {
    const price = prices?.get(symbol)
    if (price?.source === 'manual') manual = true
    const failure = priceFailure(price, symbol, status, online)
    if (price && price.fetchedAt < oldest && isStale(price, failure, now)) {
      oldest = price.fetchedAt
      stale = <StaleLabel price={price} failure={failure} now={now} />
    }
  }

  const props = {
    data,
    account,
    stale: (
      <>
        {manual && <span className="text-amber-200">Manual prices</span>}
        {stale}
      </>
    ),
  }
  const period = data.everClosed && <RangeSwitch range={settings.statsRange} />
  return (
    <Screen
      title="Analytics"
      action={
        <div className="an-controls">
          {period}
          <CurrencySwitch data={data} />
        </div>
      }
    >
      <div className="an-report">
        {period}
        {data.missing && (
          <p className="an-warning" role="status">
            No saved {data.missing} rate. Showing USD
            {data.known ? '.' : ' without an account balance.'} Rates refresh when you’re online.
          </p>
        )}
        {data.stats.closedCount ? <AnalyticsGrid {...props} /> : <EmptyReport {...props} />}
        {data.currency !== TRADE_CURRENCY && rates && (
          <p className="an-sub">
            {amounts.hidden
              ? 'Converted from USD'
              : `1 USD = ${amounts.money(data.rate, data.currency)}`}
            {' · '}ECB reference rate{isIsoDate(rates.date) && ` · ${formatDateRange(rates.date)}`}
          </p>
        )}
      </div>
    </Screen>
  )
}

export default Stats
