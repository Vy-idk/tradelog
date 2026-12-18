import { useContext, useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  BookOpen,
  ChartNoAxesCombined,
  Eye,
  EyeOff,
  LayoutGrid,
  Star,
  Plus,
  Search,
  Settings,
} from 'lucide-react'
import { Workspace } from '../db/demo.ts'
import { updateSettings } from '../db/settings.ts'
import { useAmounts } from '../lib/amounts.ts'
import { Brand } from './Brand.tsx'
import QuickFind from './QuickFind.tsx'

const tabs = [
  { to: '/', label: 'Overview', icon: LayoutGrid },
  { to: '/journal', label: 'Journal', icon: BookOpen },
  { to: '/stats', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/watchlist', label: 'Watchlist', icon: Star },
]

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav aria-label="Main" className={mobile ? 'mobile-nav' : 'desktop-nav'}>
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end>
          <Icon size={mobile ? 21 : 17} strokeWidth={1.8} />
          {label}
        </NavLink>
      ))}
      {mobile && (
        <Link className="mobile-log" to="/trade/new" aria-label="Log trade">
          <Plus size={25} />
        </Link>
      )}
    </nav>
  )
}

export function Header() {
  const { hidden } = useAmounts()
  const [find, setFind] = useState(false)
  const { pathname } = useLocation()
  const { switchTo } = useContext(Workspace)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      const typing =
        e.target instanceof Element &&
        e.target.matches('input,select,textarea,[contenteditable=true]')
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) {
        e.preventDefault()
        setFind(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const VisibilityIcon = hidden ? EyeOff : Eye
  return (
    <header className="app-header">
      <div className="shell-wrap header-inner">
        <Link to="/" aria-label="TradeLog home">
          <Brand />
        </Link>
        <Navigation />
        <div className="header-actions">
          <button
            className="icon-btn"
            aria-label="Search"
            title="Search trades or jump to a page (Ctrl + K)"
            onClick={() => setFind(true)}
          >
            <Search size={19} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-pressed={hidden}
            aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
            title={hidden ? 'Show amounts' : 'Hide amounts'}
            onClick={() => updateSettings({ hideAmounts: !hidden })}
          >
            <VisibilityIcon size={20} />
          </button>
          <Link
            className="icon-btn"
            to="/settings"
            onClick={() => switchTo(false)}
            aria-current={pathname === '/settings' ? 'page' : undefined}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={19} />
          </Link>
          <Link className="btn-primary header-log" to="/trade/new">
            <Plus size={17} strokeWidth={2.4} /> Log trade
          </Link>
        </div>
      </div>
      {find && <QuickFind onClose={() => setFind(false)} />}
    </header>
  )
}

export default function TabBar() {
  return <Navigation mobile />
}
