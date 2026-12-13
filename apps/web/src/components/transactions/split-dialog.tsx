import { useState } from 'react'
import type { Category, Transaction } from '@tracker/shared'
import { Plus, X } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

export interface SplitPart {
  categoryId: number
  amount: number
}

interface Row {
  key: number
  categoryId: string
  amount: string
}

const MAX_PARTS = 10

/** "12,5" or "12.50" → 1250 cents; NaN for anything that isn't an amount. */
export function toCents(value: string): number {
  const v = value.trim().replace(',', '.')
  return /^\d+(\.\d{0,2})?$/.test(v) ? Math.round(Number(v) * 100) : NaN
}

/**
 * Spread one transaction across categories. The first row starts with the
 * whole amount in the current category; "left to assign" must reach zero.
 */
export function SplitDialog({
  open,
  onOpenChange,
  transaction,
  categories,
  onSubmit,
  isSubmitting,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction: Transaction
  categories: Category[]
  onSubmit: (parts: SplitPart[]) => void
  isSubmitting: boolean
}) {
  const { t } = useTranslation()
  const { formatMoney } = useFormat()
  const initial = (): Row[] => [
    { key: 1, categoryId: transaction.categoryId ? String(transaction.categoryId) : '', amount: (transaction.amount / 100).toFixed(2) },
    { key: 2, categoryId: '', amount: '' },
  ]
  const [rows, setRows] = useState<Row[]>(initial)
  const [nextKey, setNextKey] = useState(3)

  const cents = rows.map((r) => toCents(r.amount))
  const assigned = cents.reduce((s, c) => s + (Number.isNaN(c) ? 0 : c), 0)
  const left = transaction.amount - assigned
  const valid = rows.every((r, i) => r.categoryId !== '' && cents[i] > 0) && left === 0

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function addRow() {
    // Pre-fill the new row with whatever is still unassigned.
    setRows((rs) => [...rs, { key: nextKey, categoryId: '', amount: left > 0 ? (left / 100).toFixed(2) : '' }])
    setNextKey((k) => k + 1)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setRows(initial())
          setNextKey(3)
        }
        onOpenChange(o)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('transactions.split.title')}</DialogTitle>
          <DialogDescription>
            {t('transactions.split.description', { amount: formatMoney(transaction.amount) })}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) onSubmit(rows.map((r, i) => ({ categoryId: Number(r.categoryId), amount: cents[i] })))
          }}
        >
          <ul className="space-y-2">
            {rows.map((row, i) => (
              <li key={row.key} className="flex items-center gap-2">
                <Select value={row.categoryId} onValueChange={(v) => update(row.key, { categoryId: v })}>
                  <SelectTrigger
                    className="min-w-0 flex-1"
                    aria-label={t('transactions.split.partCategory', { n: i + 1 })}
                  >
                    <SelectValue placeholder={t('transactions.form.selectCategory')} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>
                        <span className="flex items-center gap-2">
                          <span
                            aria-hidden
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: cat.color ?? 'var(--muted-foreground)' }}
                          />
                          {cat.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  inputMode="decimal"
                  value={row.amount}
                  onChange={(e) => update(row.key, { amount: e.target.value })}
                  aria-label={t('transactions.split.partAmount', { n: i + 1 })}
                  aria-invalid={row.amount !== '' && !(cents[i] > 0)}
                  className="w-28 shrink-0 text-right tabular-nums"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground"
                  disabled={rows.length <= 2}
                  onClick={() => setRows((rs) => rs.filter((r) => r.key !== row.key))}
                  aria-label={t('transactions.split.removePart', { n: i + 1 })}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="ghost" size="sm" className="-ml-2 text-primary" onClick={addRow} disabled={rows.length >= MAX_PARTS}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('transactions.split.addPart')}
            </Button>
            <p
              aria-live="polite"
              className={cn('text-sm tabular-nums', left === 0 ? 'text-muted-foreground' : 'font-semibold text-expense')}
            >
              {left === 0
                ? t('transactions.split.allAssigned')
                : left > 0
                  ? t('transactions.split.left', { amount: formatMoney(left) })
                  : t('transactions.split.tooMuch', { amount: formatMoney(-left) })}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!valid || isSubmitting}>
              {isSubmitting ? t('common.saving') : t('transactions.split.submit', { n: rows.length })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
