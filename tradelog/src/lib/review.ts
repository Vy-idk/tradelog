import type { EarningsRow, Trade, WatchItem } from '../db/schema.ts'
import { daysBetween } from './dates.ts'
import { upcomingEarnings } from './earnings.ts'
import { isClosed } from './pnl.ts'
import { targetState } from './targets.ts'

/** No price crossing is inferred between observations. This only tests the last mark. */
export function reviewPlan(trade: Trade, price?: number) {
  const { stopPrice, targetPrice, entryPrice } = trade
  const direction = trade.side === 'long' ? 1 : -1
  const stopped =
    price !== undefined && stopPrice !== undefined && (price - stopPrice) * direction <= 0
  const reached =
    price !== undefined && targetPrice !== undefined && (price - targetPrice) * direction >= 0
  const range = stopPrice !== undefined && targetPrice !== undefined ? targetPrice - stopPrice : 0
  const position = (value: number) => Math.min(1, Math.max(0, (value - stopPrice!) / range))
  return {
    trade,
    price,
    stopped,
    reached,
    entry: range ? position(entryPrice) : null,
    mark: range && price !== undefined ? position(price) : null,
  }
}

export function dailyReview(
  trades: Trade[],
  watchlist: WatchItem[],
  prices: ReadonlyMap<string, number>,
  earnings: ReadonlyMap<string, EarningsRow> | undefined,
  today: string,
) {
  const open = trades.filter((t) => !isClosed(t))
  const plans = open
    .filter((t) => t.targetPrice || t.stopPrice)
    .map((t) => reviewPlan(t, prices.get(t.symbol)))
  const targets = watchlist.filter((w) => targetState(w, prices.get(w.symbol))?.reached)
  const upcoming = [...new Set([...open, ...watchlist].map((t) => t.symbol))]
    .flatMap((symbol) => {
      const row = earnings?.get(symbol)
      const date = upcomingEarnings(row, today)
      return date && daysBetween(today, date) <= 14 ? [{ symbol, date, hour: row!.hour }] : []
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const highlighted = plans.filter((plan) => plan.stopped || plan.reached).length + targets.length
  return {
    plans: plans.sort((a, b) => Number(b.reached || b.stopped) - Number(a.reached || a.stopped)),
    targets,
    upcoming,
    highlighted,
    closedToday: trades.filter((t) => t.exitDate === today && isClosed(t)),
  }
}
