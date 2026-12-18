import type { WatchItem } from '../db/schema.ts'

export function targetState(item: WatchItem, price?: number) {
  if (!item.targetPrice || !price) return null
  const gap = (item.targetPrice / price - 1) * 100
  const reached =
    item.targetDirection === 'above'
      ? gap <= 0
      : item.targetDirection === 'below'
        ? gap >= 0
        : gap === 0
  return { gap, reached, near: !reached && Math.abs(gap) <= 2 }
}
