import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  LayoutGrid,
  Star,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react'
import { useTrades } from '../db/trades.ts'
import { useWatchlist } from '../db/watchlist.ts'
import { formatDateRange } from '../lib/format.ts'
import { companyName, SymbolMark } from './SymbolMark.tsx'

const actions = [
  ['Overview', '/', LayoutGrid],
  ['Log trade', '/trade/new', Plus],
  ['Journal', '/journal', BookOpen],
  ['Analytics', '/stats', ChartNoAxesCombined],
  ['Watchlist', '/watchlist', Star],
  ['Settings', '/settings', Settings],
  ['Backup and restore', '/settings?focus=backup', Settings],
] as const

export default function QuickFind({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trades = useTrades()
  const watchlist = useWatchlist()
  const [text, setText] = useState('')
  const [index, setIndex] = useState(0)
  const q = text.trim().toLowerCase()
  const matches = (value: string) => value.toLowerCase().includes(q)
  const items = [
    ...actions
      .filter(([label]) => matches(label))
      .map(([label, link, Icon]) => ({
        icon: <Icon size={17} />,
        label,
        link,
        detail: '',
      })),
    ...(watchlist ?? [])
      .filter((w) => matches(w.symbol + ' ' + companyName(w.symbol)))
      .slice(0, 5)
      .map((w) => ({
        label: w.symbol,
        link: '/watchlist?symbol=' + encodeURIComponent(w.symbol),
        detail: 'Watchlist',
        icon: <SymbolMark symbol={w.symbol} size={28} />,
      })),
    ...(trades ?? [])
      .filter((t) =>
        matches([t.symbol, t.strategy, t.notes, t.tags.join(' '), t.entryDate].join(' ')),
      )
      .slice(0, 8)
      .map((t) => ({
        label: t.symbol,
        link: '/trade/' + t.id,
        icon: <SymbolMark symbol={t.symbol} size={28} />,
        detail: [t.side, t.strategy, formatDateRange(t.entryDate, t.exitDate)]
          .filter(Boolean)
          .join(' · '),
      })),
  ]
  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.querySelector('input')?.focus()
  }, [])
  useEffect(() => {
    dialog.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <dialog
      className="quick-find"
      aria-label="Search"
      ref={dialog}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
    >
      <div>
        <div className="search-field">
          <Search size={20} />
          <input
            aria-label="Search trades and pages"
            placeholder="Search trades, notes or pages…"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setIndex(0)
            }}
            onKeyDown={(e) => {
              if (!items.length) return
              if (e.key === 'Enter') {
                e.preventDefault()
                dialog.current?.querySelector<HTMLAnchorElement>('[data-active=true]')?.click()
              }
              if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault()
                setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
              }
            }}
          />
          <button onClick={onClose} className="icon-btn" aria-label="Close search">
            <X size={18} />
          </button>
        </div>
        <div className="search-results">
          {items.map((item, i) => (
            <Link
              to={item.link}
              key={item.link}
              onClick={onClose}
              data-active={index === i}
              onPointerMove={() => setIndex(i)}
            >
              <span>{item.icon}</span>
              <b>{item.label}</b>
              <small className="truncate">{item.detail}</small>
              <ArrowUpRight size={15} className="ml-auto shrink-0" />
            </Link>
          ))}
          {!items.length && <p className="p-5 text-sm text-muted">No results for “{text}”</p>}
        </div>
      </div>
    </dialog>
  )
}
