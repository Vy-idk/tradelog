import { useContext, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDownUp,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Plus,
  RefreshCw,
  Star,
  Target,
  X,
} from 'lucide-react'
import { Workspace } from '../db/demo.ts'
import type { Trade, WatchItem } from '../db/schema.ts'
import { addWatchSymbol, removeWatchSymbol, updateWatchItem } from '../db/watchlist.ts'
import { useEarnings, useEarningsRefresh } from '../db/earnings.ts'
import { priceFailure, type PriceStatus } from '../db/quotes.ts'
import { usePortfolio, type Portfolio } from '../lib/usePortfolio.ts'
import { today } from '../lib/dates.ts'
import { useAmounts } from '../lib/amounts.ts'
import {
  formatAveragePrice,
  formatClock,
  formatDateRange,
  formatPrice,
  formatSignedPercent,
  formatSignedPrice,
} from '../lib/format.ts'
import { priceSessionLong, sessionAt } from '../lib/market.ts'
import type { ExtendedError } from '../lib/extended.ts'
import { unrealizedPnl } from '../lib/pnl.ts'
import { earningsDetail } from '../lib/earnings.ts'
import { parseNumber } from '../lib/tradeDraft.ts'
import { targetState } from '../lib/targets.ts'
import { quoteErrorLong } from '../lib/prices.ts'
import { EarningsNote } from '../components/Earnings.tsx'
import Modal from '../components/Modal.tsx'
import Field from '../components/Field.tsx'
import PriceEditor from '../components/PriceEditor.tsx'
import QuickCloseDialog from '../components/QuickCloseDialog.tsx'
import PullToRefresh from '../components/PullToRefresh.tsx'
import Screen, { EmptyState } from '../components/Screen.tsx'
import { Sparkline } from '../components/Sparkline.tsx'
import { SymbolMark, companyName } from '../components/SymbolMark.tsx'
import { chipClass, inputClass, pnlColor } from '../components/styles.ts'
import './watchlist.css'

function Notice({ tone, children }: { tone: 'warn' | 'error' | 'info'; children: ReactNode }) {
  const styles = {
    warn: 'border-amber-400/30 bg-amber-400/10',
    error: 'border-loss/40 bg-loss/10',
    info: 'border-border bg-surface',
  }
  return (
    <div
      role={tone === 'info' ? 'status' : 'alert'}
      className={`mb-4 rounded-xl border p-3 ${styles[tone]}`}
    >
      {children}
    </div>
  )
}

/** What's going on with prices: missing key, offline, rate limited, or when they last updated. */
function PriceBanner({
  apiKey,
  online,
  status,
  newest,
  hasSymbols,
  now,
}: {
  apiKey: string
  online: boolean
  status: PriceStatus
  newest: number | null
  hasSymbols: boolean
  now: number
}) {
  const shownFrom = newest ? ` Showing prices from ${formatClock(newest)}.` : ''

  if (!apiKey) {
    return (
      <div className="price-setup">
        <span>Enter prices manually or connect Finnhub for automatic quotes.</span>
        <Link className="text-link" to="/settings?focus=api-key">
          Connect Finnhub <ArrowRight size={14} />
        </Link>
      </div>
    )
  }
  if (status.problem === 'invalid-key') {
    return (
      <Notice tone="error">
        <p className="font-medium text-loss">Finnhub rejected your API key</p>
        <p className="mt-0.5 text-sm text-muted">
          Prices can't update until it's fixed.{shownFrom}
        </p>
        <Link
          to="/settings?focus=api-key"
          className="mt-3 inline-block rounded-lg border border-border px-3 py-2 text-sm font-medium"
        >
          Check it in Settings
        </Link>
      </Notice>
    )
  }
  if (!online) {
    return (
      <Notice tone="warn">
        <p className="font-medium text-amber-200">You're offline</p>
        <p className="mt-0.5 text-sm text-muted">
          {newest
            ? `Showing the last known prices, from ${formatClock(newest)}.`
            : 'Prices will load when you reconnect.'}
        </p>
      </Notice>
    )
  }
  if (status.problem === 'rate-limited') {
    const seconds = status.retryAt ? Math.ceil((status.retryAt - now) / 1000) : 0
    return (
      <Notice tone="warn">
        <p className="font-medium text-amber-200">Finnhub's rate limit was reached</p>
        <p className="mt-0.5 text-sm text-muted">
          Retrying {seconds > 1 ? `in about ${seconds} seconds` : 'shortly'}.{shownFrom}
        </p>
      </Notice>
    )
  }
  if (!hasSymbols) return null
  return (
    <p role="status" className="-mt-2 mb-4 text-sm text-muted">
      {status.refreshing
        ? newest
          ? 'Updating prices…'
          : 'Loading prices…'
        : newest
          ? `Updated ${formatClock(newest)} · refreshes every minute`
          : 'No prices yet'}
    </p>
  )
}

const extendedProblemText: Record<Exclude<ExtendedError, 'offline'>, string> = {
  'rate-limited':
    'Yahoo is rate limiting the price relay. Pre-market and after-hours prices will retry shortly.',
  failed:
    "Couldn't reach the price relay, so pre-market and after-hours prices may be missing or old.",
  'bad-relay': "The relay URL in Settings doesn't answer like the TradeLog price relay.",
}

/**
 * Outside regular hours, a note when pre-market and after-hours prices are
 * missing: no relay set up yet, or the relay is having trouble.
 */
function ExtendedNote({
  relayUrl,
  problem,
  now,
}: {
  relayUrl: string
  problem: ExtendedError | null
  now: number
}) {
  if (sessionAt(now) === 'regular') return null
  if (!relayUrl) {
    return (
      <p className="-mt-2 mb-4 text-sm text-muted">
        Showing closing prices.{' '}
        <Link to="/settings?focus=relay" className="text-accent underline underline-offset-2">
          Set up the price relay
        </Link>{' '}
        for pre-market and after-hours prices.
      </p>
    )
  }
  if (!problem || problem === 'offline') return null
  return (
    <p role="alert" className="-mt-2 mb-4 text-sm text-amber-200">
      {extendedProblemText[problem]}
    </p>
  )
}

function AddSymbol({
  p,
  onAdded,
  onCancel,
}: {
  p: Portfolio
  onAdded: (symbol: string) => void
  onCancel: () => void
}) {
  const { demo, switchTo } = useContext(Workspace)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const symbols = [...new Set((p.trades ?? []).map((t) => t.symbol))].filter(
    (s) => !p.watchlist?.some((w) => w.symbol === s),
  )
  const suggestions = demo ? ['AAPL', 'NVDA', 'MSFT', 'TSLA'] : symbols.slice(0, 6)
  async function add(e: FormEvent) {
    e.preventDefault()
    if (adding) return
    setAdding(true)
    try {
      const result = await addWatchSymbol(text)
      if ('error' in result) return setError(result.error)
      switchTo(false)
      onAdded(result.symbol)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setAdding(false)
    }
  }
  return (
    <form onSubmit={add} className="space-y-4">
      {demo && (
        <p className="text-muted text-sm">
          This starts your own watchlist. Sample symbols stay separate.
        </p>
      )}
      <Field id="watch-symbol" label="Symbol to watch" error={error}>
        <input
          autoFocus
          id="watch-symbol"
          value={text}
          onChange={(e) => {
            setText(e.target.value.toUpperCase())
            setError('')
          }}
          autoComplete="off"
          autoCorrect="off"
          maxLength={15}
          className={inputClass}
          placeholder="e.g. NVDA"
        />
      </Field>
      {suggestions.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {suggestions.map((s) => (
            <button type="button" className={chipClass} key={s} onClick={() => setText(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn-quiet" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn-primary" disabled={adding || !text.trim()}>
          Add symbol
        </button>
      </div>
    </form>
  )
}

function TargetEditor({
  item,
  price,
  done,
}: {
  item: WatchItem
  price?: number
  done: () => void
}) {
  const [target, setTarget] = useState(item.targetPrice?.toString() ?? '')
  const [direction, setDirection] = useState(
    item.targetDirection ??
      (price && item.targetPrice && price > item.targetPrice ? 'below' : 'above'),
  )
  const [note, setNote] = useState(item.note ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState(false)
  const [saved, setSaved] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const value = parseNumber(target)
    if (value !== null && !(value > 0 && value <= 1e12))
      return setError('Enter a valid price above zero or leave it blank.')
    setBusy(true)
    try {
      await updateWatchItem(item.symbol, {
        targetPrice: value,
        targetDirection: direction,
        note: note.trim(),
      })
      setError('')
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  async function unwatch() {
    setBusy(true)
    try {
      await removeWatchSymbol(item.symbol)
      done()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="target-editor" onSubmit={save} onChange={() => setSaved(false)}>
      <div className="grid grid-cols-2 gap-3">
        <Field id="watch-direction" label="Alert when">
          <select
            className={inputClass}
            id="watch-direction"
            value={direction}
            onChange={(e) => setDirection(e.target.value === 'above' ? 'above' : 'below')}
          >
            <option value="above">At or above</option>
            <option value="below">At or below</option>
          </select>
        </Field>
        <Field id="watch-target" label="Target price" error={error}>
          <input
            id="watch-target"
            inputMode="decimal"
            className={inputClass}
            autoComplete="off"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Optional"
          />
        </Field>
      </div>
      <p className="text-xs text-muted mt-2">
        Alerts appear in TradeLog when a saved price meets your target.
      </p>
      <Field id="watch-note" label="Note" className="mt-4">
        <input
          id="watch-note"
          className={inputClass}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What are you watching for?"
          autoComplete="off"
          maxLength={160}
        />
      </Field>
      {remove ? (
        <div className="mt-4">
          <p className="text-sm">
            Remove {item.symbol}, its target and note from the watchlist? Your trades stay in the
            journal.
          </p>
          <div className="flex justify-between items-center mt-3">
            <button type="button" className="btn-quiet" onClick={() => setRemove(false)}>
              Cancel
            </button>
            <button type="button" disabled={busy} className="btn-quiet text-loss" onClick={unwatch}>
              Remove symbol
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between mt-4">
          <button type="button" className="text-muted text-sm" onClick={() => setRemove(true)}>
            Remove
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {saved ? 'Saved' : 'Save changes'}
          </button>
        </div>
      )}
    </form>
  )
}

function WatchDetails({
  symbol,
  p,
  item,
  earnings,
  onClose,
  closeTrade,
  watch,
}: {
  symbol: string
  p: Portfolio
  item?: WatchItem
  earnings: ReturnType<typeof useEarnings>
  onClose: () => void
  closeTrade: (trade: Trade) => void
  watch: () => void
}) {
  const { demo } = useContext(Workspace)
  const amounts = useAmounts()
  const quote = p.live?.quotes.get(symbol)
  const price = p.live?.prices.get(symbol)
  const manual = price?.source === 'manual'
  const failure = priceFailure(price, symbol, p.status, p.online)
  const positions = p.positions.filter((t) => t.symbol === symbol)
  const report = earningsDetail(earnings?.get(symbol), today(new Date(p.now)))
  const target = item && targetState(item, price?.price)
  return (
    <div className="watch-details">
      <div className="instrument-head">
        <SymbolMark symbol={symbol} size={42} />
        <div className="instrument">
          <strong>{symbol}</strong>
          <small>{companyName(symbol) || 'USD'}</small>
        </div>
        <Link className="btn-quiet" to={'/trade/new?symbol=' + encodeURIComponent(symbol)}>
          <Plus size={14} /> Log trade
        </Link>
      </div>
      {price && (
        <div className="watch-price">
          <div>
            <strong>{'$' + formatPrice(price.price)}</strong>
            {!manual && (
              <span className={pnlColor(price.changePct)}>
                {formatSignedPrice(price.change)} ({formatSignedPercent(price.changePct)})
              </span>
            )}
          </div>
          <small>
            {demo
              ? 'Sample price'
              : (manual ? 'Manual price' : priceSessionLong[price.session ?? 'live']) +
                ' · ' +
                formatClock(price.time || price.fetchedAt)}
            {p.stale(symbol) && <b className="text-amber-200"> · Stale</b>}
          </small>
          {quote?.history && quote.history.length > 1 && (
            <div className="watch-trace">
              <Sparkline values={quote.history} up={quote.price >= quote.history[0]} />
              <small>
                {demo ? 'Sample movement' : 'Last ' + quote.history.length + ' saved prices'}
              </small>
            </div>
          )}
          {quote && !manual && (
            <dl>
              {[
                ['Open', quote.open],
                ['High', quote.high],
                ['Low', quote.low],
                ['Prev. close', quote.prevClose],
              ].map(([label, amount]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{amount ? formatPrice(Number(amount)) : '—'}</dd>
                </div>
              ))}
            </dl>
          )}
          {price.source === 'yahoo' && quote && (
            <small>
              Regular close {formatPrice(quote.price)} ({formatSignedPercent(quote.changePct)})
            </small>
          )}
        </div>
      )}
      {failure && !manual && <p className="text-amber-200 text-xs">{quoteErrorLong[failure]}</p>}
      {!demo && <PriceEditor symbol={symbol} hasPrice={!!price} />}
      {report && (
        <p className="detail-line">
          <CalendarDays size={15} />
          {report}
        </p>
      )}
      {item?.targetPrice && (
        <p className="detail-line">
          <Target size={15} />
          {target?.reached ? 'Target met' : 'Target'} · {formatPrice(item.targetPrice)}
          {target && !target.reached ? ' (' + formatSignedPercent(target.gap) + ')' : ''}
        </p>
      )}
      {positions.map((pos) => (
        <div key={pos.key} className="watch-lots">
          <div>
            <strong>
              {pos.side === 'long' ? 'Long' : 'Short'} · {amounts.quantity(pos.quantity)} @{' '}
              {formatAveragePrice(pos.avgEntry)}
            </strong>
            {pos.returnPct !== null && (
              <span className={pnlColor(pos.returnPct)}>{formatSignedPercent(pos.returnPct)}</span>
            )}
          </div>
          {pos.lots.map((t) => (
            <div key={t.id}>
              <Link to={'/trade/' + t.id}>
                {formatDateRange(t.entryDate)} · {amounts.quantity(t.quantity)} sh
                {price && (
                  <span className={pnlColor(unrealizedPnl(t, price.price))}>
                    {amounts.signedMoney(unrealizedPnl(t, price.price), 'USD')}
                  </span>
                )}
                <ChevronRight size={14} />
              </Link>
              {!demo && (
                <button type="button" className="trade-close" onClick={() => closeTrade(t)}>
                  Close
                </button>
              )}
            </div>
          ))}
        </div>
      ))}
      {!demo && item ? (
        <TargetEditor item={item} price={price?.price} done={onClose} />
      ) : (
        <>
          {demo && item?.note && <p className="text-muted text-sm">{item.note}</p>}
          <button className="btn-quiet w-full" onClick={watch}>
            <Star size={14} /> {demo ? 'Add to my watchlist' : 'Watch this symbol'}
          </button>
        </>
      )}
    </div>
  )
}

const small = () => window.matchMedia('(max-width: 880px)')
function subscribe(callback: () => void) {
  const media = small()
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

const modes = ['Watching', 'Positions', 'Targets'] as const

export default function Watchlist() {
  const p = usePortfolio()
  const { demo, switchTo } = useContext(Workspace)
  const { settings, positions, watchlist, online, live, now, symbols, status } = p
  const [params, setParams] = useSearchParams()
  const [chosen, setMode] = useState<(typeof modes)[number] | null>(() =>
    params.get('view') === 'positions' ? 'Positions' : null,
  )
  const mode = chosen ?? (!watchlist?.length && positions.length ? 'Positions' : 'Watching')
  const [order, setOrder] = useState('name')
  const [closing, setClosing] = useState<Trade | null>(null)
  const [error, setError] = useState('')
  const mobile = useSyncExternalStore(subscribe, () => small().matches)
  const apiKey = settings?.finnhubApiKey ?? ''
  const earnings = useEarnings(symbols)
  useEarningsRefresh(symbols, apiKey, online)
  const amounts = useAmounts()
  const items = new Map(watchlist?.map((item) => [item.symbol, item]))
  const targets = (watchlist ?? []).filter((w) => w.targetPrice)
  const active = targets.filter((item) => targetState(item, p.prices.get(item.symbol))?.reached)
  const open = [...new Set(positions.map((pos) => pos.symbol))]
  const rows =
    mode === 'Positions'
      ? open
      : mode === 'Targets'
        ? targets.map((w) => w.symbol)
        : [...items.keys()]
  const change = (s: string) => live?.prices.get(s)?.changePct ?? 0
  if (order !== 'name') rows.sort((a, b) => (change(b) - change(a)) * (order === 'up' ? 1 : -1))
  const selected = params.get('symbol') ?? ''
  const symbol = symbols.includes(selected) ? selected : mobile ? '' : rows[0]
  const newest = [...(live?.prices.values() ?? [])].reduce(
    (latest, q) => Math.max(latest, q.fetchedAt),
    0,
  )
  function choose(value: string) {
    setParams(value ? { symbol: value } : {}, { replace: true })
  }
  function added(value: string) {
    setMode('Watching')
    choose(value)
  }
  async function watch(value: string) {
    try {
      const result = await addWatchSymbol(value)
      if ('error' in result) {
        setError(result.error)
        return
      }
      switchTo(false)
      added(value)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const detail = symbol && (
    <WatchDetails
      p={p}
      key={symbol}
      symbol={symbol}
      item={items.get(symbol)}
      onClose={() => choose('')}
      earnings={earnings}
      closeTrade={setClosing}
      watch={() => watch(symbol)}
    />
  )
  const add = () => setParams({ add: '1' }, { replace: true })
  return (
    <>
      <PullToRefresh onRefresh={p.refresh} disabled={!p.canRefresh} />
      <Screen
        title="Watchlist"
        action={
          <>
            {p.canRefresh && (
              <button
                className="icon-btn"
                aria-label="Refresh prices"
                onClick={p.refresh}
                disabled={status.refreshing}
              >
                <RefreshCw size={17} className={status.refreshing ? 'animate-spin' : ''} />
              </button>
            )}
            <button className="btn-quiet watch-add" aria-label="Add symbol" onClick={add}>
              <Plus size={16} /> <span>Add symbol</span>
            </button>
          </>
        }
      >
        {settings && watchlist && p.trades && live && (
          <>
            {!demo && (
              <PriceBanner
                apiKey={apiKey}
                online={online}
                status={status}
                newest={newest || null}
                hasSymbols={!!symbols.length}
                now={now}
              />
            )}
            {apiKey && online && status.problem !== 'invalid-key' && symbols.length > 0 && (
              <ExtendedNote
                relayUrl={settings.priceRelayUrl}
                problem={status.extendedProblem}
                now={now}
              />
            )}
            {error && (
              <p role="alert" className="text-loss mb-3">
                {error}
              </p>
            )}
            <div className="watch-grid">
              <section className="panel watch-table">
                <div className="panel-top">
                  <div className="journal-tabs">
                    {modes.map((name, i) => (
                      <button
                        key={name}
                        aria-pressed={name === mode}
                        onClick={() => {
                          setMode(name)
                          choose('')
                        }}
                      >
                        {name} <span>{[watchlist.length, open.length, targets.length][i]}</span>
                      </button>
                    ))}
                  </div>
                  <label className="select-compact">
                    <ArrowDownUp size={15} />
                    <span>{{ name: 'Default', up: 'Gainers', down: 'Decliners' }[order]}</span>
                    <select
                      aria-label="Sort symbols"
                      value={order}
                      onChange={(e) => setOrder(e.target.value)}
                    >
                      <option value="name">Default</option>
                      <option value="up">Gainers first</option>
                      <option value="down">Decliners first</option>
                    </select>
                  </label>
                </div>
                {active.length > 0 && (
                  <button
                    type="button"
                    className="target-alert"
                    onClick={() => {
                      setMode('Targets')
                      choose(active[0].symbol)
                    }}
                  >
                    <Target size={15} /> Target met at saved prices ·{' '}
                    {active.map((t) => t.symbol).join(', ')}
                    <ChevronRight size={15} />
                  </button>
                )}
                {mode === 'Positions' && positions.length > 0 && (
                  <div className="watch-total">
                    {positions.length} positions ·{' '}
                    {positions.filter((pos) => pos.unrealizedPnl !== null).length} priced
                    <span>
                      Open P&amp;L{' '}
                      {positions.some((pos) => pos.unrealizedPnl !== null)
                        ? amounts.signedMoney(
                            positions.reduce((sum, pos) => sum + (pos.unrealizedPnl ?? 0), 0),
                            'USD',
                          )
                        : '—'}
                    </span>
                  </div>
                )}
                {rows.length ? (
                  rows.map((s) => {
                    const q = live.prices.get(s)
                    const item = items.get(s)
                    const hasManual = q?.source === 'manual'
                    const target = item && targetState(item, q?.price)
                    const pos = positions.filter((lot) => lot.symbol === s)
                    const pnl = pos.reduce((sum, lot) => sum + (lot.unrealizedPnl ?? 0), 0)
                    return (
                      <button
                        key={s}
                        className="watch-row"
                        aria-pressed={symbol === s}
                        onClick={() => choose(s)}
                      >
                        <SymbolMark symbol={s} size={38} />
                        <span className="instrument">
                          <strong>{s}</strong>
                          <small>
                            {mode === 'Positions'
                              ? pos
                                  .map(
                                    (row) =>
                                      row.side + ' · ' + amounts.quantity(row.quantity) + ' sh',
                                  )
                                  .join(', ')
                              : item?.note || companyName(s) || 'USD'}
                          </small>
                          {item?.targetPrice && (
                            <small
                              className={target?.reached ? 'reached' : target?.near ? 'near' : ''}
                            >
                              {target?.reached ? 'Met' : 'Target'} {formatPrice(item.targetPrice)}{' '}
                              {target && !target.reached && formatSignedPercent(target.gap)}
                            </small>
                          )}
                          <EarningsNote row={earnings?.get(s)} today={today(new Date(now))} />
                        </span>
                        <Sparkline
                          values={live.quotes.get(s)?.history}
                          up={!!q && q.changePct >= 0}
                        />
                        <span className="watch-value">
                          <strong>{q ? '$' + formatPrice(q.price) : 'Set price'}</strong>
                          <small data-warning={hasManual || p.stale(s)}>
                            {hasManual
                              ? 'Manual'
                              : p.stale(s)
                                ? 'Stale'
                                : q
                                  ? q.session === 'pre'
                                    ? 'Pre-market'
                                    : q.session === 'post'
                                      ? 'After hours'
                                      : 'USD'
                                  : 'USD'}
                          </small>
                        </span>
                        <span className="watch-move">
                          {q && mode === 'Positions' ? (
                            <b className={pnlColor(pnl)}>{amounts.signedMoney(pnl, 'USD')}</b>
                          ) : q && !hasManual ? (
                            <b className={pnlColor(q.changePct)}>
                              {formatSignedPercent(q.changePct)}
                            </b>
                          ) : (
                            '—'
                          )}
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    )
                  })
                ) : (
                  <EmptyState
                    icon={<Star />}
                    title={
                      mode === 'Positions'
                        ? 'No open positions'
                        : mode === 'Targets'
                          ? 'No targets set'
                          : 'Your watchlist is empty'
                    }
                    text={
                      mode === 'Positions'
                        ? 'Log an open trade to track it here.'
                        : mode === 'Targets'
                          ? 'Select a watched symbol to add a price target.'
                          : 'Follow a stock or fund, with or without a quote provider.'
                    }
                    action={
                      mode === 'Positions' ? (
                        <Link to="/trade/new" className="btn-quiet">
                          Log trade
                        </Link>
                      ) : mode === 'Targets' && items.size ? (
                        <button className="btn-quiet" onClick={() => setMode('Watching')}>
                          View symbols
                        </button>
                      ) : (
                        <button className="btn-quiet" onClick={add}>
                          Add a symbol
                        </button>
                      )
                    }
                  />
                )}
              </section>
              {!mobile &&
                (detail ? (
                  <aside className="panel watch-side">{detail}</aside>
                ) : (
                  <aside className="panel watch-side">
                    <EmptyState
                      icon={<Target />}
                      title="Symbol details"
                      text="Choose a symbol for price history, earnings, notes and open trades."
                    />
                  </aside>
                ))}
            </div>
            {mobile && (
              <Modal open={!!detail} title="Symbol details" onClose={() => choose('')} align="top">
                <button
                  className="icon-btn modal-close"
                  onClick={() => choose('')}
                  aria-label="Close details"
                >
                  <X size={18} />
                </button>
                {detail}
              </Modal>
            )}
          </>
        )}
      </Screen>
      <Modal open={params.has('add')} title="Add symbol" onClose={() => choose('')} align="top">
        <AddSymbol p={p} onAdded={added} onCancel={() => choose('')} />
      </Modal>
      <QuickCloseDialog trade={closing} currency="USD" onClose={() => setClosing(null)} />
    </>
  )
}
