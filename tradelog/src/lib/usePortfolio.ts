import { useMemo } from 'react'
import { useTrades } from '../db/trades.ts'
import { useWatchlist } from '../db/watchlist.ts'
import { useLoadedSettings } from '../db/settings.ts'
import { priceFailure, useLivePrices, usePriceRefresh, usePriceStatus } from '../db/quotes.ts'
import { useNow } from './useNow.ts'
import { useOnline } from './useOnline.ts'
import { isClosed } from './pnl.ts'
import { isStale, MANUAL_REFRESH_AGE } from './prices.ts'
import { groupPositions } from './positions.ts'
import { distinctSorted } from './journal.ts'

export function usePortfolio() {
  const trades = useTrades()
  const watchlist = useWatchlist()
  const settings = useLoadedSettings()
  const online = useOnline()
  const now = useNow(15_000)
  const status = usePriceStatus()
  const open = useMemo(() => (trades ?? []).filter((t) => !isClosed(t)), [trades])
  const symbols = useMemo(
    () => distinctSorted([...open, ...(watchlist ?? [])].map((t) => t.symbol)),
    [open, watchlist],
  )
  const live = useLivePrices(symbols, now)
  const apiKey = settings?.finnhubApiKey ?? ''
  const relayUrl = settings?.priceRelayUrl ?? ''
  const refresh = usePriceRefresh(symbols, { apiKey, relayUrl }, online, status.retryAt)
  const canRefresh = Boolean(online && symbols.length && (apiKey || relayUrl))
  const prices = useMemo(
    () => new Map(Array.from(live?.prices ?? [], ([symbol, price]) => [symbol, price.price])),
    [live],
  )
  const positions = useMemo(() => groupPositions(open, prices), [open, prices])
  function stale(symbol: string) {
    const quote = live?.prices.get(symbol)
    return quote && isStale(quote, priceFailure(quote, symbol, status, online), now)
  }
  return {
    trades,
    open,
    positions,
    watchlist,
    settings,
    live,
    online,
    now,
    prices,
    status,
    symbols,
    stale,
    refresh: () => refresh(MANUAL_REFRESH_AGE),
    canRefresh,
  }
}

export type Portfolio = ReturnType<typeof usePortfolio>
