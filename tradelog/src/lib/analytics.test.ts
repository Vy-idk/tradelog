import { describe, expect, it } from 'vitest'
import type { Trade } from '../db/schema.ts'
import { DEFAULT_SETTINGS } from '../db/settings.ts'
import { analyze, calendarMonth, curveRows } from './analytics.ts'
import type { FxRates } from './fx.ts'

const today = '2024-03-01'
const settings = { ...DEFAULT_SETTINGS, startingBalance: 1_000 }
const fx: FxRates = { base: 'USD', date: today, fetchedAt: 0, rates: { USD: 1, JPY: 130 } }

function close(id: string, exitDate: string, pnl: number, quantity = 1): Trade {
  return {
    id,
    side: 'long',
    symbol: id,
    strategy: '',
    tags: [],
    notes: '',
    quantity,
    entryPrice: 100,
    entryDate: '2024-01-01',
    exitDate,
    exitPrice: 100 + pnl,
    fees: 0,
    createdAt: 0,
    updatedAt: 0,
  }
}

describe('analytics', () => {
  const trades = [
    close('early', '2024-01-31', 50),
    close('exit', '2024-02-29', -10),
    close('split', '2024-02-29', 5),
    close('gain', '2024-02-01', 15),
    { ...close('open', today, 10), exitPrice: null, exitDate: null },
  ]
  const result = analyze(trades, { ...settings, statsRange: '30d' }, null, today)

  it('counts partial exits on the same day once each, preserving the prior equity', () => {
    expect(result.start).toBe(1050)
    expect(result.stats).toMatchObject({ totalPnl: 10, closedCount: 3, openCount: 1 })
    expect(result.days.size).toBe(2)
    const feb29 = result.days.get('2024-02-29')!
    expect(feb29.trades.map((t) => t.tradeId)).toEqual(['exit', 'split'])
    expect(feb29).toMatchObject({ pnl: -5, equity: 1060, drawdown: -5 })
    expect(result.drawdown.amount).toBe(-5)
  })

  it('shows a Monday-first leap month, with empty days distinct from flat outcomes', () => {
    const grid = calendarMonth('2024-02', result.days)
    expect(grid.offset).toBe(3)
    expect(grid.dates).toHaveLength(29)
    expect(grid.active).toHaveLength(2)
    expect(grid.dates[1].day).toBeUndefined()
    expect(grid.dates.at(-1)?.day?.pnl).toBe(-5)
    expect(calendarMonth('2024-03', result.days).active).toEqual([])
    const flat = analyze([close('flat', today, 0)], settings, null, today)
    expect(calendarMonth('2024-03', flat.days).active[0].pnl).toBe(0)
  })

  it('keeps classification in dollars when the display currency changes', () => {
    const fractional = [close('scratch', today, 1, 0.001), close('loss', today, -1, 1)]
    const dollars = analyze(fractional, settings, fx, today)
    const yen = analyze(fractional, { ...settings, currency: 'JPY' }, fx, today)
    expect(yen.stats).toMatchObject({ wins: 0, losses: 1, breakeven: 1, profitFactor: 0 })
    expect(yen.stats).toEqual(dollars.stats)
    expect(yen.runs).toEqual(dollars.runs)
    expect(yen.holding).toEqual(dollars.holding)
    expect(curveRows(yen, 'pnl').at(-1)!.value).toBeCloseTo(-0.999 * 130)
  })

  it('keeps the USD balance when only the display rate is missing', () => {
    const report = analyze(trades, { ...settings, currency: 'JPY' }, null, today)
    expect(report).toMatchObject({
      currency: 'USD',
      rate: 1,
      missing: 'JPY',
      known: true,
      start: 1000,
    })
  })

  it('suppresses percentage drawdown when equity cannot be reconstructed', () => {
    for (const config of [DEFAULT_SETTINGS, { ...settings, startingBalanceCurrency: 'JPY' }]) {
      const report = analyze(trades, config, null, today)
      expect(report.known).toBe(false)
      expect(report.drawdown.amount).toBe(-5)
      expect(report.drawdown.pct).toBeNull()
    }
  })

  it('keeps the live balance separate from net profit and drawdown', () => {
    expect(curveRows(result, 'drawdown', 500).map((r) => r.value)).toEqual([0, 0, -5])
    expect(curveRows(result, 'pnl', 500).map((r) => r.value)).toEqual([0, 15, 10])
    const equity = curveRows(result, 'equity', 500)
    expect(equity.map((r) => r.value)).toEqual([1050, 1065, 1060, 500])
    expect(equity.at(-1)).toMatchObject({ date: today, kind: 'live', elapsed: 30 })
  })

  it('tracks recovery from the deepest trough until a close regains the peak', () => {
    const recovering = [
      close('peak', '2024-02-01', 30),
      close('trough', '2024-02-02', -20),
      close('bounce', '2024-02-03', 19),
    ]
    expect(analyze(recovering, settings, null, today).recoveryDays).toBeNull()
    const recovered = [...recovering, close('even', '2024-02-07', 1)]
    expect(analyze(recovered, settings, null, today).recoveryDays).toBe(5)
  })

  it('separates the current price from same-day closes and avoids backdating imported exits', () => {
    const report = analyze([close('closed', today, 10)], settings, null, today)
    const equity = curveRows(report, 'equity', 1000)
    expect(equity.map((p) => p.elapsed)).toEqual([0, 1, 1.5])
    const future = analyze([close('closed', '2024-03-02', 10)], settings, null, today)
    expect(curveRows(future, 'equity', 1000).at(-1)?.kind).toBe('close')
  })
})
