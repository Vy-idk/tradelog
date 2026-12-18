import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { db, type TradeInput } from './schema.ts'
import { updateSettings } from './settings.ts'
import { addTrade, closeTrade, deleteTrade, updateTrade } from './trades.ts'

const entry: TradeInput = {
  symbol: 'TEST',
  quantity: 10,
  side: 'long',
  entryPrice: 50,
  entryDate: '2025-01-01',
  exitDate: null,
  exitPrice: null,
  tags: [],
  strategy: '',
  fees: 2,
  notes: '',
}
const exit = { quantity: 6, exitDate: '2025-01-02', exitPrice: 54, fees: 1.2 }

afterEach(async () => {
  await Promise.all([db.trades.clear(), db.settings.clear()])
})

describe('atomic trade changes', () => {
  it('rejects a second close, edit or delete based on an out-of-date lot', async () => {
    await updateSettings({
      balanceMode: 'current',
      cashBalances: [{ id: 'a', amount: 1000, label: '', currency: 'USD' }],
    })
    const id = await addTrade(entry)
    const initial = (await db.trades.get(id))!
    await closeTrade(id, exit, initial.updatedAt)
    await expect(closeTrade(id, exit, initial.updatedAt)).rejects.toThrow('changed')
    await expect(updateTrade(id, entry, initial.updatedAt)).rejects.toThrow('changed')
    await expect(deleteTrade(id, initial.updatedAt)).rejects.toThrow('changed')
    const remaining = (await db.trades.get(id))!
    expect(remaining.quantity).toBe(4)
    expect(await db.trades.count()).toBe(2)
    expect((await db.settings.get('app'))!.cashBalances[0].amount).toBe(822)
    await expect(closeTrade(id, exit, remaining.updatedAt)).rejects.toThrow('shares')
    await updateTrade(
      id,
      { ...entry, quantity: 4, fees: 0.8, notes: 'updated' },
      remaining.updatedAt,
    )
    for (const t of await db.trades.toArray()) await deleteTrade(t.id, t.updatedAt)
    expect((await db.settings.get('app'))!.cashBalances[0].amount).toBe(1000)
  })

  it('serializes simultaneous submissions from the same form revision', async () => {
    const id = await addTrade(entry)
    const { updatedAt } = (await db.trades.get(id))!
    const results = await Promise.allSettled([
      closeTrade(id, { ...exit, quantity: 2 }, updatedAt),
      closeTrade(id, { ...exit, quantity: 2 }, updatedAt),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await db.trades.get(id))!.quantity).toBe(8)
  })
})
