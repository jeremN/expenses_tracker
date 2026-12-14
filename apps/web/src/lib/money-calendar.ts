/**
 * Pure date helpers behind the dashboard's spending-pace and upcoming-bills
 * cards. Dates are ISO 'YYYY-MM-DD' strings in local time throughout.
 */

export type Frequency = 'weekly' | 'monthly' | 'yearly'

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * One period after `dateStr`, clamping to the month's last day. Same stepping
 * as the recurring generator (server/effect/programs/recurring.ts), so the
 * dates we announce are the dates that will actually be booked.
 */
export function addPeriod(dateStr: string, frequency: Frequency): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  switch (frequency) {
    case 'weekly':
      return isoDate(new Date(y, m - 1, d + 7))
    case 'monthly': {
      const lastDay = new Date(y, m + 1, 0).getDate()
      return isoDate(new Date(y, m, Math.min(d, lastDay)))
    }
    case 'yearly': {
      const lastDay = new Date(y + 1, m, 0).getDate()
      return isoDate(new Date(y + 1, m - 1, Math.min(d, lastDay)))
    }
  }
}

export interface RuleLike {
  id: number
  frequency: Frequency
  startDate: string
  endDate: string | null
  isActive: boolean
}

export interface Occurrence<R> {
  rule: R
  date: string
  /** Whole days from `today` (0 = today). */
  inDays: number
}

const dayDiff = (from: string, to: string) => {
  const [a, b] = [from, to].map((s) => {
    const [y, m, d] = s.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  })
  return Math.round((b - a) / 86_400_000)
}

/**
 * Every occurrence of the active rules that falls strictly after today and
 * within the next `days` days (today's are already booked by the generator),
 * soonest first.
 */
export function upcomingOccurrences<R extends RuleLike>(rules: R[], today: Date, days = 30): Occurrence<R>[] {
  const todayStr = isoDate(today)
  const limit = isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + days))
  const out: Occurrence<R>[] = []
  for (const rule of rules) {
    if (!rule.isActive) continue
    let date = rule.startDate
    // Bounded walk: a weekly rule started decades ago is still only a few thousand steps.
    for (let guard = 0; date <= todayStr && guard < 10_000; guard++) date = addPeriod(date, rule.frequency)
    while (date <= limit && (!rule.endDate || date <= rule.endDate)) {
      out.push({ rule, date, inDays: dayDiff(todayStr, date) })
      date = addPeriod(date, rule.frequency)
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.rule.id - b.rule.id)
}

/**
 * Running total of spend by day of month: index i is the total through day
 * i + 1. `upToDay` caps the series (this month stops at today).
 */
export function cumulativeByDay(txs: { date: string; amount: number }[], daysInMonth: number, upToDay = daysInMonth): number[] {
  const perDay = new Array<number>(daysInMonth).fill(0)
  for (const tx of txs) {
    const day = Number(tx.date.slice(8, 10))
    if (day >= 1 && day <= daysInMonth) perDay[day - 1] += tx.amount
  }
  const out: number[] = []
  let sum = 0
  for (let i = 0; i < Math.min(upToDay, daysInMonth); i++) {
    sum += perDay[i]
    out.push(sum)
  }
  return out
}
