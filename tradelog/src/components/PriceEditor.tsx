import { useState, type FormEvent } from 'react'
import { PencilLine } from 'lucide-react'
import { saveManualPrice } from '../db/quotes.ts'
import { parseNumber } from '../lib/tradeDraft.ts'
import { inputClass } from './styles.ts'

export default function PriceEditor({ symbol, hasPrice }: { symbol: string; hasPrice: boolean }) {
  const [show, setShow] = useState(!hasPrice)
  const [price, setPrice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await saveManualPrice(symbol, parseNumber(price) ?? 0)
      setShow(false)
      setError('')
      setPrice('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return show ? (
    <form className="price-editor" onSubmit={save}>
      <label htmlFor="manual-price">Manual price · USD</label>
      <div className="flex gap-2 mt-2">
        <input
          id="manual-price"
          className={inputClass}
          placeholder="0.00"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          autoComplete="off"
        />
        <button className="btn-primary" disabled={busy}>
          Set price
        </button>
      </div>
      {error && (
        <p role="alert" className="text-loss text-xs mt-1">
          {error}
        </p>
      )}
      <p className="text-muted text-xs mt-2">
        Stored in the quote cache on this device. The next provider update replaces it.
      </p>
      {hasPrice && (
        <button type="button" className="text-link mt-1" onClick={() => setShow(false)}>
          Cancel
        </button>
      )}
    </form>
  ) : (
    <button type="button" className="text-link" onClick={() => setShow(true)}>
      <PencilLine size={14} /> Enter price manually
    </button>
  )
}
