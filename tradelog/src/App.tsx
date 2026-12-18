import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import CashNotice from './components/CashNotice.tsx'
import Screen from './components/Screen.tsx'
import TabBar, { Header } from './components/TabBar.tsx'
import UpdateWhenIdle from './components/UpdateWhenIdle.tsx'
import { db } from './db/schema.ts'
import { Workspace } from './db/demo.ts'
import { useLoadedSettings } from './db/settings.ts'
import { AmountsHidden } from './lib/amounts.ts'
import Overview from './screens/Overview.tsx'
import Journal from './screens/Journal.tsx'

const Stats = lazy(() => import('./screens/Stats.tsx'))
const TradeForm = lazy(() => import('./screens/TradeForm.tsx'))
const Settings = lazy(() => import('./screens/Settings.tsx'))
const Watchlist = lazy(() => import('./screens/Watchlist.tsx'))

function TabLayout() {
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0
  }, [pathname])
  return (
    <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
      <Header />
      <main
        ref={main}
        className="relative flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        <Outlet />
      </main>
      <TabBar />
    </div>
  )
}

function initialChoice() {
  try {
    return localStorage.getItem('tradelog.personal') ? false : null
  } catch {
    return null
  }
}

function App() {
  const settings = useLoadedSettings()
  const { pathname } = useLocation()
  const [preview, setPreview] = useState<boolean | null>(initialChoice)
  const empty = useLiveQuery(
    async () => !(await db.trades.count()) && !(await db.watchlist.count()),
  )
  const switchTo = useCallback((demo: boolean) => setPreview(demo), [])
  useLayoutEffect(() => {
    document.documentElement.dataset.accent = settings?.accent ?? 'lime'
  }, [settings?.accent])

  const fresh =
    empty &&
    settings &&
    !settings.finnhubApiKey &&
    !settings.priceRelayUrl &&
    !settings.startingBalance &&
    !settings.cashBalances.length &&
    !settings.lastBackupAt
  const personal = pathname === '/settings' || (preview === null && fresh === false)
  if (personal && preview !== false) setPreview(false)
  useEffect(() => {
    if (preview === false) {
      try {
        localStorage.setItem('tradelog.personal', '1')
      } catch {
        /* Private browsing */
      }
    }
  }, [preview])

  // Wait for local data before deciding whether this is a first visit.
  if (!settings || empty === undefined)
    return (
      <div className="boot" role="status">
        Opening TradeLog…
      </div>
    )
  const demo = Boolean(preview ?? fresh) && pathname !== '/settings' && pathname !== '/trade/new'
  return (
    <AmountsHidden value={settings.hideAmounts}>
      <Workspace value={{ demo, switchTo }}>
        <UpdateWhenIdle />
        <CashNotice />
        <Routes>
          <Route element={<TabLayout />}>
            <Route path="/" element={<Overview />} />
            <Route path="/journal" element={<Journal />} />
            <Route
              path="/stats"
              element={
                <Suspense fallback={<Screen title="Analytics" />}>
                  <Stats />
                </Suspense>
              }
            />
            <Route
              path="/watchlist"
              element={
                <Suspense fallback={<Screen title="Watchlist" />}>
                  <Watchlist />
                </Suspense>
              }
            />
            <Route
              path="/settings"
              element={
                <Suspense fallback={<Screen title="Settings" />}>
                  <Settings />
                </Suspense>
              }
            />
          </Route>
          <Route
            path="/trade/new"
            element={
              <Suspense fallback={null}>
                <TradeForm />
              </Suspense>
            }
          />
          <Route
            path="/trade/:id"
            element={
              <Suspense fallback={null}>
                <TradeForm />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Workspace>
    </AmountsHidden>
  )
}

export default App
