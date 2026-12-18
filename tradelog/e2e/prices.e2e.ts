import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

test('mocked quotes and earnings, denied credentials, and stale offline quotes', async ({
  page,
  context,
}) => {
  let allowed = false
  const requested = new Set<string>()
  // No actual provider account, symbol or network access is needed for this test.
  await context.route('https://**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.host !== 'finnhub.io') return route.abort()
    requested.add(url.pathname)
    if (!allowed) return route.fulfill({ status: 401, json: {} })
    if (url.pathname.endsWith('earnings')) {
      return route.fulfill({
        json: {
          earningsCalendar: [{ symbol: 'ABC', date: url.searchParams.get('from'), hour: 'bmo' }],
        },
      })
    }
    return route.fulfill({
      json: {
        c: 115.2,
        pc: 110,
        d: 5.2,
        dp: 4.73,
        h: 116,
        l: 109,
        o: 112,
        t: Math.floor(Date.now() / 1000),
      },
    })
  })
  await page.goto('./#/settings?focus=api-key')
  const key = page.getByLabel('Finnhub API key')
  await key.fill('invalid-test')
  await key.press('Enter')
  await expect(page.getByText(/rejected this key/)).toBeVisible()
  allowed = true
  await key.fill('valid-test')
  await key.press('Enter')
  await expect(page.getByText(/Key works/)).toBeVisible()
  await page.getByRole('link', { name: 'Watchlist', exact: true }).click()
  await page.getByRole('button', { name: 'Add symbol', exact: true }).first().click()
  await page.getByLabel('Symbol to watch').fill('ABC')
  await page.getByRole('dialog').getByRole('button', { name: 'Add symbol' }).click()
  const details = page.locator('.watch-details')
  await expect(details).toContainText('$115.20')
  await expect(details).toContainText('Earnings today before the open')
  await expect(details).toContainText('+4.73%')
  expect(requested.has('/api/v1/quote')).toBeTruthy()
  expect(requested.has('/api/v1/calendar/earnings')).toBeTruthy()
  await context.setOffline(true)
  await expect(details).toContainText('Stale')
  await expect(details).toContainText('$115.20')
})
