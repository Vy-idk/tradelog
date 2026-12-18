import { Component, type ReactNode } from 'react'
import { Brand } from './Brand.tsx'

/** Leave a usable recovery path if storage is unavailable or a route fails to load. */
export default class Recovery extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="grid h-full place-items-center overflow-auto px-safe">
        <section role="alert" className="panel max-w-md p-6">
          <Brand />
          <h1 className="mt-5 text-xl font-semibold">This view couldn’t open</h1>
          <p className="mt-2 text-sm text-muted">
            Check that your browser allows site storage. If an update was interrupted, reconnect and
            reload. Clearing site data can erase your local journal.
          </p>
          <button
            className="btn-primary mt-5"
            onClick={() => {
              window.location.hash = '/'
              window.location.reload()
            }}
          >
            Reload TradeLog
          </button>
        </section>
      </main>
    )
  }
}
