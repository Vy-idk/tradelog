import 'fake-indexeddb/auto'
import { afterEach, expect, it } from 'vitest'
import { backupReminderDue, createBackup } from '../lib/backup.ts'
import { recordBackup, restoreBackup } from './backup.ts'
import { db } from './schema.ts'
import { DEFAULT_SETTINGS, updateCashBalances, updateSettings } from './settings.ts'
import { addWatchSymbol, removeWatchSymbol, updateWatchItem } from './watchlist.ts'

const week = 7 * 86_400_000
const settings = async () => (await db.settings.get('app'))!

afterEach(async () => {
  await Promise.all([db.settings.clear(), db.watchlist.clear(), db.trades.clear()])
})

it('backs up watch-only edits and deletions without prompting for display preferences', async () => {
  await addWatchSymbol('AAA')
  const first = await settings()
  const now = first.backupDirtySince!
  expect(backupReminderDue([], first, now + week)).toBe(true)
  await recordBackup(first.backupRevision, now)
  await updateSettings({ hideAmounts: true, accent: 'sky', statsRange: '30d' })
  expect(backupReminderDue([], await settings(), now + week)).toBe(false)
  await updateWatchItem('AAA', { note: 'Revisit', targetPrice: 10, targetDirection: 'below' })
  expect(backupReminderDue([], await settings(), now + week)).toBe(true)
  await recordBackup((await settings()).backupRevision, now)
  await removeWatchSymbol('AAA')
  expect(backupReminderDue([], await settings(), now + week)).toBe(true)
})

it('keeps unexported account changes dirty while the share sheet is open', async () => {
  await updateSettings({ balanceMode: 'current' })
  const before = await settings()
  const now = Date.now()
  await updateCashBalances(() => [{ id: 'usd', amount: 500, currency: 'USD', label: 'Cash' }])
  await recordBackup(before.backupRevision, now)
  expect(backupReminderDue([], await settings(), now + week)).toBe(true)
  await recordBackup((await settings()).backupRevision, now + 1)
  expect(backupReminderDue([], await settings(), now + week + 1)).toBe(false)
})

it('merges keep cash and require a new backup, replaces reset reminders and keep device preferences', async () => {
  await updateSettings({ startingBalance: 1000, accent: 'gold', finnhubApiKey: 'device-only' })
  const backup = createBackup({
    trades: [],
    watchlist: [{ symbol: 'AAA', addedAt: 1 }],
    settings: { ...DEFAULT_SETTINGS, startingBalance: 500 },
  })
  await restoreBackup(backup, 'merge')
  expect((await settings()).startingBalance).toBe(1000)
  expect((await settings()).backupDirtySince).toBeTypeOf('number')
  await restoreBackup(backup, 'replace')
  expect(await settings()).toMatchObject({
    startingBalance: 500,
    accent: 'gold',
    finnhubApiKey: 'device-only',
    backupDirtySince: null,
  })
})
