import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react'
import type { Trade } from '../db/schema.ts'
import { useAmounts } from '../lib/amounts.ts'
import type { LivePrice } from '../lib/extended.ts'
import { formatClock, formatDateRange, formatPrice, formatSignedPercent } from '../lib/format.ts'
import { priceSessionShort } from '../lib/market.ts'
import { isClosed, returnPct, tradePnl, unrealizedPnl, unrealizedReturnPct } from '../lib/pnl.ts'
import { SymbolMark } from './SymbolMark.tsx'
import { pnlColor } from './styles.ts'

type Props = {
  trade: Trade
  live?: LivePrice
  liveStale: boolean
  onQuickClose?: (trade: Trade) => void
}

export default function TradeRow({ trade: t, live, liveStale, onQuickClose }: Props) {
  const amounts = useAmounts()
  const closed = isClosed(t)
  const price = t.exitPrice ?? live?.price
  const pnl = closed ? tradePnl(t) : live ? unrealizedPnl(t, live.price) : null
  const pct = closed ? returnPct(t) : live ? unrealizedReturnPct(t, live.price) : null
  const Trend = t.side === 'long' ? ArrowUpRight : ArrowDownRight
  const state = closed
    ? formatDateRange(t.exitDate!)
    : live?.source === 'manual'
      ? 'Manual'
      : liveStale
        ? 'Stale · ' + formatClock(live!.fetchedAt)
        : live?.session
          ? priceSessionShort[live.session]
          : 'Last'
  return (
    <li className="trade-line">
      <Link className="trade-columns" to={'/trade/' + t.id}>
        <div className="row-symbol">
          <SymbolMark symbol={t.symbol} size={35} />
          <div className="instrument">
            <strong>{t.symbol}</strong>
            <small>
              <Trend size={13} className={t.side === 'long' ? 'text-gain' : 'text-loss'} />
              {t.side === 'long' ? 'Long' : 'Short'}
            </small>
          </div>
        </div>
        <div className="trade-state">
          <span className={closed ? '' : 'open'}>
            {closed ? (t.partOf ? 'Partial' : 'Closed') : 'Open'}
          </span>
        </div>
        <div className="trade-setup">
          <span>{t.strategy || '—'}</span>
          {t.tags.length > 0 && <small>{t.tags.join(' · ')}</small>}
        </div>
        <div className="trade-when">{formatDateRange(t.entryDate)}</div>
        <div className="trade-size">{amounts.quantity(t.quantity)}</div>
        <div className="trade-entry">${formatPrice(t.entryPrice)}</div>
        <div className="trade-last">
          {price ? '$' + formatPrice(price) : '—'}
          {price && <small className={!closed && liveStale ? 'text-amber-200' : ''}>{state}</small>}
        </div>
        <div className="trade-mobile">
          {amounts.quantity(t.quantity)} @ {formatPrice(t.entryPrice)}
          {closed
            ? ' → ' + formatPrice(t.exitPrice)
            : live && (liveStale || live.source === 'manual')
              ? ' · ' + state
              : ''}
          {' · '}
          {formatDateRange(t.entryDate, t.exitDate)}
          {t.strategy && ' · ' + t.strategy}
        </div>
        <div className={`trade-outcome ${pnl === null ? 'text-muted' : pnlColor(pnl)}`}>
          <strong>{pnl === null ? '—' : amounts.signedMoney(pnl, 'USD')}</strong>
          {pct !== null && <small>{formatSignedPercent(pct)}</small>}
        </div>
      </Link>
      {onQuickClose ? (
        <button
          type="button"
          onClick={() => onQuickClose(t)}
          className="trade-close"
          aria-label={`Close ${t.symbol} trade`}
        >
          Close
        </button>
      ) : (
        <Link className="trade-view" to={'/trade/' + t.id} aria-label={`View ${t.symbol} trade`}>
          <ChevronRight size={16} />
        </Link>
      )}
    </li>
  )
}
