import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  CloudOff,
  DatabaseBackup,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import Screen from '../components/Screen.tsx'
import Modal from '../components/Modal.tsx'
import DailyReview from '../components/DailyReview.tsx'
import BackupReminder from '../components/BackupReminder.tsx'
import { Allocation, OverviewWatch, PositionTable } from '../components/OverviewPanels.tsx'
import PortfolioChart from '../components/PortfolioChart.tsx'
import { pnlColor } from '../components/styles.ts'
import { useDemo } from '../db/demo.ts'
import { useFxRates, useFxRefresh } from '../db/fx.ts'
import { usePortfolio, type Portfolio } from '../lib/usePortfolio.ts'
import { useReportAmounts } from '../lib/useReportAmounts.ts'
import { analyze, type Analysis } from '../lib/analytics.ts'
import { overviewSeries, windows, type WindowKey } from '../lib/dashboard.ts'
import { today } from '../lib/dates.ts'
import { accountValue, type AccountValue } from '../lib/fx.ts'
import { formatFactor, formatRatioPercent, formatSignedPercent } from '../lib/format.ts'
import { sessionAt } from '../lib/market.ts'
import './overview.css'

const dateText = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
})
const sessions = {
  regular: 'Market hours',
  pre: 'Pre-market',
  post: 'After hours',
  closed: 'Outside hours',
}

function Clock({ p }: { p: Portfolio }) {
  const session = sessionAt(p.now)
  return (
    <div className="desk-clock">
      {!p.online ? (
        <span className="off">
          <CloudOff size={16} /> Offline
        </span>
      ) : (
        <span
          className="session"
          title="Typical US trading hours in New York. Holidays and early closes may differ."
        >
          <i data-session={session} />
          {sessions[session]}
          <span>{clock.format(p.now)} ET</span>
        </span>
      )}
      <span className="desk-date">
        <CalendarDays size={15} />
        {dateText.format(p.now)}
      </span>
      <DailyReview p={p} />
      {p.canRefresh && (
        <button
          className="icon-btn"
          aria-label="Refresh prices"
          title="Refresh prices"
          onClick={p.refresh}
          disabled={p.status.refreshing}
        >
          <RefreshCw className={p.status.refreshing ? 'animate-spin' : ''} size={16} />
        </button>
      )}
    </div>
  )
}

function OverviewHero({ data, account }: { data: Analysis; account: AccountValue | null }) {
  const [period, setPeriod] = useState<WindowKey>('All')
  const [help, setHelp] = useState(false)
  const money = useReportAmounts(data)
  const { points, stats, pct, value } = useMemo(
    () => overviewSeries(data, account?.value ?? null, period),
    [data, account, period],
  )
  const equity = data.known && account !== null
  const allTime = period === 'All' && equity
  const gain = allTime ? account.value - data.start : stats.totalPnl
  const percent = allTime && data.start > 0 ? (gain / data.start) * 100 : pct
  const Trend = gain >= 0 ? ArrowUpRight : ArrowDownRight
  const rate = stats.winRate
  const pf = stats.profitFactor
  const open = account && (!account.open || account.priced) ? account.unrealized : null
  return (
    <section className="panel overview-hero" aria-label="Equity overview">
      <div className="hero-top">
        <div className="hero-label">
          {equity ? 'Portfolio value' : 'Realized P&L'}
          <button aria-label="How this is calculated" onClick={() => setHelp(true)}>
            <CircleHelp size={15} />
          </button>
        </div>
        <div className="range-switch" role="group" aria-label="Chart period">
          {(Object.keys(windows) as WindowKey[]).map((k) => (
            <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>
              {k}
            </button>
          ))}
        </div>
        <div className="hero-value">
          <strong>{equity ? money.money(value) : money.signed(value)}</strong>
          <span>{data.currency}</span>
        </div>
        <div className="hero-change">
          {equity ? (
            <>
              <b className={pnlColor(gain)}>
                <Trend size={16} strokeWidth={2.2} />
                {money.signed(gain)}
                {percent !== null && <span>({formatSignedPercent(percent)})</span>}
              </b>
              <span>{allTime ? 'all time' : 'realized · ' + period}</span>
            </>
          ) : (
            <Link to="/settings" className="text-link">
              Set your account balance <ChevronRight size={14} />
            </Link>
          )}
        </div>
      </div>
      <PortfolioChart
        key={period}
        points={points}
        rate={data.rate}
        currency={data.currency}
        equity={equity}
      />
      <div className="hero-stats">
        <Link to="/journal?status=closed">
          <span>{equity ? 'Realized P&L' : 'Closed trades'}</span>
          <strong className={equity ? pnlColor(stats.totalPnl) : undefined}>
            {equity ? money.signed(stats.totalPnl) : stats.closedCount}
          </strong>
        </Link>
        <Link to="/journal?status=open">
          <span>Open P&L</span>
          <strong className={open === null ? '' : pnlColor(open)}>{money.signed(open)}</strong>
        </Link>
        <Link to="/stats">
          <span>Win rate</span>
          <strong>
            {rate === null ? '—' : formatRatioPercent(rate)}
            {rate !== null && (
              <svg className="win-meter" width="32" height="19" viewBox="0 0 32 19" aria-hidden>
                <path
                  d="M2 17A14 14 0 0 1 30 17"
                  stroke="#373d43"
                  fill="none"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M2 17A14 14 0 0 1 30 17"
                  stroke="var(--color-accent)"
                  pathLength="100"
                  strokeDasharray={`${rate * 100} 100`}
                  strokeLinecap="round"
                  fill="none"
                  strokeWidth="3.5"
                />
              </svg>
            )}
          </strong>
        </Link>
        <Link to="/stats">
          <span>Profit factor</span>
          <strong>
            {pf === null ? '—' : formatFactor(pf)}
            {pf !== null && (
              <span className="factor-meter" aria-hidden>
                <i style={{ width: (Number.isFinite(pf) ? (pf / (pf + 1)) * 100 : 100) + '%' }} />
              </span>
            )}
          </strong>
        </Link>
      </div>
      <Modal
        open={help}
        title={equity ? 'Portfolio value' : 'Realized P&L'}
        onClose={() => setHelp(false)}
      >
        <button aria-label="Close" className="icon-btn modal-close" onClick={() => setHelp(false)}>
          <X size={18} />
        </button>
        <div className="space-y-3 text-sm text-muted">
          <p>
            {equity
              ? 'The line follows realized equity at each close. Only the final point includes open positions at the latest saved prices. Unpriced positions are valued at entry.'
              : 'Without an account balance, the line shows closed trades after fees, starting at zero for the selected period.'}
          </p>
          <p>
            The all-time change includes open positions. Shorter periods show realized results only,
            relative to starting equity for that period. Win rate and profit factor count exits in
            the selected period.
          </p>
          <p>
            Open P&amp;L uses all currently priced positions, including fees. Quotes and currency
            conversions use the latest data saved on this device.
          </p>
        </div>
      </Modal>
    </section>
  )
}

function FirstTrade() {
  return (
    <div className="panel start-panel">
      <div className="start-art" aria-hidden>
        {[12, 18, 16, 25, 31, 29, 38, 35, 48, 61, 49, 40, 45, 63, 70, 66, 78, 90].map((v, i) => (
          <i key={i} style={{ height: v + '%', opacity: 0.15 + i / 22 }} />
        ))}
      </div>
      <h2>Start your journal</h2>
      <p>Log a trade to start tracking results, or bring back a saved journal.</p>
      <div>
        <Link to="/trade/new" className="btn-primary">
          <Plus size={17} /> Log a trade
        </Link>
        <Link to="/settings?focus=backup" className="btn-quiet">
          <DatabaseBackup size={16} /> Restore backup
        </Link>
        <Link to="/settings" className="btn-quiet">
          <SlidersHorizontal size={16} /> Set balance
        </Link>
      </div>
    </div>
  )
}

export default function Overview() {
  const p = usePortfolio()
  const demo = useDemo()
  const rates = useFxRates()
  const date = today(new Date(p.now))
  const { settings, trades, prices } = p
  const data = useMemo(
    () =>
      settings && trades && rates !== undefined
        ? analyze(trades, { ...settings, statsRange: 'all', statsCurrency: '' }, rates, date)
        : null,
    [settings, trades, rates, date],
  )
  useFxRefresh(Boolean(data && data.currencies.length > 1))
  const account = useMemo(
    () => (settings && trades ? accountValue(settings, trades, prices, 'USD', rates) : null),
    [settings, trades, prices, rates],
  )
  const manual = p.open.some((t) => p.live?.prices.get(t.symbol)?.source === 'manual')
  const stale = p.open.some((t) => p.stale(t.symbol))
  const unpriced = account && account.priced < account.open
  const ready = data && p.live && trades && p.watchlist
  return (
    <Screen title="Overview" action={<Clock p={p} />}>
      {!demo && <BackupReminder />}
      {ready && (
        <>
          {(data.missing || manual || stale || unpriced) && (
            <div className="quote-note">
              <span>
                {[
                  data.missing && `Missing ${data.missing} rate, showing USD`,
                  manual && 'Includes manual prices',
                  stale && 'Prices may be stale',
                  unpriced && `${account.open - account.priced} unpriced trades at cost`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <Link to={data.missing ? '/settings' : '/watchlist?view=positions'}>
                Review <ChevronRight size={14} />
              </Link>
            </div>
          )}
          <div className="overview-grid">
            {trades.length || data.known ? (
              <OverviewHero data={data} account={account} />
            ) : (
              <FirstTrade />
            )}
            <OverviewWatch portfolio={p} />
            {trades.length > 0 && <PositionTable portfolio={p} />}
            {p.positions.length > 0 && <Allocation portfolio={p} />}
          </div>
        </>
      )}
    </Screen>
  )
}
