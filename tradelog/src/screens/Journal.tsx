import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigationType, useSearchParams } from 'react-router-dom'
import { ArrowDownUp, BookOpen, ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react'
import BackupReminder from '../components/BackupReminder.tsx'
import QuickCloseDialog from '../components/QuickCloseDialog.tsx'
import Screen, { EmptyState } from '../components/Screen.tsx'
import TradeRow from '../components/TradeRow.tsx'
import { primaryActionClass, secondaryActionClass } from '../components/styles.ts'
import type { Trade } from '../db/schema.ts'
import { useDemo } from '../db/demo.ts'
import { useAmounts } from '../lib/amounts.ts'
import { distinctSorted, journalScroll, searchTrades } from '../lib/journal.ts'
import { isClosed, tradeStats } from '../lib/pnl.ts'
import { usePortfolio } from '../lib/usePortfolio.ts'
import './journal.css'

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  const all = value && !options.includes(value) ? [value, ...options] : options
  return (
    <label className="select-compact" data-on={Boolean(value)}>
      <span className="truncate">{value || label}</span>
      <ChevronDown size={14} />
      <select
        aria-label={`Filter by ${label.toLowerCase()}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Any {label.toLowerCase()}</option>
        {all.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
}

function useJournalScroll(ready: boolean) {
  const anchor = useRef<HTMLDivElement>(null)
  const navigationType = useNavigationType()
  const restored = useRef(false)
  useEffect(() => {
    const main = anchor.current?.closest('main')
    if (!main) return
    const save = () => (journalScroll.top = main.scrollTop)
    main.addEventListener('scroll', save, { passive: true })
    return () => main.removeEventListener('scroll', save)
  }, [])
  useEffect(() => {
    if (!ready || restored.current) return
    restored.current = true
    const main = anchor.current?.closest('main')
    if (main && navigationType === 'POP') main.scrollTop = journalScroll.top
  }, [ready, navigationType])
  return anchor
}

export default function Journal() {
  const p = usePortfolio()
  const { trades } = p
  const amounts = useAmounts()
  const demo = useDemo()
  const [params, setParams] = useSearchParams()
  const [closing, setClosing] = useState<Trade | null>(null)
  const anchor = useJournalScroll(trades !== undefined)
  const [filters, setFilters] = useState(false)
  const [limit, setLimit] = useState(() => Math.max(50, Math.ceil(journalScroll.top / 60) + 25))
  const value = (name: string) => params.get(name) ?? ''
  const query = value('q')
  const status = value('status')
  const sort = value('sort')
  const options = useMemo(
    () => ({
      symbol: distinctSorted((trades ?? []).map((t) => t.symbol)),
      strategy: distinctSorted((trades ?? []).map((t) => t.strategy)),
      tag: distinctSorted((trades ?? []).flatMap((t) => t.tags)),
      side: ['long', 'short'],
    }),
    [trades],
  )
  const keys = Object.keys(options) as (keyof typeof options)[]
  const active = keys.filter((k) => value(k)).length + Number(!!value('exit'))
  const shown = useMemo(
    () => searchTrades(trades ?? [], params, p.prices),
    [trades, params, p.prices],
  )
  const stats = useMemo(() => tradeStats(shown), [shown])
  const openCount = p.open.length
  function setFilter(name: string, val: string) {
    const next = new URLSearchParams(params)
    if (name === 'status') next.delete('exit')
    if (val) next.set(name, val)
    else next.delete(name)
    setLimit(50)
    setParams(next, { replace: true })
  }
  const clear = () => {
    setParams({}, { replace: true })
    setLimit(50)
  }
  return (
    <Screen
      title="Journal"
      action={
        trades?.length ? (
          <div className="journal-summary">
            <span>
              {shown.length} {shown.length === 1 ? 'trade' : 'trades'}
            </span>
            {stats.closedCount > 0 && (
              <span>
                Realized{' '}
                <b className={stats.totalPnl < 0 ? 'text-loss' : 'text-gain'}>
                  {amounts.signedMoney(stats.totalPnl, 'USD')}
                </b>
              </span>
            )}
          </div>
        ) : null
      }
    >
      <div ref={anchor} />
      {!demo && <BackupReminder />}
      {!trades ? null : !trades.length ? (
        <EmptyState
          icon={<BookOpen size={22} />}
          title="Your journal is ready"
          text="Log a position, or add a completed trade with its entry and exit."
          action={
            <>
              <Link to="/trade/new" className={primaryActionClass}>
                Log a trade
              </Link>
              <Link to="/settings?focus=backup" className={secondaryActionClass}>
                Restore a backup
              </Link>
            </>
          }
        />
      ) : (
        <div className="panel journal-panel">
          <div className="journal-toolbar">
            <div className="journal-tabs">
              {[
                ['', 'All trades', trades.length],
                ['open', 'Open', openCount],
                ['closed', 'Closed', trades.length - openCount],
              ].map(([k, name, count]) => (
                <button
                  key={k}
                  aria-pressed={status === k}
                  onClick={() => setFilter('status', String(k))}
                >
                  {name} <span>{count}</span>
                </button>
              ))}
            </div>
            <div className="journal-tools">
              <label className="journal-search">
                <Search size={16} />
                <input
                  aria-label="Search journal"
                  placeholder="Search journal…"
                  value={query}
                  onChange={(e) => setFilter('q', e.target.value)}
                />
                {query && (
                  <button aria-label="Clear search" onClick={() => setFilter('q', '')}>
                    <X size={14} />
                  </button>
                )}
              </label>
              <button
                className="btn-quiet"
                aria-expanded={filters}
                aria-label="Filters"
                data-on={active > 0}
                onClick={() => setFilters(!filters)}
              >
                <SlidersHorizontal size={15} />
                <span>Filters</span>
                {active || ''}
              </button>
              <label className="select-compact" data-on={!!sort}>
                <ArrowDownUp size={15} />
                <span>
                  {{
                    exit: 'Exit date',
                    profit: 'Highest P&L',
                    loss: 'Lowest P&L',
                    oldest: 'Oldest',
                  }[sort] ?? 'Newest'}
                </span>
                <select
                  aria-label="Sort trades"
                  value={sort}
                  onChange={(e) => setFilter('sort', e.target.value)}
                >
                  <option value="">Newest entry</option>
                  <option value="oldest">Oldest entry</option>
                  <option value="exit">Most recent exit</option>
                  <option value="profit">Highest P&amp;L</option>
                  <option value="loss">Lowest P&amp;L</option>
                </select>
              </label>
            </div>
          </div>
          {value('exit') && (
            <div className="journal-filters">
              <button className="select-compact" data-on onClick={() => setFilter('exit', '')}>
                Exited {value('exit')} <X size={14} />
              </button>
            </div>
          )}
          {filters && (
            <div className="journal-filters">
              {keys.map((k) => (
                <FilterSelect
                  key={k}
                  label={k[0].toUpperCase() + k.slice(1)}
                  value={value(k)}
                  options={options[k]}
                  onChange={(v) => setFilter(k, v)}
                />
              ))}
              <button className="text-link" onClick={clear}>
                Clear all
              </button>
            </div>
          )}
          {!filters && keys.some((k) => value(k)) && (
            <div className="journal-filters">
              {keys
                .filter((k) => value(k))
                .map((k) => (
                  <button
                    key={k}
                    className="select-compact"
                    data-on
                    onClick={() => setFilter(k, '')}
                  >
                    {value(k)} <X size={14} />
                  </button>
                ))}
              <button className="text-link" onClick={clear}>
                Clear all
              </button>
            </div>
          )}
          {!shown.length ? (
            <EmptyState
              icon={<Search />}
              title="No matching trades"
              text="Try another symbol, setup, tag or note."
              action={
                <button className="btn-quiet" onClick={clear}>
                  Clear search and filters
                </button>
              }
            />
          ) : (
            <>
              <div className="trade-labels" aria-hidden>
                <div className="trade-columns">
                  <span>Symbol</span>
                  <span>Status</span>
                  <span>Strategy</span>
                  <span>Entry date</span>
                  <span>Shares</span>
                  <span>Entry</span>
                  <span>Exit / Last</span>
                  <span>P&amp;L</span>
                </div>
                <span />
              </div>
              <ul>
                {shown.slice(0, limit).map((t) => (
                  <TradeRow
                    key={t.id}
                    trade={t}
                    live={p.live?.prices.get(t.symbol)}
                    liveStale={Boolean(p.stale(t.symbol))}
                    onQuickClose={demo || isClosed(t) ? undefined : setClosing}
                  />
                ))}
              </ul>
              {limit < shown.length && (
                <div className="list-more">
                  <button className="btn-quiet" onClick={() => setLimit((n) => n + 50)}>
                    Show more <ChevronDown size={15} />
                  </button>
                  <small>
                    {limit} of {shown.length}
                  </small>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <QuickCloseDialog trade={closing} currency="USD" onClose={() => setClosing(null)} />
    </Screen>
  )
}
