import type { RecurringRule, Category } from '@tracker/shared'
import { Pencil, Trash2, Pause, Play } from 'lucide-react'
import { RowActions } from '~/components/ui/row-actions'
import { cn } from '~/lib/utils'
import { Badge } from '~/components/ui/badge'
import { Amount } from '~/components/ui/amount'
import { useTranslation } from '~/i18n'

interface RecurringRuleWithCategory {
  recurring_rules: RecurringRule
  categories: Category | null
}

interface RecurringListProps {
  rules: RecurringRuleWithCategory[]
  onEdit: (rule: RecurringRule) => void
  onDelete: (rule: RecurringRule) => void
  onToggle: (rule: RecurringRule) => void
}

export function RecurringList({ rules, onEdit, onDelete, onToggle }: RecurringListProps) {
  const { t } = useTranslation()

  if (rules.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-12 text-center">
        <p className="text-lg font-medium text-muted-foreground">{t('recurring.empty.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('recurring.empty.subtitle')}
        </p>
      </div>
    )
  }

  const freqKey: Record<string, string> = {
    weekly: 'recurring.freq.weekly',
    monthly: 'recurring.freq.monthly',
    yearly: 'recurring.freq.yearly',
  }

  return (
    <ul className="overflow-hidden rounded-2xl bg-card">
      {rules.map(({ recurring_rules: rule, categories: category }, idx) => (
        <li key={rule.id} className={cn('flex items-center gap-2 py-3 pr-2 pl-4', idx > 0 && 'border-t border-border')}>
          <div className={cn('min-w-0 flex-1', !rule.isActive && 'opacity-60')}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate font-medium">{rule.description || t('recurring.untitled')}</p>
              <Amount
                cents={rule.amount}
                tone={rule.type === 'income' ? 'income' : 'expense'}
                className="shrink-0 font-semibold"
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-footnote text-muted-foreground">
              {!rule.isActive && <Badge variant="secondary">{t('recurring.status.paused')}</Badge>}
              <span className="font-medium text-foreground/80">{t(freqKey[rule.frequency] ?? rule.frequency)}</span>
              {category && (
                <span className="flex items-center gap-1">
                  {category.color && (
                    <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
                  )}
                  {category.name}
                </span>
              )}
              <span>{t('recurring.starts', { date: rule.startDate })}</span>
              {rule.endDate && <span>{t('recurring.ends', { date: rule.endDate })}</span>}
            </div>
          </div>
          <RowActions
            actions={[
              {
                label: rule.isActive ? t('recurring.pause') : t('recurring.activate'),
                icon: rule.isActive ? Pause : Play,
                onSelect: () => onToggle(rule),
              },
              { label: t('recurring.editAction'), icon: Pencil, onSelect: () => onEdit(rule) },
              { label: t('recurring.deleteAction'), icon: Trash2, onSelect: () => onDelete(rule), destructive: true },
            ]}
          />
        </li>
      ))}
    </ul>
  )
}
