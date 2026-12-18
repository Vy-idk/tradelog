import type { Settings, Trade } from '../db/schema.ts'
import { daysBetween, parseIsoDate } from './dates.ts'
import { accountCurrencies, convert, startingEquity, TRADE_CURRENCY, type FxRates } from './fx.ts'
import {
  BREAKEVEN,
  closedSince,
  equityCurve,
  equitySince,
  holdingDays,
  isClosed,
  maxDrawdown,
  pnlByMonth,
  rangeStart,
  streaks,
  tradeStats,
  type EquityPoint,
} from './pnl.ts'

export type TradingDay = {
  date: string
  trades: EquityPoint[]
  pnl: number
  equity: number
  drawdown: number
}

/** Realized values in USD. Only the final close of a day sets a new high. */
function groupDays(points: EquityPoint[], start: number) {
  const days = new Map<string, TradingDay>()
  for (const p of points) {
    const day = days.get(p.date) ?? { date: p.date, trades: [], pnl: 0, equity: 0, drawdown: 0 }
    day.trades.push(p)
    day.pnl += p.pnl
    day.equity = p.equity
    days.set(p.date, day)
  }
  let peak = start
  for (const day of days.values()) {
    peak = Math.max(peak, day.equity)
    day.drawdown = day.equity - peak
  }
  return days
}

/** Classify wins, losses and break-evens in USD and convert at display time. */
export function analyze(trades: Trade[], settings: Settings, rates: FxRates | null, today: string) {
  const currencies = accountCurrencies(settings)
  const wanted = currencies.includes(settings.statsCurrency)
    ? settings.statsCurrency
    : settings.currency
  const rate = convert(1, TRADE_CURRENCY, wanted, rates)
  const initial = startingEquity(settings, trades, TRADE_CURRENCY, rates)
  const hasBalance =
    settings.balanceMode === 'current'
      ? settings.cashBalances.length > 0
      : settings.startingBalance > 0
  const missing = !initial.ok ? initial.missing : rate === null ? wanted : null
  const from = rangeStart(settings.statsRange, today)
  const ranged = closedSince(trades, from)
  const balance = initial.ok ? initial.value : 0
  const { points, start } = equitySince(equityCurve(trades, balance), balance, from)
  const days = groupDays(points, start)
  const drawdown = maxDrawdown(points, start)
  const trough = drawdown.troughDate
  const recovery =
    trough &&
    Array.from(days.values()).find((day) => day.date > trough && Math.abs(day.drawdown) < BREAKEVEN)
  const known = hasBalance && initial.ok
  return {
    currencies,
    currency: missing ? TRADE_CURRENCY : wanted,
    rate: missing ? 1 : rate!,
    missing,
    known,
    start,
    from: from ?? points[0]?.date ?? today,
    today,
    ranged,
    everClosed: trades.some(isClosed),
    stats: tradeStats(ranged),
    drawdown: known ? drawdown : { ...drawdown, pct: null },
    recoveryDays: trough && recovery ? daysBetween(trough, recovery.date) : null,
    runs: streaks(ranged),
    holding: holdingDays(ranged),
    months: pnlByMonth(ranged),
    days,
    byId: new Map(ranged.map((t) => [t.id, t])),
  }
}

export type Analysis = ReturnType<typeof analyze>

/** Monday-first grid. Only days with a close in the selected range are interactive. */
export function calendarMonth(month: string, days: Analysis['days']) {
  const first = parseIsoDate(`${month}-01`)
  const offset = (first.getDay() + 6) % 7
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const dates = Array.from({ length: count }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`
    return { date, number: i + 1, day: days.get(date) }
  })
  const active = dates.flatMap(({ day }) => (day ? [day] : []))
  return {
    offset,
    dates,
    active,
    max: active.reduce((max, d) => Math.max(max, Math.abs(d.pnl)), 0),
  }
}

export type CurveMode = 'pnl' | 'equity' | 'drawdown'
export type CurveRow = {
  date: string
  /** Calendar days elapsed since the period opened. */
  elapsed: number
  /** Value in display currency. */
  value: number
  kind: 'start' | 'close' | 'live'
}

/** Realized series except for one optional, clearly marked, live equity point. */
export function curveRows(
  { days, rate, start, from, today }: Analysis,
  mode: CurveMode,
  liveEquity?: number,
): CurveRow[] {
  const rows: CurveRow[] = [
    {
      date: from,
      elapsed: 0,
      value: mode === 'equity' ? start * rate : 0,
      kind: 'start',
    },
  ]
  let cumulative = 0
  for (const day of days.values()) {
    cumulative += day.pnl
    const value = mode === 'pnl' ? cumulative : mode === 'drawdown' ? day.drawdown : day.equity
    rows.push({
      date: day.date,
      elapsed: daysBetween(from, day.date) + 1,
      value: value * rate,
      kind: 'close',
    })
  }
  const last = rows.at(-1)!
  if (mode === 'equity' && liveEquity !== undefined && last.date <= today) {
    rows.push({
      date: today,
      elapsed: Math.max(daysBetween(from, today) + 1, last.elapsed + 0.5),
      value: liveEquity * rate,
      kind: 'live',
    })
  }
  return rows
}
