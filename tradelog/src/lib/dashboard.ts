import type { Trade } from '../db/schema.ts'
import type { Analysis } from './analytics.ts'
import { addDays, daysBetween } from './dates.ts'
import { tradeStats } from './pnl.ts'

export const windows = { '1W': 7, '1M': 30, '3M': 90, '6M': 180, '1Y': 365, All: 0 }
export type WindowKey = keyof typeof windows
export type Point = { date: string; value: number; kind: 'start' | 'close' | 'now'; x: number }

/** The line is closed equity, with today's mark shown as a distinct endpoint.
 * Period changes deliberately exclude unrealized gains from earlier entries. */
export function overviewSeries(data: Analysis, current: number | null, period: WindowKey) {
  const { today, days, known } = data
  const first = windows[period] ? addDays(today, 1 - windows[period]) : data.from
  let initial = data.start
  const selected = []
  for (const day of days.values()) {
    if (day.date < first) initial = day.equity
    else selected.push(day)
  }
  const stats =
    period === 'All'
      ? data.stats
      : tradeStats(data.ranged.filter((t) => t.exitDate && t.exitDate >= first))
  const start = known ? initial : 0
  const points: Point[] = [{ x: 0, date: first, value: start, kind: 'start' }]
  for (const day of selected) {
    points.push({
      date: day.date,
      kind: 'close',
      x: daysBetween(first, day.date) + 1,
      value: known ? day.equity : day.equity - initial,
    })
  }
  const last = points.at(-1)!
  if (today >= last.date) {
    points.push({
      x: Math.max(daysBetween(first, today) + 1, last.x + 0.5),
      date: today,
      kind: 'now',
      value: known && current !== null ? current : last.value,
    })
  }
  return {
    start,
    stats,
    points,
    value: known && current !== null ? current : stats.totalPnl,
    pct: known && start > 0 ? (stats.totalPnl / start) * 100 : null,
  }
}

export type GroupBy = 'Symbol' | 'Strategy' | 'Side'
export function exposure(trades: Trade[], prices: ReadonlyMap<string, number>, by: GroupBy) {
  const grouped = new Map<string, number>()
  for (const trade of trades) {
    if (trade.exitPrice !== null) continue
    const label =
      by === 'Strategy'
        ? trade.strategy || 'Untagged'
        : by === 'Side'
          ? trade.side === 'long'
            ? 'Long'
            : 'Short'
          : trade.symbol
    const value = (prices.get(trade.symbol) ?? trade.entryPrice) * trade.quantity
    grouped.set(label, (grouped.get(label) ?? 0) + value)
  }
  const rows = [...grouped]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  const visible =
    rows.length > 6
      ? [
          ...rows.slice(0, 5),
          { label: 'Other', value: rows.slice(5).reduce((sum, r) => sum + r.value, 0) },
        ]
      : rows
  return { total, groups: visible.map((row) => ({ ...row, ratio: total ? row.value / total : 0 })) }
}
