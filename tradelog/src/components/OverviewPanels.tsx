import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronDown, ChevronRight, Layers, Plus, Star } from 'lucide-react'
import { useDemo } from '../db/demo.ts'
import type { Position } from '../lib/positions.ts'
import { evaluatePlan } from '../lib/plan.ts'
import { useAmounts } from '../lib/amounts.ts'
import { exposure, type GroupBy } from '../lib/dashboard.ts'
import type { Portfolio } from '../lib/usePortfolio.ts'
import {
  formatAveragePrice,
  formatClock,
  formatDateRange,
  formatPrice,
  formatRatioPercent,
  formatSignedPercent,
} from '../lib/format.ts'
import { isClosed, returnPct, tradePnl } from '../lib/pnl.ts'
import { Sparkline } from './Sparkline.tsx'
import { SymbolMark, companyName } from './SymbolMark.tsx'
import { EmptyState } from './Screen.tsx'
import { pnlColor } from './styles.ts'

export function OverviewWatch({ portfolio: p }: { portfolio: Portfolio }) {
  const demo = useDemo()
  const list = p.watchlist ?? []
  return (
    <section className="panel overview-watch" aria-labelledby="watch-title">
      <div className="panel-top">
        <h2 className="panel-title" id="watch-title">
          Watchlist
        </h2>
        <div className="flex gap-3 items-center">
          <Link
            aria-label="Add symbol"
            title="Add symbol"
            className="small-square"
            to="/watchlist?add=1"
          >
            <Plus size={17} />
          </Link>
          <Link to="/watchlist" className="text-link">
            View all <ArrowRight size={15} />
          </Link>
        </div>
      </div>
      {!list.length ? (
        <EmptyState
          title="Follow a symbol"
          icon={<Star size={21} />}
          text="Track price moves, targets and upcoming earnings."
          action={
            <Link to="/watchlist?add=1" className="btn-quiet">
              <Plus size={16} /> Add symbol
            </Link>
          }
        />
      ) : (
        <div className="mini-list">
          {list.slice(0, 6).map(({ symbol, note }) => {
            const quote = p.live?.quotes.get(symbol)
            const live = p.live?.prices.get(symbol)
            const name = companyName(symbol) || note || 'Watchlist'
            const manual = live?.source === 'manual'
            const stale = p.stale(symbol)
            const history = quote?.history
            return (
              <Link
                key={symbol}
                to={'/watchlist?symbol=' + encodeURIComponent(symbol)}
                className="mini-row"
              >
                <SymbolMark symbol={symbol} size={37} />
                <span className="instrument">
                  <strong>{symbol}</strong>
                  <small>
                    {manual || stale ? (
                      <span className="text-amber-200">
                        {manual ? 'Manual' : 'Stale'} · {formatClock(live!.fetchedAt)}
                      </span>
                    ) : (
                      name
                    )}
                  </small>
                </span>
                {live && (
                  <Sparkline
                    values={history}
                    up={manual ? (history?.[0] ?? 0) <= live.price : live.changePct >= 0}
                  />
                )}
                <span className="mini-price">
                  <strong>{live ? '$' + formatPrice(live.price) : '—'}</strong>
                  {!live ? (
                    <small>Set price</small>
                  ) : manual ? (
                    <small>Manual</small>
                  ) : (
                    <small className={pnlColor(live.changePct)}>
                      {formatSignedPercent(live.changePct)}
                    </small>
                  )}
                </span>
              </Link>
            )
          })}
        </div>
      )}
      {!demo && list.length > 0 && !p.settings?.finnhubApiKey && (
        <Link to="/settings?focus=api-key" className="connect-link">
          Connect Finnhub for quotes <ArrowRight size={14} />
        </Link>
      )}
    </section>
  )
}

const colors = ['#bdf677', '#80aeff', '#ad93fb', '#ffb574', '#50d8c3', '#ec8ea8']

export function Allocation({ portfolio: p }: { portfolio: Portfolio }) {
  const amounts = useAmounts()
  const [by, setBy] = useState<GroupBy>('Symbol')
  const [hover, setHover] = useState<number | null>(null)
  const plans = p.open.map(evaluatePlan)
  const stops = plans.flatMap((plan) => (plan.stop === null ? [] : [plan.stop]))
  const targets = plans.flatMap((plan) => (plan.target === null ? [] : [plan.target]))
  const { groups, total } = exposure(p.open, p.prices, by)
  const [pinned, setPinned] = useState<string | null>(null)
  const selected = hover ?? groups.findIndex((g) => g.label === pinned)
  const active = groups[selected]
  return (
    <section className="panel allocation" aria-labelledby="allocation-title">
      <div className="panel-top">
        <h2 className="panel-title" id="allocation-title">
          Allocation
        </h2>
        <label className="select-compact">
          {by}
          <ChevronDown size={14} />
          <select
            aria-label="Group exposure by"
            value={by}
            onChange={(e) => {
              setBy(e.target.value as GroupBy)
              setHover(null)
              setPinned(null)
            }}
          >
            <option>Symbol</option>
            <option>Strategy</option>
            <option>Side</option>
          </select>
        </label>
      </div>
      {!groups.length ? (
        <EmptyState
          icon={<Layers />}
          title="No exposure yet"
          text="Open positions appear here by symbol, strategy or side."
        />
      ) : (
        <>
          <div className="allocation-body">
            <div className="donut">
              <svg viewBox="0 0 120 120" width="100%" aria-hidden>
                {groups.map(({ ratio, label }, i) => {
                  const start = groups
                    .slice(0, i)
                    .reduce((sum, group) => sum + group.ratio * 100, 0)
                  const gap = groups.length === 1 ? 0 : Math.min(ratio * 25, 0.95)
                  return (
                    <circle
                      key={label + i}
                      cx="60"
                      cy="60"
                      r="51"
                      pathLength={100}
                      fill="none"
                      stroke={colors[i]}
                      strokeWidth={selected === i ? 14 : 11}
                      strokeDasharray={`${ratio * 100 - gap} ${100 - ratio * 100 + gap}`}
                      strokeDashoffset={-start}
                      transform="rotate(-90 60 60)"
                      opacity={active && selected !== i ? 0.4 : 1}
                      onPointerEnter={() => setHover(i)}
                      onPointerLeave={() => setHover(null)}
                    />
                  )
                })}
              </svg>
              <div>
                <small>{active?.label ?? 'Exposure'}</small>
                <strong>{amounts.money(active?.value ?? total, 'USD')}</strong>
              </div>
            </div>
            <ul>
              {groups.map((g, i) => (
                <li key={g.label + i}>
                  <button
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHover(i)
                    }}
                    onPointerLeave={() => setHover(null)}
                    onClick={() => setPinned(pinned === g.label ? null : g.label)}
                    onFocus={(e) => {
                      if (e.target.matches(':focus-visible')) setHover(i)
                    }}
                    onBlur={() => setHover(null)}
                    aria-pressed={pinned === g.label}
                  >
                    <i style={{ backgroundColor: colors[i] }} />
                    <span className="truncate">{g.label}</span>
                    <strong>{formatRatioPercent(g.ratio)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <p className="allocation-note">
            Gross position value · USD
            {p.positions.some((pos) => !p.prices.has(pos.symbol))
              ? ' · Missing prices use cost'
              : ''}
          </p>
          {(stops.length > 0 || targets.length > 0) && (
            <div className="planned-totals">
              <h3>Open trade scenarios</h3>
              {[stops, targets].map((results, i) => {
                const net = results.reduce((sum, value) => sum + value, 0)
                return (
                  <div key={i}>
                    <span>
                      {i ? 'At targets' : 'At initial stops'} · {results.length}/{plans.length}
                    </span>
                    <strong className={pnlColor(net)}>
                      {results.length ? amounts.signedMoney(net, 'USD') : '—'}
                    </strong>
                  </div>
                )
              })}
              <p>After fees, for lots with saved levels.</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function PositionRow({ p, row }: { p: Portfolio; row: Position }) {
  const amounts = useAmounts()
  const quote = p.live?.prices.get(row.symbol)
  const value = row.unrealizedPnl
  const details =
    row.lots.length === 1
      ? '/trade/' + row.lots[0].id
      : '/journal?status=open&side=' + row.side + '&symbol=' + encodeURIComponent(row.symbol)
  return (
    <Link to={details} className="positions-row positions-grid">
      <span className="row-symbol">
        <SymbolMark symbol={row.symbol} size={33} />
        <span className="instrument">
          <strong>{row.symbol}</strong>
          <small>
            {row.side === 'long' ? 'Long' : 'Short'}{' '}
            <span className="mobile-qty">· {amounts.quantity(row.quantity)} sh</span>
          </small>
        </span>
      </span>
      <span className="pos-size">{amounts.quantity(row.quantity)}</span>
      <span className="pos-entry">${formatAveragePrice(row.avgEntry)}</span>
      <span className="pos-price">
        {quote ? '$' + formatPrice(quote.price) : '—'}
        {quote && (p.stale(row.symbol) || quote.source === 'manual') && (
          <small className="block text-amber-200">
            {quote.source === 'manual' ? 'Manual' : 'Stale'}
          </small>
        )}
      </span>
      <span className="pos-result">
        {value !== null ? (
          <>
            <strong className={pnlColor(value)}>{amounts.signedMoney(value, 'USD')}</strong>
            <small className={pnlColor(value)}>{formatSignedPercent(row.returnPct!)}</small>
          </>
        ) : (
          <small>Unpriced</small>
        )}
      </span>
      <ChevronRight size={15} className="pos-arrow" />
    </Link>
  )
}

export function PositionTable({ portfolio: p }: { portfolio: Portfolio }) {
  const amounts = useAmounts()
  const [chosen, setTab] = useState<'open' | 'closed' | null>(null)
  const tab = chosen ?? (p.positions.length ? 'open' : 'closed')
  const open = tab === 'open'
  const recent = (p.trades ?? [])
    .filter(isClosed)
    .sort((a, b) => b.exitDate!.localeCompare(a.exitDate!) || b.updatedAt - a.updatedAt)
    .slice(0, 5)
  return (
    <section className="panel overview-positions" aria-label="Trades">
      <div className="panel-top">
        <div className="position-tabs">
          <button className="panel-title" aria-pressed={open} onClick={() => setTab('open')}>
            Open positions <span className="count">{p.positions.length}</span>
          </button>
          <button className="panel-title" aria-pressed={!open} onClick={() => setTab('closed')}>
            Recent exits
          </button>
        </div>
        <Link to={'/journal?status=' + tab} className="text-link" aria-label="View all trades">
          <span>View all</span>
          <ArrowRight size={15} />
        </Link>
      </div>
      {!(open ? p.positions.length : recent.length) ? (
        <EmptyState
          title={open ? 'No open positions' : 'No exits yet'}
          icon={<Layers size={21} />}
          text={
            open
              ? 'Log an entry to track your cost, size and open P&L.'
              : 'Your most recently closed trades will appear here.'
          }
          action={
            <Link className="btn-quiet" to="/trade/new">
              Log trade
            </Link>
          }
        />
      ) : (
        <>
          <div className="positions-labels positions-grid">
            <span>Symbol</span>
            <span className="pos-size">Shares</span>
            <span className="pos-entry">{open ? 'Avg. entry' : 'Entry'}</span>
            <span>{open ? 'Last price' : 'Exit'}</span>
            <span>{open ? 'Open P&L' : 'Net P&L'}</span>
          </div>
          {open
            ? p.positions.slice(0, 6).map((row) => <PositionRow p={p} key={row.key} row={row} />)
            : recent.map((t) => {
                const pnl = tradePnl(t)!
                return (
                  <Link key={t.id} to={'/trade/' + t.id} className="positions-grid positions-row">
                    <span className="row-symbol">
                      <SymbolMark symbol={t.symbol} size={33} />
                      <span className="instrument">
                        <strong>{t.symbol}</strong>
                        <small>{formatDateRange(t.exitDate!)}</small>
                      </span>
                    </span>
                    <span className="pos-size">{amounts.quantity(t.quantity)}</span>
                    <span className="pos-entry">{'$' + formatPrice(t.entryPrice)}</span>
                    <span>{'$' + formatPrice(t.exitPrice)}</span>
                    <span className={`pos-result ${pnlColor(pnl)}`}>
                      <strong>{amounts.signedMoney(pnl, 'USD')}</strong>
                      <small>{formatSignedPercent(returnPct(t)!)}</small>
                    </span>
                    <ChevronRight size={15} className="pos-arrow" />
                  </Link>
                )
              })}
        </>
      )}
    </section>
  )
}
