import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { demoSettings, useDemo } from './demo.ts'
import { db, type CashBalance, type Settings } from './schema.ts'

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  finnhubApiKey: '',
  priceRelayUrl: '',
  currency: 'USD',
  balanceMode: 'starting',
  startingBalance: 0,
  startingBalanceCurrency: 'USD',
  cashBalances: [],
  statsCurrency: '',
  statsRange: 'all',
  hideAmounts: false,
  lastBackupAt: null,
  backupReminderSnoozedUntil: null,
}

/** The single settings row merged over defaults, so it's never missing a field. */
export function useSettings(): Settings {
  return useLoadedSettings() ?? DEFAULT_SETTINGS
}

/** Like useSettings, but undefined while loading, so screens don't flash the defaults. */
export function useLoadedSettings(): Settings | undefined {
  const demo = useDemo()
  const row = useLiveQuery(async () => ({ ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) }))
  return useMemo(() => (demo && row ? demoSettings(row) : row), [demo, row])
}

/** Apply in the transaction that edits the journal, watchlist or account. */
export function changedForBackup(settings: Settings): Settings {
  return {
    ...settings,
    backupDirtySince: settings.backupDirtySince ?? Date.now(),
    backupRevision: (settings.backupRevision ?? 0) + 1,
  }
}

export async function markBackupChange() {
  const current = { ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) }
  await db.settings.put(changedForBackup(current))
}

/**
 * Changes the cash balance list as it is stored, not as a screen last saw it,
 * so quick edits to two balances can't overwrite each other.
 */
export async function updateCashBalances(
  change: (balances: CashBalance[]) => CashBalance[],
): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const current = { ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) }
    await db.settings.put(
      changedForBackup({ ...current, cashBalances: change(current.cashBalances) }),
    )
  })
}

/** Saves some settings, creating the row on first use. */
export async function updateSettings(changes: Partial<Omit<Settings, 'id'>>): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const current = await db.settings.get('app')
    const next = { ...DEFAULT_SETTINGS, ...current, ...changes }
    const accountChanged = [
      'currency',
      'startingBalance',
      'startingBalanceCurrency',
      'balanceMode',
      'cashBalances',
    ].some((key) => key in changes)
    await db.settings.put(accountChanged ? changedForBackup(next) : next)
  })
}
