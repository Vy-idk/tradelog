import { ArrowUpRight, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Trade } from '../db/schema.ts'
import type { Analysis } from '../lib/analytics.ts'
import { formatDateRange, formatRatioPercent, formatSignedPercent } from '../lib/format.ts'
import { returnPct, tradePnl, tradeStats } from '../lib/pnl.ts'
import { useReportAmounts } from '../lib/useReportAmounts.ts'
import Modal from './Modal.tsx'
import { SymbolMark } from './SymbolMark.tsx'
import { pnlColor } from './styles.ts'

type Selection = {
  title: string
  trades: Trade[]
  showDates?: boolean
}

const PAGE = 25

function TradeList({ data, selection }: { data: Analysis; selection: Selection }) {
  const { trades, showDates } = selection
  const { money, signed } = useReportAmounts(data)
  const [limit, setLimit] = useState(PAGE)
  const stats = useMemo(() => tradeStats(trades), [trades])
  return (
    <section aria-label="Closed trades" className="an-trade-list">
      <p className="an-sub">
        Net realized P&amp;L
        {showDates && ` · ${formatDateRange(trades.at(-1)!.exitDate!, trades[0].exitDate)}`}
      </p>
      <strong className={pnlColor(stats.totalPnl)}>{signed(stats.totalPnl)}</strong>
      <p className="an-sub">
        {trades.length} {trades.length === 1 ? 'trade' : 'trades'} ·{' '}
        {formatRatioPercent(stats.winRate!)} win rate · {money(stats.totalFees)} fees
      </p>
      {trades.slice(0, limit).map((trade) => {
        const pnl = tradePnl(trade)!
        const pct = returnPct(trade)
        const subtitle = [
          showDates && formatDateRange(trade.exitDate!),
          trade.side === 'long' ? 'Long' : 'Short',
          trade.partOf && 'Partial close',
          !showDates && trade.strategy,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <Link key={trade.id} to={`/trade/${encodeURIComponent(trade.id)}`}>
            <SymbolMark symbol={trade.symbol} size={31} />
            <span>
              <strong>{trade.symbol}</strong>
              <small>{subtitle}</small>
            </span>
            <span className={pnlColor(pnl)}>
              <strong>{signed(pnl)}</strong>
              {pct !== null && <small>{formatSignedPercent(pct)}</small>}
            </span>
            <ArrowUpRight size={15} />
          </Link>
        )
      })}
      {trades.length > limit && (
        <button type="button" className="an-more" onClick={() => setLimit(limit + PAGE)}>
          Show more trades
        </button>
      )}
    </section>
  )
}

/** Shared detail view for a calendar day or a breakdown in the current report. */
export default function ReportTrades({
  data,
  selection,
  dismiss,
}: {
  data: Analysis
  selection: Selection | null
  dismiss: () => void
}) {
  return (
    <Modal
      open={Boolean(selection?.trades.length)}
      title={selection?.title ?? 'Closed trades'}
      onClose={dismiss}
    >
      <button
        type="button"
        className="icon-btn modal-close"
        aria-label="Close trade details"
        onClick={dismiss}
      >
        <X size={18} />
      </button>
      {selection && <TradeList data={data} selection={selection} />}
    </Modal>
  )
}
