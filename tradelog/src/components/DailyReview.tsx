import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CalendarDays, ChevronRight, Target, X } from 'lucide-react'
import { useEarnings, useEarningsRefresh } from '../db/earnings.ts'
import { useDemo } from '../db/demo.ts'
import { useAmounts } from '../lib/amounts.ts'
import { today } from '../lib/dates.ts'
import { earningsText } from '../lib/earnings.ts'
import { formatClock, formatDateRange, formatPrice } from '../lib/format.ts'
import { tradeStats } from '../lib/pnl.ts'
import { dailyReview } from '../lib/review.ts'
import type { Portfolio } from '../lib/usePortfolio.ts'
import Modal from './Modal.tsx'
import { SymbolMark } from './SymbolMark.tsx'
import { pnlColor } from './styles.ts'

export default function DailyReview({ p }: { p: Portfolio }) {
  const [open, setOpen] = useState(false)
  const amounts = useAmounts()
  const demo = useDemo()
  const date = today(new Date(p.now))
  const earnings = useEarnings(p.symbols)
  useEarningsRefresh(p.symbols, p.settings?.finnhubApiKey ?? '', p.online)
  const { closedToday, targets, plans, highlighted, upcoming } = dailyReview(
    p.trades ?? [],
    p.watchlist ?? [],
    p.prices,
    earnings,
    date,
  )
  const stats = tradeStats(closedToday)
  const origin = (symbol: string) => {
    const live = p.live?.prices.get(symbol)
    if (!live) return 'No price'
    if (demo) return 'Sample'
    return (
      (live.source === 'manual' ? 'Manual · ' : p.stale(symbol) ? 'Stale · ' : '') +
      formatClock(live.fetchedAt)
    )
  }
  return (
    <>
      <button className="review-trigger" onClick={() => setOpen(true)} title="Daily review">
        <Bell size={17} />
        <span>Daily review</span>
        {highlighted > 0 && (
          <b>
            {highlighted}
            <span className="sr-only"> alerts</span>
          </b>
        )}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Daily review">
        <button
          aria-label="Close review"
          className="icon-btn modal-close"
          onClick={() => setOpen(false)}
        >
          <X size={17} />
        </button>
        <div className="daily-review">
          <p className="review-date">
            {formatDateRange(date)} · {demo ? 'Sample portfolio' : 'My portfolio'} · USD
          </p>
          <div className="review-today">
            <div>
              <span>Realized today</span>
              <strong className={pnlColor(stats.totalPnl)}>
                {amounts.signedMoney(stats.totalPnl, 'USD')}
              </strong>
            </div>
            <div>
              <span>Exits</span>
              <strong>{stats.closedCount}</strong>
            </div>
            <div>
              <span>Wins</span>
              <strong>{stats.wins}</strong>
            </div>
          </div>
          {closedToday.length > 0 && (
            <Link className="text-link" to={'/journal?status=closed&exit=' + date}>
              View today’s exits <ChevronRight size={14} />
            </Link>
          )}
          {targets.length > 0 && (
            <section>
              <h3>Watch targets met</h3>
              {targets.map((w) => (
                <Link
                  className="event-row"
                  key={w.symbol}
                  to={'/watchlist?symbol=' + encodeURIComponent(w.symbol)}
                >
                  <Target size={16} />
                  <div>
                    <b>{w.symbol}</b> · {formatPrice(p.prices.get(w.symbol)!)}
                    <small>{origin(w.symbol)}</small>
                  </div>
                  <ChevronRight size={15} />
                </Link>
              ))}
            </section>
          )}
          {upcoming.length > 0 && (
            <section>
              <h3>Next 14 days</h3>
              {upcoming.map((e) => (
                <Link
                  className="event-row"
                  key={e.symbol}
                  to={'/watchlist?symbol=' + encodeURIComponent(e.symbol)}
                >
                  <CalendarDays size={16} />
                  <div>
                    <b>{e.symbol}</b> · {formatDateRange(e.date)}
                    <small>{earningsText(e.date, e.hour, date)}</small>
                  </div>
                  <ChevronRight size={15} />
                </Link>
              ))}
            </section>
          )}
          {plans.length > 0 && (
            <section>
              <h3>Open trade plans</h3>
              <p>Last saved prices against your initial levels. The white line marks entry.</p>
              {plans.map(({ trade: t, reached, stopped, mark, entry, price }) => (
                <Link key={t.id} to={'/trade/' + t.id} className="plan-review">
                  <div className="plan-symbol">
                    <SymbolMark symbol={t.symbol} size={26} />
                    <b>{t.symbol}</b>
                    <span className={stopped ? 'text-loss' : reached ? 'text-gain' : 'text-muted'}>
                      {stopped ? 'Stop met' : reached ? 'Target met' : t.side}
                    </span>
                    <strong>{price ? formatPrice(price) : '—'}</strong>
                  </div>
                  {entry !== null && (
                    <div
                      className="level-bar"
                      style={{
                        background: `linear-gradient(to right, var(--color-loss) ${entry * 100}%, var(--color-gain) ${entry * 100}%)`,
                      }}
                    >
                      <i style={{ left: entry * 100 + '%' }} />
                      {mark !== null && <b style={{ left: mark * 100 + '%' }} />}
                    </div>
                  )}
                  <div className="level-labels">
                    <span>{t.stopPrice ? formatPrice(t.stopPrice) : '—'}</span>
                    <span>{origin(t.symbol)}</span>
                    <span>{t.targetPrice ? formatPrice(t.targetPrice) : '—'}</span>
                  </div>
                </Link>
              ))}
            </section>
          )}
          {!upcoming.length && !plans.length && !targets.length && (
            <section>
              <h3>Nothing flagged</h3>
              <p>Trade plans, met watch targets and earnings in the next 14 days appear here.</p>
              <Link to="/watchlist" className="text-link mt-2">
                Open watchlist <ChevronRight size={14} />
              </Link>
            </section>
          )}
        </div>
      </Modal>
    </>
  )
}
