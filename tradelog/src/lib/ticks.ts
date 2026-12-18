export type Ticks = { ticks: number[]; step: number }

/** Smallest of 1, 2 or 5 × 10ⁿ that is at least `raw`. */
function niceStep(raw: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].find((m) => m * magnitude >= raw - 1e-12)!
  return step * magnitude
}

/**
 * Round axis ticks covering [min, max], about `count` of them, on steps of
 * 1, 2 or 5 × 10ⁿ (e.g. 25,000 / 25,500 / 26,000). A flat range is padded
 * so the line sits in the middle.
 */
export function niceTicks(min: number, max: number, count = 5): Ticks {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { ticks: [0], step: 1 }
  if (max < min) [min, max] = [max, min]
  // A smaller interval would put the same cent amount on multiple grid lines.
  const precision = Math.max(Math.abs(min), Math.abs(max)) * Number.EPSILON
  const minimumStep = Math.max(0.01, precision * 4)
  if (max - min < minimumStep) {
    const pad = min === max ? Math.max(Math.abs(min) * 0.01, 1) : minimumStep * 2
    min = Math.max(-Number.MAX_VALUE, min - pad)
    max = Math.min(Number.MAX_VALUE, max + pad)
  }
  const step = niceStep(Math.max(minimumStep, (max - min) / Math.max(count - 1, 1)))
  const first = Math.floor(min / step + 1e-9) * step
  const last = Math.ceil(max / step - 1e-9) * step
  if (!Number.isFinite(last - first)) {
    return { ticks: [min, max], step: max - min }
  }
  const ticks: number[] = []
  const intervals = Math.round((last - first) / step)
  for (let i = 0; i <= intervals; i++) {
    // Trim float noise like 0.30000000000000004 without erasing small moves
    // on an account with a large balance.
    const value = first + i * step
    const rounded = Number(value.toPrecision(12))
    ticks.push(Math.abs(value - rounded) < step * 1e-8 ? rounded : value)
  }
  return { ticks, step }
}
