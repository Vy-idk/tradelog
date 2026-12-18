import { useAmounts } from '../lib/amounts.ts'
import { evaluatePlan } from '../lib/plan.ts'
import type { TradeInput } from '../db/schema.ts'
import { formatFactor, formatPrice, formatSignedPercent } from '../lib/format.ts'
import { pnlColor } from './styles.ts'
import { returnPct } from '../lib/pnl.ts'

export default function TradePlan({ trade }: { trade: TradeInput }) {
  const amounts = useAmounts()
  const { cost, stop, target, realized, plannedR, actualR } = evaluatePlan(trade)
  const direction = trade.side === 'long' ? 1 : -1
  const distance =
    stop !== null && target !== null
      ? Math.abs(trade.entryPrice - trade.stopPrice!) /
        Math.abs(trade.targetPrice! - trade.stopPrice!)
      : null
  const multiple = (value: number) => formatFactor(value) + 'R'
  return (
    <div className="trade-plan" aria-live="polite">
      <div>
        <span>Entry value</span>
        <strong>{amounts.money(cost, 'USD')}</strong>
      </div>
      {distance !== null && (
        <div className="plan-range">
          <div
            className="plan-track"
            style={{
              background: `linear-gradient(to right, var(--color-loss) ${100 * distance}%, var(--color-gain) ${100 * distance}%)`,
            }}
          >
            <i style={{ left: distance * 100 + '%' }} />
          </div>
        </div>
      )}
      {stop !== null && (
        <div>
          <span>At stop · {formatPrice(trade.stopPrice!)}</span>
          <strong className={pnlColor(stop)}>{amounts.signedMoney(stop, 'USD')}</strong>
        </div>
      )}
      {target !== null && (
        <div>
          <span>At target · {formatPrice(trade.targetPrice!)}</span>
          <strong className={pnlColor(target)}>{amounts.signedMoney(target, 'USD')}</strong>
        </div>
      )}
      {plannedR !== null && (
        <div>
          <span>Planned reward / risk</span>
          <strong>{multiple(plannedR)}</strong>
        </div>
      )}
      {realized !== null ? (
        <div className="realized">
          <span>Net result</span>
          <strong className={pnlColor(realized)}>
            {amounts.signedMoney(realized, 'USD')}
            <small>
              {formatSignedPercent(returnPct(trade)!)}
              {actualR !== null && ' · ' + multiple(actualR)}
            </small>
          </strong>
        </div>
      ) : (
        <div>
          <span>Break-even price</span>
          <strong>
            {trade.entryPrice + (direction * trade.fees) / trade.quantity > 0
              ? formatPrice(trade.entryPrice + (direction * trade.fees) / trade.quantity)
              : '—'}
          </strong>
        </div>
      )}
      {(stop !== null || target !== null) && (
        <p>Estimates include fees. 1R is the loss at your initial stop.</p>
      )}
    </div>
  )
}
