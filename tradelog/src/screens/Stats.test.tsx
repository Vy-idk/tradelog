import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ReportTrades from '../components/ReportTrades.tsx'
import { DEFAULT_SETTINGS, useLoadedSettings } from '../db/settings.ts'
import type { Trade } from '../db/schema.ts'
import { useTrades } from '../db/trades.ts'
import { useFxRates } from '../db/fx.ts'
import { AmountsHidden, MONEY_MASK } from '../lib/amounts.ts'
import { analyze } from '../lib/analytics.ts'
import { formatDateRange, formatMoney } from '../lib/format.ts'
import Stats from './Stats.tsx'

vi.mock('../db/trades.ts', () => ({ useTrades: vi.fn() }))
vi.mock('../db/settings.ts', async (original) => ({
  ...(await original<typeof import('../db/settings.ts')>()),
  useLoadedSettings: vi.fn(),
}))
vi.mock('../db/fx.ts', () => ({ useFxRefresh: vi.fn(), useFxRates: vi.fn() }))
vi.mock('../lib/useOnline.ts', () => ({ useOnline: () => true }))
vi.mock('../db/quotes.ts', async (original) => ({
  ...(await original<typeof import('../db/quotes.ts')>()),
  useLivePrices: () => ({
    prices: new Map([['XYZ', { price: 125, fetchedAt: Date.now(), source: 'finnhub' }]]),
  }),
  usePriceRefresh: vi.fn(),
  usePriceStatus: () => ({ failures: { XYZ: 'failed' } }),
}))

const closed: Trade = {
  id: 'first',
  symbol: 'XYZ',
  side: 'long',
  strategy: '',
  notes: '',
  tags: [],
  entryDate: '2024-01-01',
  exitDate: '2024-02-01',
  quantity: 10,
  entryPrice: 100,
  exitPrice: 112.34,
  fees: 0,
  createdAt: 0,
  updatedAt: 0,
}
const open = { ...closed, id: 'second', exitDate: null, exitPrice: null }

function render(hidden = false) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/stats']}>
      <AmountsHidden value={hidden}>
        <Stats />
      </AmountsHidden>
    </MemoryRouter>,
  )
}

describe('Analytics report', () => {
  beforeEach(() => {
    vi.mocked(useTrades).mockReturnValue([closed, open])
    vi.mocked(useLoadedSettings).mockReturnValue({
      ...DEFAULT_SETTINGS,
      startingBalance: 5000,
      currency: 'EUR',
    })
    vi.mocked(useFxRates).mockReturnValue({
      base: 'USD',
      date: '2024-02-01',
      fetchedAt: 0,
      rates: { USD: 1, EUR: 0.9 },
    })
  })

  it('converts realized and live amounts and marks fresh quotes stale after a failed refresh', () => {
    const html = render()
    expect(html).toContain(formatMoney(123.4 * 0.9, 'EUR'))
    expect(html).toContain(formatMoney((5000 + 123.4 + 250) * 0.9, 'EUR'))
    expect(html).toContain('Stale')
    expect(html).toContain('role="slider"')
    expect(html).not.toMatch(/NaN|Infinity/)
  })

  it('masks account, axis, calendar, tooltip and accessibility values together', () => {
    const html = render(true)
    expect(html).toContain(MONEY_MASK)
    expect(html).toContain(`aria-valuetext="${formatDateRange(closed.exitDate!)}, ${MONEY_MASK}"`)
    expect(html).not.toMatch(/€|\$|\+111|111\.06|4,836|an-y"/)
  })

  it('keeps the drill-down private while retaining the link and trade return', () => {
    const data = analyze([closed, open], DEFAULT_SETTINGS, null, '2024-02-02')
    const selection = { title: closed.symbol, trades: [closed], showDates: true }
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AmountsHidden value={true}>
          <ReportTrades data={data} selection={selection} dismiss={() => {}} />
        </AmountsHidden>
      </MemoryRouter>,
    )
    expect(html).toContain('href="/trade/first"')
    expect(html).not.toContain('href="/trade/second"')
    expect(html).toContain(MONEY_MASK)
    expect(html).not.toMatch(/\$|123\.40/)
    expect(html).toContain('%')
  })

  it('supports a single flat exit, open trades alone and an empty journal', () => {
    vi.mocked(useTrades).mockReturnValue([{ ...closed, exitPrice: closed.entryPrice }])
    expect(render()).not.toMatch(/NaN|Infinity/)
    vi.mocked(useTrades).mockReturnValue([open])
    expect(render()).toContain('href="/journal"')
    vi.mocked(useTrades).mockReturnValue([])
    expect(render()).toContain('href="/trade/new"')
  })
})
