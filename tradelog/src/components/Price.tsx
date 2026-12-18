import { formatClock } from '../lib/format.ts'
import { isStale, type QuoteError } from '../lib/prices.ts'

/** "Stale · 10:42 AM" in amber, when a price may be out of date. */
export function StaleLabel({
  price,
  failure,
  now,
}: {
  price: { fetchedAt: number }
  failure: QuoteError | undefined
  now: number
}) {
  if (!isStale(price, failure, now)) return null
  return (
    <span
      title={`Last updated ${formatClock(price.fetchedAt)}`}
      className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-300"
    >
      Stale · {formatClock(price.fetchedAt)}
    </span>
  )
}
