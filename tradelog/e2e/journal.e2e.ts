import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function start(page: Page, path = '') {
  await page.goto('./#/' + path)
  await page.locator('h1').first().waitFor()
}

async function logTrade(page: Page) {
  await page.getByRole('link', { name: 'Log trade', exact: true }).click()
  await page.getByLabel('Symbol', { exact: true }).fill('ACME')
  await page.getByLabel('Quantity').fill('10')
  await page.getByLabel('Entry price').fill('50')
  await page.getByLabel('Fees').fill('2')
  await page.getByLabel('Initial stop').fill('48')
  await page.getByLabel('Planned target').fill('56')
  await page.getByLabel('Notes', { exact: true }).fill('Waited for the retest')
  await expect(page.locator('.trade-plan')).toContainText('2.64R')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.trade-line')).toHaveCount(1)
}

test('sample rows never enter personal trades, a tab draft survives reload and a split survives restore', async ({
  page,
  browser,
}) => {
  await start(page)
  await expect(page.getByText('Sample portfolio')).toBeVisible()
  await page.getByRole('link', { name: 'Log trade', exact: true }).click()
  await page.getByLabel('Quantity').fill('3')
  await page.reload()
  await expect(page.getByLabel('Quantity')).toHaveValue('3')
  await page.getByText('Start over').click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await logTrade(page)

  await page.getByRole('button', { name: 'Close ACME trade' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Shares to close').fill('4')
  await dialog.getByLabel('Exit price').fill('60')
  await expect(dialog.getByLabel('Fees')).toHaveValue('0.8')
  await expect(dialog).toContainText('+$39.20')
  await dialog.getByRole('button', { name: 'Close part' }).click()
  await expect(page.locator('.trade-line')).toHaveCount(2)
  await page.getByRole('button', { name: /^Closed/ }).click()
  await expect(page.locator('.trade-line')).toHaveCount(1)
  await page.getByRole('textbox', { name: 'Search journal' }).fill('retest')
  await expect(page.locator('.trade-line')).toContainText('+$39.20')
  await page.locator('.trade-columns[href]').first().click()
  await expect(page.getByLabel('Planned target')).toHaveValue('56')
  await page.getByLabel('Notes', { exact: true }).fill('Reviewed the exit')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('No matching trades')).toBeVisible()
  await page.getByText('Clear search and filters').click()
  await expect(page.locator('.trade-line')).toHaveCount(2)
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByText('Export backup (JSON)').click()
  const path = await (await pending).path()
  const backup = JSON.parse(await readFile(path, 'utf8'))
  expect(backup.trades).toHaveLength(2)
  expect(backup.trades.find((t: { exitPrice: number }) => !t.exitPrice)).toMatchObject({
    quantity: 6,
    stopPrice: 48,
    targetPrice: 56,
  })
  expect(backup.watchlist).toHaveLength(0)
  expect(backup.settings).not.toHaveProperty('finnhubApiKey')
  const restored = await browser.newPage({ locale: 'en-US' })
  await restored.goto(new URL('./#/settings?focus=backup', page.url()).href)
  await restored.locator('input[type=file]').setInputFiles(path)
  await restored.getByText('Replace…', { exact: true }).click()
  await restored.getByRole('button', { name: 'Replace', exact: true }).click()
  await expect(restored.getByText(/Restored 2 trades/)).toBeVisible()
  await restored.getByRole('link', { name: 'Journal', exact: true }).click()
  await expect(restored.locator('.trade-line')).toHaveCount(2)
  await restored.getByRole('link', { name: 'Analytics', exact: true }).click()
  await expect(restored.locator('.an-calendar')).toContainText('+$39.20')
  await restored.close()
})

test('sample chart, command search, calendar, filters and private mode', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: '1M', exact: true }).click()
  const chart = page.getByRole('slider', { name: 'Portfolio history' })
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuenow', '0')
  await expect(page.locator('.cursor-card')).toContainText('Starting point')
  await page.keyboard.press('Control+k')
  await page.getByRole('dialog').getByRole('textbox').fill('NVDA')
  await page.getByRole('dialog').getByRole('link').first().click()
  await expect(page.locator('.watch-details')).toContainText('NVDA')
  await page.getByRole('link', { name: 'Journal', exact: true }).click()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await page.getByLabel('Filter by symbol').selectOption('NVDA')
  await expect(page.locator('.trade-line').first()).toContainText('NVDA')
  await page.locator('.trade-columns[href]').first().click()
  await expect(page.getByText('Sample trade')).toBeVisible()
  await page.getByText('Back', { exact: true }).click()
  await expect(page.locator('.trade-line').first()).toContainText('NVDA')
  await page.getByRole('link', { name: 'Analytics', exact: true }).click()
  await page.locator('.an-dates button:enabled').first().click()
  await expect(page.getByRole('dialog')).toContainText('win rate')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Hide amounts' }).click()
  await expect(page.locator('.an-report')).toContainText('•••••')
  await page.reload()
  await expect(page.locator('.an-report')).not.toContainText(/\$[\d,]+\.\d\d/)
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await expect(page.locator('.hero-value')).toContainText('•••••')
  await expect(page.locator('.allocation')).not.toContainText('$')
  await page.getByRole('button', { name: 'Show amounts' }).click()
  await expect(page.locator('.hero-value')).toContainText('$')
})

test('phone watchlist accepts manual prices and flags targets without a provider', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  await page.getByRole('link', { name: 'Add symbol' }).click()
  await page.getByLabel('Symbol to watch').fill('ACME')
  await page.getByRole('dialog').getByRole('button', { name: 'Add symbol' }).click()
  await page.getByLabel('Manual price · USD').fill('55')
  await page.getByRole('button', { name: 'Set price', exact: true }).click()
  await expect(page.locator('.watch-details')).toContainText('$55.00')
  await page.getByLabel('Target price').fill('54')
  await page.getByLabel('Note', { exact: true }).fill('Check volume')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('.watch-details')).toContainText('Target met')
  await page.getByRole('button', { name: 'Close details' }).click()
  await expect(page.locator('.watch-row')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.watch-row')).toContainText('Check volume')
  await expect(page.locator('.target-alert')).toContainText('ACME')
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await expect(page.locator('.mini-row')).toContainText('Manual')
  await expect(page.getByText('Start your journal')).toBeVisible()
})

test('production PWA opens offline with saved data, lazily loaded views and local fonts', async ({
  page,
  context,
}) => {
  await start(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await logTrade(page)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.trade-line')).toHaveCount(1)
  await page.getByRole('link', { name: 'Analytics', exact: true }).click()
  await expect(page.getByText('Close a trade to see performance')).toBeVisible()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Iris' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'violet')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'violet')
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready
      return document.fonts.check('16px Inter')
    }),
  ).toBeTruthy()
})

test('an open position can be marked, reviewed and closed without a watchlist or API key', async ({
  page,
}) => {
  await start(page, 'settings')
  await page.getByRole('button', { name: 'Cash today' }).click()
  await page.getByRole('button', { name: 'Add cash balance' }).click()
  await page.getByLabel('Amount', { exact: true }).fill('1000')
  await page.getByLabel('Amount', { exact: true }).blur()
  await logTrade(page)
  await page.getByRole('link', { name: 'Watchlist', exact: true }).click()
  await page.getByRole('button', { name: /Positions/ }).click()
  await page.getByLabel('Manual price · USD').fill('57')
  await page.getByRole('button', { name: 'Set price', exact: true }).click()
  await expect(page.locator('.watch-lots')).toContainText('+$68.00')
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await expect(page.locator('.hero-value')).toContainText('$1,068.00')
  await page.getByRole('button', { name: 'Daily review' }).click()
  await expect(page.locator('.plan-review')).toContainText('Target met')
  await page.getByRole('button', { name: 'Close review' }).click()
  await page.getByRole('link', { name: 'Journal', exact: true }).click()
  await page.getByRole('button', { name: 'Close ACME trade' }).click()
  await page.getByRole('button', { name: /Use manual price/ }).click()
  await page.getByRole('button', { name: 'Close trade', exact: true }).click()
  await expect(page.locator('.trade-line')).toContainText('+$68.00')
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await page.getByRole('button', { name: 'Daily review' }).click()
  await page.getByText('View today’s exits').click()
  await expect(page.locator('.trade-line')).toHaveCount(1)
  await page.locator('.trade-columns[href]').first().click()
  await expect(page.locator('.trade-plan')).toContainText('3.09R')
  await page.getByRole('button', { name: 'Delete trade', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('Your journal is ready')).toBeVisible()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('1000')
})

test('installed phone tabs reach the screen edge and clear the home indicator', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Safe area emulation requires Chrome DevTools')
  await page.setViewportSize({ width: 393, height: 852 })
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } })
  await start(page)
  // Chromium can't emulate standalone display mode on a regular tab.
  await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSMediaRule && rule.conditionText === '(display-mode: standalone)') {
          rule.media.appendMedium('all')
        }
      }
    }
  })
  // Model iOS resolving fixed percentage heights one status bar short of the screen.
  await page.addStyleTag({
    content: 'html { transform: translateZ(0); height: calc(100vh - env(safe-area-inset-top)); }',
  })
  const nav = page.locator('.mobile-nav')
  expect(await nav.evaluate((el) => el.getBoundingClientRect().bottom)).toBe(852)
  await expect(nav).toHaveCSS('padding-bottom', '34px')
})

test('no horizontal page overflow across compact phone, tablet and laptop widths', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  for (const path of ['', 'journal', 'stats', 'watchlist', 'trade/new', 'settings']) {
    await start(page, path)
    await page.locator('.panel, .an-report, .entry-form').first().waitFor()
    for (const width of [320, 390, 768, 855, 1024, 1366]) {
      await page.setViewportSize({ width, height: 860 })
      await page.evaluate(() => document.fonts.ready)
      const overflow = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll('main, .screen, .panel, .an-card, .entry-form, .app-header'),
        )
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.className, el.scrollWidth - el.clientWidth]),
      )
      expect.soft(overflow, path + ' width ' + width).toEqual([])
    }
  }
  expect(errors).toEqual([])
})
