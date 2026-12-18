import { Link } from 'react-router-dom'
import { ArrowLeft, FlaskConical, Plus } from 'lucide-react'
import type { Trade } from '../db/schema.ts'
import { useAmounts } from '../lib/amounts.ts'
import { formatDateRange, formatPrice } from '../lib/format.ts'
import { useGoBack } from '../lib/useGoBack.ts'
import { SymbolMark, companyName } from '../components/SymbolMark.tsx'
import TradePlan from '../components/TradePlan.tsx'

export default function SampleTrade({ trade }: { trade: Trade }) {
  const back = useGoBack()
  const amounts = useAmounts()
  return (
    <main className="h-full overflow-auto overscroll-contain pt-[env(safe-area-inset-top)]">
      <div className="sample-trade">
        <button onClick={back} className="text-link mb-4">
          <ArrowLeft size={16} /> Back
        </button>
        <div className="panel">
          <div className="instrument-head mb-6">
            <SymbolMark symbol={trade.symbol} size={46} />
            <div className="instrument">
              <h1 className="text-xl font-semibold">{trade.symbol}</h1>
              <small>{companyName(trade.symbol)}</small>
            </div>
            <span className="flex items-center gap-2 text-xs text-muted">
              <FlaskConical size={13} /> Sample trade
            </span>
          </div>
          <div className="sample-facts">
            <div>
              <span>{trade.side === 'long' ? 'Long' : 'Short'}</span>
              <strong>{amounts.quantity(trade.quantity)} shares</strong>
            </div>
            <div>
              <span>{formatDateRange(trade.entryDate)}</span>
              <strong>Entry {formatPrice(trade.entryPrice)}</strong>
            </div>
            <div>
              <span>{trade.exitDate ? formatDateRange(trade.exitDate) : 'Status'}</span>
              <strong>{trade.exitPrice ? 'Exit ' + formatPrice(trade.exitPrice) : 'Open'}</strong>
            </div>
          </div>
          <TradePlan trade={trade} />
          <h2 className="font-medium mt-6 mb-1">{trade.strategy}</h2>
          <p className="text-sm text-muted">{trade.notes}</p>
          <div className="flex gap-2 mt-3">
            {trade.tags.map((tag) => (
              <span className="rounded-md bg-raised px-2 py-1 text-xs" key={tag}>
                {tag}
              </span>
            ))}
          </div>
          <Link to={'/trade/new?symbol=' + trade.symbol} className="btn-primary mt-6">
            <Plus size={16} /> Log {trade.symbol} in my journal
          </Link>
        </div>
      </div>
    </main>
  )
}
