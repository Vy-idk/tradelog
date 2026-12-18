import { createContext, useContext } from 'react'
import type { EarningsRow, Quote, Settings, Trade, WatchItem } from './schema.ts'
import { addDays, parseIsoDate, today } from '../lib/dates.ts'
import { compareNewestFirst } from '../lib/journal.ts'

/** First-run example. No sample rows are ever written to IndexedDB. */
export const Workspace = createContext({
  demo: false,
  switchTo: (_demo: boolean) => {},
})

export const useDemo = () => useContext(Workspace).demo

export function demoSettings(settings: Settings): Settings {
  return {
    ...settings,
    currency: 'USD',
    statsCurrency: '',
    balanceMode: 'starting',
    startingBalance: 100000,
    startingBalanceCurrency: 'USD',
    cashBalances: [],
    priceRelayUrl: '',
    finnhubApiKey: '',
  }
}

const listings = [
  ['AAPL', 228.68, 1.24],
  ['NVDA', 141.97, 3.18],
  ['TSLA', 342.09, -2.41],
  ['MSFT', 425.73, 0.86],
  ['AMZN', 214.52, -0.74],
  ['GOOGL', 178.35, 1.62],
  ['META', 612.45, 2.32],
  ['AMD', 132.14, -1.15],
] as const

const positions = [
  ['NVDA', 80, 128.2, 2],
  ['AAPL', 45, 221.46, 4],
  ['TSLA', 20, 358.7, 6],
  ['MSFT', 32, 404.55, 10],
  ['AMZN', 36, 207.9, 13],
  ['GOOGL', 63, 182.3, 16],
] as const

const setups = [
  ['Breakout', 'High volume', 'Entered on the break of the range. Waited for volume to confirm.'],
  [
    'Pullback',
    'Retest',
    'The first pullback held above the prior high. Sized down into the close.',
  ],
  ['Momentum', 'Trend', 'Strong follow-through after the opening range. Reviewed at the close.'],
  ['Reversal', 'Mean reversion', 'A failed move below support gave me a clear exit level.'],
  ['Earnings', 'Gap', 'Waited for the opening volatility to settle before entering.'],
] as const

function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const cents = (n: number) => Math.round(n * 100) / 100
const businessDay = (date: string) => {
  const weekday = parseIsoDate(date).getDay()
  return addDays(date, weekday === 0 ? -2 : weekday === 6 ? -1 : 0)
}

export function makeSample(day: string) {
  const random = generator(115)
  const trades: Trade[] = []
  const watchlist: WatchItem[] = []
  const quotes = new Map<string, Quote>()
  const earnings = new Map<string, EarningsRow>()
  const anchor = parseIsoDate(day).getTime()

  function trade(
    index: number,
    symbol: string,
    price: number,
    quantity: number,
    entryDate: string,
    exitDate: string | null,
    exitPrice: number | null,
    short = false,
  ) {
    const [strategy, tag, notes] = setups[index % setups.length]
    const time = parseIsoDate(entryDate).getTime() + index * 1000
    trades.push({
      id: `sample-${index}`,
      symbol,
      quantity,
      entryDate,
      entryPrice: price,
      exitDate,
      exitPrice,
      fees: 1.5,
      side: short ? 'short' : 'long',
      strategy,
      tags: [tag],
      notes,
      stopPrice: cents(price * (short ? 1.04 : 0.96)),
      targetPrice: cents(price * (short ? 0.91 : 1.09)),
      createdAt: time,
      updatedAt: exitDate ? parseIsoDate(exitDate).getTime() + index * 1000 : time,
    })
  }

  // A reproducible, fictional journal. The same trades power every calculation.
  for (let i = 0; i < 184; i++) {
    const [symbol, price] = listings[Math.floor(random() * listings.length)]
    const daysAgo = Math.round((183 - i) * 1.38)
    const end = businessDay(addDays(day, -daysAgo))
    const start = businessDay(addDays(end, -Math.floor(random() * 7)))
    const quantity = Math.floor(random() * 52) + 20
    const entry = cents(price * (0.86 + random() * 0.2))
    const short = random() < 0.25
    const win = random() < 0.61 + Math.sin(i / 5.2) * 0.23 - (i >= 74 && i < 85 ? 0.48 : 0)
    const profit = (win ? 1 : -1) * (55 + random() * (win ? 630 : 505))
    trade(
      i,
      symbol,
      entry,
      quantity,
      start,
      end,
      cents(entry + (profit * (short ? -1 : 1)) / quantity),
      short,
    )
  }
  positions.forEach(([symbol, quantity, entry, ago], i) =>
    trade(200 + i, symbol, entry, quantity, businessDay(addDays(day, -ago)), null, null),
  )
  listings.forEach(([symbol, price, changePct], i) => {
    if (i < 6)
      watchlist.push({
        symbol,
        addedAt: anchor - i,
        ...(i === 1 ? { targetPrice: 145, note: 'Review after the next close' } : {}),
        ...(i === 2 ? { targetPrice: 330, note: 'Revisit support' } : {}),
      })
    if (i === 1 || i === 3)
      earnings.set(symbol, {
        symbol,
        date: addDays(day, i === 1 ? 4 : 13),
        hour: i === 1 ? 'amc' : 'bmo',
        fetchedAt: anchor,
      })
    const prevClose = cents(price / (1 + changePct / 100))
    let noise = 0
    const history = Array.from({ length: 44 }, (_, j) => {
      const t = j / 43
      noise = noise * 0.82 + (random() - 0.5) * 0.012
      const wave = Math.sin(t * 10 + i) * 0.006
      return cents(
        prevClose + (price - prevClose) * t + (noise + wave) * price * Math.sin(Math.PI * t) ** 0.4,
      )
    })
    quotes.set(symbol, {
      symbol,
      price,
      prevClose,
      changePct,
      change: cents(price - prevClose),
      open: history[0],
      high: Math.max(...history),
      low: Math.min(...history),
      priceTime: 0,
      fetchedAt: anchor,
      history,
    })
  })
  return { trades: trades.sort(compareNewestFirst), watchlist, quotes, earnings }
}

let sample: ReturnType<typeof makeSample> | undefined
let sampleDay = ''
export function sampleData() {
  const day = today()
  if (!sample || sampleDay !== day) {
    sample = makeSample(day)
    sampleDay = day
  }
  return sample
}
