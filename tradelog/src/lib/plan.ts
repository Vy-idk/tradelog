import type { TradeInput } from '../db/schema.ts'
import { tradePnl } from './pnl.ts'

/** Scenarios at the user's own prices. The denominator includes round-trip fees. */
export function evaluatePlan(trade: TradeInput) {
  const { stopPrice, targetPrice, quantity, entryPrice } = trade
  const stop = stopPrice ? tradePnl({ ...trade, exitPrice: stopPrice }) : null
  const target = targetPrice ? tradePnl({ ...trade, exitPrice: targetPrice }) : null
  const risk = stop !== null && stop < 0 ? -stop : null
  const realized = tradePnl(trade)
  return {
    cost: quantity * entryPrice,
    stop,
    target,
    realized,
    plannedR: risk && target !== null ? target / risk : null,
    actualR: risk && realized !== null ? realized / risk : null,
  }
}
