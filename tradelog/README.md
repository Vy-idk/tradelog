# TradeLog

A personal trading journal and price tracker that installs on an iPhone from
Safari as a Progressive Web App. It costs nothing to run, works offline, and
keeps your data on your device.

## Daily workflow

On a new device, the first view shows a **Sample portfolio**. Its trades, prices, charts and earnings dates are fictional and generated in memory. Open the portfolio picker to select **My portfolio**. Logging a trade or adding a symbol always saves to the personal journal. Existing journals open directly. You can revisit the sample from Overview at any time.

- **Overview** shows the account estimate, realized and open P&L, win rate, profit factor, positions and allocation. Drag across the chart or use the arrow keys, Home and End. Use the allocation selector to group by ticker, strategy or side.
- **Daily review** opens from the bell. It brings together today’s exits, upcoming earnings, reached watch targets and each open trade’s progress between its stop and target. It checks saved prices while the app is open. It does not send background notifications or place orders.
- **Journal** searches symbols, strategies, tags, dates and notes. Filter by status or side and sort by entry, exit or result. Choose a row to edit it, or **Close** to record a full or partial exit.
- **Log trade** accepts an optional initial stop and target. One unit of risk (1R) is the estimated loss at the initial stop after fees. The form compares planned and realized outcomes against it. An unfinished new entry can be recovered in the same tab after a reload. Drafts stay outside backups.
- **Analytics** offers an interactive calendar, equity, P&L and drawdown charts, monthly comparisons, streaks and performance by symbol, strategy, side, tag, holding time and weekday. Select a day, outcome or group to inspect its trades.
- **Watchlist** supports price targets in both directions, earnings, notes, manual marks and optional provider quotes. Manual prices are part of the local quote cache. A successful provider refresh replaces them. Mini charts show up to 60 saved observations and appear once a symbol has enough history.
- **Settings** controls balances, currencies, accent color, privacy, providers, backup and updates. The eye control hides account amounts and share counts. Individual share prices and percentages remain visible. Focused editable fields can reveal their contents.

Press **Ctrl+K**, **Cmd+K** or **/** to search trades and symbols or jump to a page. The app uses a horizontal navigation bar on larger screens and bottom tabs on phones.

### Reading the numbers

Overview draws realized equity through each closing day and includes the latest saved marks at the final point. The all-time change includes open gains and losses. Shorter periods show realized change only. An unpriced position counts at cost. Missing prices do not add to open P&L. Without a balance, the chart shows realized P&L. The US session clock follows typical New York weekday hours and does not account for holidays or early closes.

The portfolio and analytics reports use the latest saved conversion rate for display. Trades, quote prices, allocation and the daily review are in USD. Wins, losses and break-even results are classified in USD before conversion. A planned stop or target is an estimate at the price you entered.

TradeLog is a journal and gives no investment advice.

## Install on iPhone

1. Open your deployed TradeLog URL in **Safari**. The default deployment uses the `/tradelog/` path.
2. Tap **Share → Add to Home Screen**. Use that same installation to return to your data.
3. In **Settings → Account**, choose the main currency and enter either a starting balance or the cash you hold today. To move from another browser, export its JSON backup first and restore it here.
4. For automatic prices, add a [Finnhub key](https://finnhub.io/register) in **Settings → Prices**. This sends ticker symbols to Finnhub for quotes, listing checks and earnings. Extended hours require the optional [price relay](relay/README.md). You can also enter a price directly on the Watchlist.

With cash balances, the journal keeps them up to date. Logging a trade takes
its cost from your dollars, then converts other balances at the saved exchange
rates if dollars run out. Closing it puts the proceeds back in dollars, and
editing or deleting it adjusts cash by the difference. If there isn't enough
cash, or a rate is missing, the trade still saves and your dollar balance goes
negative by what's short. Trades logged before you entered your cash don't move
it, except that closing one adds what the sale brought in and reopening one
takes that back out. Nothing moves cash while you use a starting balance, so
check it if you switch back. Restoring a backup with **Merge** never changes
cash.

### Data and backup

IndexedDB stores the personal journal on this device. A different browser, origin, port or home-screen installation can have separate storage. Keep a JSON backup somewhere safe before clearing site data or moving devices. TradeLog checks for unbacked changes after seven days.

**Settings → Backup** exports trades (including plans), watchlist entries, currencies and balances. API keys, cached quotes, manual prices, interface preferences and session drafts stay on the device. CSV is an analysis export. Use JSON for restoration.

- **Merge** adds missing symbols and trades, updates newer trade revisions and leaves current balances alone.
- **Replace** restores the file’s journal, watchlist and account settings after review and a second confirmation.
- The existing `tradelog` IndexedDB name, stores and version-1 backup format are preserved. New plans and target directions use optional fields. Earlier backups without those fields are supported.

## Updates

Every push to `main` runs the tests, builds the app and deploys it to GitHub
Pages (`.github/workflows/deploy.yml`). The app checks for a new version when
it opens and when you come back to it, downloads it in the background, and
switches over as soon as you're not in the middle of editing something.
**Settings → About** shows the version and build you're running and has a
**Check for updates** button.

## Develop

Needs Node.js 22.18 or later.

```bash
npm ci
```

```bash
npm run dev
```

To try it on your phone, run `npm run dev -- --host` and open the network
address it prints in Safari on the same Wi-Fi.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload (no service worker, so no offline mode) |
| `npm test` | Vitest in watch mode. Use `npm test -- --run` for one run. |
| `npm run lint` | Oxlint |
| `npm run test:e2e` | Run Playwright against a production build with installed Chrome. Run `npm run build` first. |
| `npm run build` | Type-check and build to `dist/`, including the service worker |
| `npm run preview` | Serve the production build, to test offline use and updates |
| `npm run images` | Redraw the install icons and iOS launch screens |
| `npm run relay:dev` / `relay:deploy` | Run or deploy the price relay |

The browser suite starts an isolated production preview on loopback port 5216. Set `TRADING_BROWSER=webkit` after `npx playwright install webkit` to repeat it on WebKit. Each test has separate browser storage. Provider responses are mocked.

Business calculations and unit tests are in `src/lib/`. Database operations are in `src/db/` and include transactional tests backed by fake IndexedDB. Routes and UI are in `src/screens/` and `src/components/`. The PWA caches route chunks, local fonts and install assets. The price caches and journal remain in IndexedDB.

### Icons and launch screens

`npm run images` draws the icons in `public/icons/` and the launch screens
in `public/splash/` from the logo in `scripts/pwa-images.ts`. iOS shows a
launch screen only when one matches the phone's exact screen size, so when a
new iPhone size comes out, add it to `SPLASH_SCREENS` there and run the
command again. The build adds the matching `<link>` tags to the page.

## Release checklist

Before tagging a release, verify these behaviors on the iPhone.

- Installs from Safari and opens full screen with the right icon and a dark
  launch screen
- Content clears the notch and home indicator, upright and turned sideways
- Dragging past the end of a list, or on the tab bar, leaves the page in place
- Add, edit, close and delete a trade
- A partial close leaves the remaining shares open and Analytics counts the closed part
- Hiding amounts masks account values and share counts, including after a restart
- Number keypad on price fields, and no zoom when a field is focused
- In airplane mode the app opens, the journal works and cached quotes show "Stale"
- Force-quit and reopen: data is still there
- Export JSON to Files, delete a trade, import it back
- After an update, reopening the app shows the new build in Settings → About
