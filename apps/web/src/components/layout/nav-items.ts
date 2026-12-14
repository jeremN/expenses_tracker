import {
  ArrowLeftRight,
  BarChart3,
  Ellipsis,
  House,
  Landmark,
  Megaphone,
  Newspaper,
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
  | '/recap'
  | '/gazette'

export interface NavItem {
  to: NavPath
  labelKey: string
  icon: LucideIcon
}

export interface NavSection {
  labelKey: string
  items: NavItem[]
}

const item = (to: NavPath, labelKey: string, icon: LucideIcon): NavItem => ({ to, labelKey, icon })

export const HOME = item('/', 'nav.home', House)
export const TRANSACTIONS = item('/transactions', 'nav.transactions', ArrowLeftRight)
export const BUDGETS = item('/budgets', 'nav.budgets', Target)
export const STATS = item('/stats', 'nav.stats', BarChart3)

/** Grouped by job: everyday money, long-term wealth, and housekeeping tools. */
export const NAV_SECTIONS: NavSection[] = [
  {
    labelKey: 'nav.section.money',
    items: [
      HOME,
      TRANSACTIONS,
      BUDGETS,
      STATS,
      item('/recap', 'nav.recap', Newspaper),
      item('/recurring', 'nav.recurring', RefreshCw),
    ],
  },
  {
    labelKey: 'nav.section.wealth',
    items: [
      item('/net-worth', 'nav.netWorth', PiggyBank),
      item('/accounts', 'nav.accounts', Landmark),
      item('/investments', 'nav.investments', TrendingUp),
      item('/gazette', 'nav.gazette', Megaphone),
      item('/transfers', 'nav.transfers', Repeat2),
    ],
  },
  {
    labelKey: 'nav.section.tools',
    items: [
      item('/categories', 'nav.categories', Tags),
      item('/import', 'nav.import', Upload),
      item('/settings', 'nav.settings', Settings),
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
