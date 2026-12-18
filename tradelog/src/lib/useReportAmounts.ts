import { useAmounts } from './amounts.ts'
import type { Analysis } from './analytics.ts'

/** All report math stays in USD. Convert monetary fields only, then apply the privacy setting. */
export function useReportAmounts({ currency, rate }: Pick<Analysis, 'currency' | 'rate'>) {
  const amounts = useAmounts()
  return {
    hidden: amounts.hidden,
    money: (usd: number) => amounts.money(usd * rate, currency),
    signed: (usd: number | null) =>
      usd === null ? '—' : amounts.signedMoney(usd * rate, currency),
  }
}
