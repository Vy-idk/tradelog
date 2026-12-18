import 'fake-indexeddb/auto'
import { afterEach, expect, it } from 'vitest'
import { saveManualPrice, saveQuote } from './quotes.ts'
import { db } from './schema.ts'
import { parseQuote } from '../lib/prices.ts'

afterEach(async () => {
  await db.quotes.clear()
})

it('keeps actual observations in fetch order, drops duplicate prints and caps local history', async () => {
  const quote = (n: number) => parseQuote('AAA', { c: n, t: n }, n)!
  for (let i = 1; i <= 64; i++) await saveQuote(quote(i))
  await saveQuote({ ...quote(64), fetchedAt: 65 })
  await saveQuote(quote(2))
  const last = await db.quotes.get('AAA')
  expect(last?.history).toHaveLength(60)
  expect(last?.history?.[0]).toBe(5)
  expect(last?.price).toBe(64)
})

it('separates manual marks from provider observations and rejects invalid prices', async () => {
  expect(() => saveManualPrice('AAA', NaN)).toThrow('valid price')
  await saveManualPrice('AAA', 10)
  await saveManualPrice('AAA', 12)
  expect(await db.quotes.get('AAA')).toMatchObject({ manual: true, history: [10, 12] })
  await saveQuote(parseQuote('AAA', { c: 13 }, Date.now() + 5)!)
  const latest = await db.quotes.get('AAA')
  expect(latest?.manual).toBeUndefined()
  expect(latest?.history).toEqual([13])
})
