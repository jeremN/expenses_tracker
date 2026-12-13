import type { InvestmentSnapshot } from '@tracker/shared'
import { Trash2 } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'

interface SnapshotHistoryProps {
  snapshots: InvestmentSnapshot[]
  onDelete: (snapshot: InvestmentSnapshot) => void
}

export function SnapshotHistory({ snapshots, onDelete }: SnapshotHistoryProps) {
  const { t } = useTranslation()
  const { formatMoney, formatDate } = useFormat()

  if (snapshots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-12 text-center">
        <p className="text-lg font-medium text-muted-foreground">
          {t('investments.empty.title')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('investments.empty.subtitle')}
        </p>
      </div>
    )
  }

  return (
    <ul className="overflow-hidden rounded-2xl bg-card">
      {snapshots.map((snapshot, idx) => (
        <li
          key={snapshot.id}
          className={`flex min-h-12 items-center gap-3 py-1 pr-1 pl-4 ${idx > 0 ? 'border-t border-border' : ''}`}
        >
          <span className="w-24 shrink-0 text-sm text-muted-foreground">{formatDate(snapshot.date)}</span>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{snapshot.note}</span>
          <span className="shrink-0 font-semibold tabular-nums">{formatMoney(snapshot.totalValue)}</span>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(snapshot)}
            aria-label={t('investments.deleteAction', { date: snapshot.date })}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </li>
      ))}
    </ul>
  )
}
