import {
  ArrowLeftRight,
  BarChart3,
  Ellipsis,
  House,
  Landmark,
  PiggyBank,
  RefreshCw,
  Repeat2,
  Settings,
  Tags,
  Target,
  TrendingUp,
  Upload,
  type LucideIcon,
} from 'lucide-react'

export type NavPath =
  | '/'
  | '/transactions'
  | '/budgets'
  | '/stats'
  | '/net-worth'
  | '/accounts'
  | '/investments'
  | '/transfers'
  | '/recurring'
  | '/categories'
  | '/import'
  | '/settings'

export interface NavItem {
  to: NavPath
  labelKey: string
  icon: LucideIcon
  /** Tile tint for the grouped "More" list (identity only; label carries meaning). */
  tint: string
}

export interface NavSection {
  labelKey: string
  items: NavItem[]
}

const item = (to: NavPath, labelKey: string, icon: LucideIcon, tint: string): NavItem => ({
  to,
  labelKey,
  icon,
  tint,
})

export const HOME = item('/', 'nav.home', House, 'bg-series-1')
export const TRANSACTIONS = item('/transactions', 'nav.transactions', ArrowLeftRight, 'bg-series-1')
export const BUDGETS = item('/budgets', 'nav.budgets', Target, 'bg-series-2')
export const STATS = item('/stats', 'nav.stats', BarChart3, 'bg-series-7')

/** Grouped by job: everyday money, long-term wealth, and housekeeping tools. */
export const NAV_SECTIONS: NavSection[] = [
  {
    labelKey: 'nav.section.money',
    items: [
      HOME,
      TRANSACTIONS,
      BUDGETS,
      STATS,
      item('/recurring', 'nav.recurring', RefreshCw, 'bg-series-3'),
    ],
  },
  {
    labelKey: 'nav.section.wealth',
    items: [
      item('/net-worth', 'nav.netWorth', PiggyBank, 'bg-series-6'),
      item('/accounts', 'nav.accounts', Landmark, 'bg-series-1'),
      item('/investments', 'nav.investments', TrendingUp, 'bg-series-7'),
      item('/transfers', 'nav.transfers', Repeat2, 'bg-series-3'),
    ],
  },
  {
    labelKey: 'nav.section.tools',
    items: [
      item('/categories', 'nav.categories', Tags, 'bg-series-5'),
      item('/import', 'nav.import', Upload, 'bg-series-2'),
      item('/settings', 'nav.settings', Settings, 'bg-[#8e8e93]'),
    ],
  },
]

/** Phone tab bar: the four most frequent destinations + More (HIG: five or fewer). */
export const TAB_ITEMS: NavItem[] = [HOME, TRANSACTIONS, BUDGETS, STATS]
export const MORE_ICON = Ellipsis

/** Sections reachable only from the More sheet on phones. */
export const MORE_SECTIONS: NavSection[] = NAV_SECTIONS.map((s) => ({
  ...s,
  items: s.items.filter((i) => !TAB_ITEMS.includes(i)),
})).filter((s) => s.items.length > 0)

export function isActivePath(pathname: string, to: NavPath): boolean {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`) || pathname.startsWith(`${to}_`)
}
