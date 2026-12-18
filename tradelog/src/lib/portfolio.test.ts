import { describe, expect, it } from 'vitest'
import { makeSample } from '../db/demo.ts'
import type { Trade } from '../db/schema.ts'
import { DEFAULT_SETTINGS } from '../db/settings.ts'
import { analyze } from './analytics.ts'
import { createBackup, parseBackup, tradesCsv } from './backup.ts'
import { exposure, overviewSeries } from './dashboard.ts'
import { searchTrades } from './journal.ts'
import { evaluatePlan } from './plan.ts'
import { dailyReview, reviewPlan } from './review.ts'
import { targetState } from './targets.ts'
import { draftFromTrade, validateDraft } from './tradeDraft.ts'

const today = '2025-04-04'
const t: Trade = {
  id: 'abc',
  symbol: 'AAA',
  side: 'long',
  quantity: 10,
  fees: 2,
  entryDate: '2025-04-02',
  entryPrice: 50,
  stopPrice: 48,
  targetPrice: 56,
  exitDate: null,
  exitPrice: null,
  strategy: 'Breakout',
  notes: 'retest',
  tags: ['gap'],
  createdAt: 1,
  updatedAt: 1,
}
const short: Trade = {
  ...t,
  id: 'short',
  symbol: 'BBB',
  side: 'short',
  stopPrice: 52,
  targetPrice: 44,
}
const closed: Trade = { ...t, id: 'done', exitDate: today, exitPrice: 53 }
const early: Trade = {
  ...closed,
  id: 'old',
  entryDate: '2025-02-01',
  exitDate: '2025-02-02',
  exitPrice: 48,
}
const settings = { ...DEFAULT_SETTINGS, startingBalance: 1000 }
const trades = [t, short, closed, early]
const marks = new Map([
  ['AAA', 54],
  ['BBB', 43],
])

describe('plan, target and daily review', () => {
  it('includes fees in long and short risk multiples', () => {
    expect(evaluatePlan(closed)).toMatchObject({
      stop: -22,
      target: 58,
      plannedR: 58 / 22,
      actualR: 28 / 22,
    })
    expect(evaluatePlan(short)).toMatchObject({ stop: -22, target: 58, actualR: null })
    expect(evaluatePlan({ ...closed, stopPrice: undefined }).actualR).toBeNull()
    expect(evaluatePlan({ ...closed, exitPrice: 48 }).actualR).toBe(-1)
  })

  it('validates levels against the direction of the position', () => {
    for (const trade of [t, short]) {
      const draft = draftFromTrade(trade)
      expect(validateDraft(draft).ok).toBe(true)
      expect(validateDraft({ ...draft, stopPrice: draft.entryPrice }).ok).toBe(false)
      expect(validateDraft({ ...draft, targetPrice: draft.stopPrice }).ok).toBe(false)
      expect(validateDraft({ ...draft, stopPrice: '', targetPrice: '' }).ok).toBe(true)
    }
  })

  it('compares both directions without treating missing quotes as a hit', () => {
    expect(reviewPlan(short, 43)).toMatchObject({ reached: true, stopped: false, mark: 1 })
    expect(reviewPlan(t, 47)).toMatchObject({ reached: false, stopped: true, mark: 0 })
    expect(reviewPlan(t)).toMatchObject({ reached: false, stopped: false, mark: null })
    expect(reviewPlan(t, 50)).toMatchObject({ mark: 0.25, entry: 0.25 })
    const item = { symbol: 'AAA', targetPrice: 54, addedAt: 1 }
    expect(targetState(item)).toBeNull()
    expect(targetState({ ...item, targetDirection: 'below' }, 53)?.reached).toBe(true)
    expect(targetState({ ...item, targetDirection: 'above' }, 53)?.near).toBe(true)
    expect(targetState(item, 55)?.reached).toBe(false)
  })

  it('isolates exits today, past or unrelated earnings, and currently met levels', () => {
    const list = [{ symbol: 'AAA', addedAt: 1, targetPrice: 53, targetDirection: 'above' as const }]
    const earnings = new Map(
      ['AAA', 'BBB', 'OTHER'].map((symbol, i) => [
        symbol,
        { symbol, date: i ? '2025-04-18' : '2025-04-01', hour: 'bmo' as const, fetchedAt: 1 },
      ]),
    )
    const report = dailyReview(trades, list, marks, earnings, today)
    expect(report.closedToday).toEqual([closed])
    expect(report.upcoming.map((e) => e.symbol)).toEqual(['BBB'])
    expect(report.highlighted).toBe(2)
    expect(report.plans[0].trade).toBe(short)
    const backup = createBackup({ trades, watchlist: list, settings })
    expect(parseBackup(JSON.stringify(backup))).toEqual({ ok: true, backup })
    expect(tradesCsv(trades)).toContain('Initial stop,Planned target')
    expect(parseBackup(JSON.stringify({ ...backup, trades: [{ ...t, stopPrice: 51 }] })).ok).toBe(
      false,
    )
  })
})

describe('portfolio views', () => {
  it('carries earlier realized gains into a range without counting them twice', () => {
    const data = analyze(trades, settings, null, today)
    const series = overviewSeries(data, 1052, '1W')
    expect(series.stats.totalPnl).toBe(28)
    expect(series.points.map((p) => p.value)).toEqual([978, 1006, 1052])
    expect(series.pct).toBeCloseTo((28 / 978) * 100)
    expect(overviewSeries(data, 1052, 'All').stats.totalPnl).toBe(6)
  })

  it('labels unknown balances as realized results and avoids a fabricated return', () => {
    const data = analyze(trades, DEFAULT_SETTINGS, null, today)
    const series = overviewSeries(data, 100000, '1M')
    expect(series.pct).toBeNull()
    expect(series.value).toBe(28)
    expect(series.points.map((p) => p.value)).toEqual([0, 28, 28])
  })

  it('groups gross exposure without netting shorts or counting exits', () => {
    expect(exposure(trades, marks, 'Side')).toMatchObject({
      total: 970,
      groups: [
        { label: 'Long', value: 540 },
        { label: 'Short', value: 430 },
      ],
    })
    expect(exposure(trades, new Map(), 'Strategy').total).toBe(1000)
  })

  it('searches notes and status, sorts missing marks last, and supports an exact exit day', () => {
    const query = (q: string) =>
      searchTrades(trades, new URLSearchParams(q), new Map([['AAA', 54]]))
    expect(query('status=open&q=Retest&side=short')).toEqual([short])
    expect(query('sort=profit')).toEqual([t, closed, early, short])
    expect(query('sort=loss')).toEqual([early, closed, t, short])
    expect(query('status=closed&exit=' + today)).toEqual([closed])
    expect(trades[0]).toBe(t)
  })

  it('keeps sample trades internally valid on different days and out of future dates', () => {
    for (const date of ['2024-02-29', '2025-01-01', '2026-12-19']) {
      const sample = makeSample(date)
      expect(sample.trades.every((t) => validateDraft(draftFromTrade(t), date).ok)).toBe(true)
      expect([...sample.quotes.values()].every((q) => q.history?.at(-1) === q.price)).toBe(true)
    }
  })
})
