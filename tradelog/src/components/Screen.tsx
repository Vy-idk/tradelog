import { useContext, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronDown, Database, FlaskConical, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { Workspace } from '../db/demo.ts'
import Modal from './Modal.tsx'

type Props = {
  title: string
  action?: ReactNode
  children?: ReactNode
}

export function PortfolioPicker() {
  const { demo, switchTo } = useContext(Workspace)
  const [open, setOpen] = useState(false)
  const Icon = demo ? FlaskConical : Database
  return (
    <>
      <button
        type="button"
        className="portfolio-picker"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Icon size={14} />
        {demo ? 'Sample portfolio' : 'My portfolio'}
        <ChevronDown size={13} />
      </button>
      <Modal open={open} title="Portfolio" onClose={() => setOpen(false)}>
        <button className="icon-btn modal-close" aria-label="Close" onClick={() => setOpen(false)}>
          <X size={18} />
        </button>
        <p className="text-sm text-muted mb-5">
          {demo
            ? 'These trades and prices are fictional. Logging a trade or adding a symbol saves it to your own portfolio and leaves the sample.'
            : 'Your trades and watchlist are stored on this device. You can explore the sample without changing your records.'}
        </p>
        {[false, true].map((sample) => {
          const ItemIcon = sample ? FlaskConical : Database
          return (
            <button
              type="button"
              key={String(sample)}
              aria-pressed={sample === demo}
              className="portfolio-option"
              onClick={() => {
                switchTo(sample)
                setOpen(false)
              }}
            >
              <ItemIcon size={18} /> {sample ? 'Sample portfolio' : 'My portfolio'}
              <span className="ml-auto">
                {sample === demo ? 'Current' : <ArrowRight size={16} />}
              </span>
            </button>
          )
        })}
      </Modal>
    </>
  )
}

function Screen({ title, action, children }: Props) {
  const { pathname } = useLocation()
  const { demo } = useContext(Workspace)
  return (
    <section className="screen">
      <div className="page-heading">
        <div className="title-cluster">
          <h1>{title}</h1>
          {(pathname === '/' || (demo && pathname !== '/settings')) && <PortfolioPicker />}
        </div>
        {action && <div className="page-actions">{action}</div>}
      </div>
      {children}
    </section>
  )
}

type EmptyStateProps = {
  title: string
  text: string
  icon?: ReactNode
  action?: ReactNode
}

export function EmptyState({ title, text, icon, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-icon">{icon}</div>}
      <p className="font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export default Screen
