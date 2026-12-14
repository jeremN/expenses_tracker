import type { Category } from '@tracker/shared'
import { Search } from 'lucide-react'
import { Input } from '~/components/ui/input'
import { useTranslation } from '~/i18n'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'

export type TypeFilter = 'all' | 'income' | 'expense'

interface TransactionFiltersProps {
  search: string
  onSearchChange: (search: string) => void
  month: string
  onMonthChange: (month: string) => void
  categoryId: string
  onCategoryChange: (categoryId: string) => void
  typeFilter: TypeFilter
  onTypeChange: (type: TypeFilter) => void
  categories: Category[]
  /** Amount bounds as typed (major units, e.g. "50"); empty = unbounded. */
  minAmount: string
  maxAmount: string
  onAmountChange: (bound: 'min' | 'max', value: string) => void
  currencySymbol: string
}

export function TransactionFilters({
  search,
  onSearchChange,
  month,
  onMonthChange,
  categoryId,
  onCategoryChange,
  typeFilter,
  onTypeChange,
  categories,
  minAmount,
  maxAmount,
  onAmountChange,
  currencySymbol,
}: TransactionFiltersProps) {
  const { t } = useTranslation()
  return (
    <div className="space-y-3 md:flex md:flex-wrap md:items-center md:gap-3 md:space-y-0">
      {/* Description search */}
      <div className="relative w-full md:w-64">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('transactions.searchPlaceholder')}
          aria-label={t('transactions.searchPlaceholder')}
          className="pl-9"
        />
      </div>

      <div className="-mx-4 flex items-center gap-2 overflow-x-auto scrollbar-none px-4 md:mx-0 md:px-0">
      {/* Type: iOS segmented control */}
      <div role="radiogroup" aria-label={t('transactions.field.type')} className="flex shrink-0 rounded-[0.625rem] bg-muted p-0.5">
        {(['all', 'income', 'expense'] as const).map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={typeFilter === type}
            onClick={() => onTypeChange(type)}
            className={
              typeFilter === type
                ? 'h-9 rounded-lg bg-card px-3.5 text-sm font-semibold shadow-soft dark:bg-accent'
                : 'h-9 rounded-lg px-3.5 text-sm font-medium text-muted-foreground'
            }
          >
            {type === 'all'
              ? t('common.all')
              : type === 'income'
                ? t('common.income')
                : t('common.expense')}
          </button>
        ))}
      </div>

      {/* Month picker. Chromium's native month input has three internal tab
          stops (month, year, calendar button) and the last one doesn't match
          :focus on the input, so the ring lives on a focus-within wrapper. */}
      <div className="shrink-0 rounded-xl focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background">
        <Input
          type="month"
          value={month}
          onChange={(e) => onMonthChange(e.target.value)}
          aria-label={t('transactions.field.month')}
          className="w-40 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
      </div>

      {/* Category filter */}
      <Select value={categoryId} onValueChange={onCategoryChange}>
        <SelectTrigger className="w-44 shrink-0" aria-label={t('transactions.field.category')}>
          <SelectValue placeholder={t('common.allCategories')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('common.allCategories')}</SelectItem>
          {categories.map((cat) => (
            <SelectItem key={cat.id} value={String(cat.id)}>
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: cat.color ?? '#6b7280' }}
                />
                {cat.name}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Amount range (inclusive, major units) */}
      {(['min', 'max'] as const).map((bound) => (
        <div key={bound} className="relative w-28 shrink-0">
          <span
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
          >
            {currencySymbol}
          </span>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={bound === 'min' ? minAmount : maxAmount}
            onChange={(e) => onAmountChange(bound, e.target.value)}
            placeholder={bound === 'min' ? t('transactions.filter.min') : t('transactions.filter.max')}
            aria-label={bound === 'min' ? t('transactions.filter.min') : t('transactions.filter.max')}
            className="pl-7 tabular-nums placeholder:text-xs"
          />
        </div>
      ))}

      </div>
    </div>
  )
}
