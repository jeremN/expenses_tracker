import type { Transaction } from '@tracker/shared'
import { Pencil, Trash2, RefreshCw, MoreHorizontal, Split } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { TxIcon, groupByDay, useDayLabel } from '~/components/dashboard/recent-transactions'
import { cn } from '~/lib/utils'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { Amount } from '~/components/ui/amount'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'

interface TransactionTableProps {
  transactions: Transaction[]
  onEdit: (transaction: Transaction) => void
  onDelete: (transaction: Transaction) => void
}

export function TransactionTable({ transactions, onEdit, onDelete }: TransactionTableProps) {
  const { t } = useTranslation()
  const { formatDate } = useFormat()

  if (transactions.length === 0) {
    return (
      <div className="section-rule flex flex-col items-center justify-center py-12 text-center">
        <p className="text-lg font-medium text-muted-foreground">{t('transactions.empty.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('transactions.empty.subtitle')}
        </p>
      </div>
    )
  }

  return (
    <>
    <MobileTransactionList transactions={transactions} onDelete={onDelete} />
    <div className="hidden section-rule md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('transactions.field.date')}</TableHead>
            <TableHead>{t('transactions.field.description')}</TableHead>
            <TableHead>{t('transactions.field.category')}</TableHead>
            <TableHead className="text-right">{t('transactions.field.amount')}</TableHead>
            <TableHead className="w-24">
              <span className="sr-only">{t('common.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.map((tx) => (
            <TableRow key={tx.id}>
              <TableCell className="whitespace-nowrap">
                {formatDate(tx.date)}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5">
                  {tx.description || '-'}
                  {tx.recurringId && (
                    <span title={t('transactions.recurringBadge')} className="inline-flex">
                      <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" aria-label={t('transactions.recurringBadge')} />
                    </span>
                  )}
                  {tx.splitGroup && (
                    <span title={t('transactions.split.badge')} className="inline-flex">
                      <Split className="h-3.5 w-3.5 text-muted-foreground" aria-label={t('transactions.split.badge')} />
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell>
                {tx.category ? (
                  <Badge variant="secondary" className="gap-1.5">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: tx.category.color ?? '#6b7280' }}
                    />
                    {tx.category.name}
                  </Badge>
                ) : (
                  <span className="text-sm text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Amount
                  cents={tx.amount}
                  tone={tx.type === 'income' ? 'income' : 'expense'}
                  className="font-medium"
                />
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onEdit(tx)}
                    aria-label={t('transactions.editAction')}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onDelete(tx)}
                    aria-label={t('transactions.deleteAction')}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
    </>
  )
}

/** Phone layout: inset-grouped list by day; row → edit, ⋯ → delete. */
function MobileTransactionList({
  transactions,
  onDelete,
}: {
  transactions: Transaction[]
  onDelete: (transaction: Transaction) => void
}) {
  const { t } = useTranslation()
  const dayLabel = useDayLabel()
  return (
    <div className="space-y-4 md:hidden">
      {groupByDay(transactions).map(([day, items]) => (
        <section key={day}>
          <h2 className="px-1 pb-1.5 text-footnote font-medium text-muted-foreground">{dayLabel(day)}</h2>
          <ul className="border-t border-rule">
            {items.map((tx, i) => (
              <li key={tx.id} className="flex items-center">
                <Link
                  to="/transactions/$id/edit"
                  params={{ id: String(tx.id) }}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 pl-3 active:bg-accent"
                >
                  <TxIcon type={tx.type} color={tx.category?.color} icon={tx.category?.icon} />
                  <div className={cn('flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2', i > 0 && 'border-t border-border')}>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[0.9375rem] font-medium">
                        <span className="truncate">{tx.description || t('dashboard.untitled')}</span>
                        {tx.recurringId && (
                          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label={t('transactions.recurringBadge')} />
                        )}
                        {tx.splitGroup && (
                          <Split className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label={t('transactions.split.badge')} />
                        )}
                      </p>
                      {tx.category && (
                        <p className="truncate text-footnote text-muted-foreground">{tx.category.name}</p>
                      )}
                    </div>
                    <Amount
                      cents={tx.amount}
                      tone={tx.type === 'income' ? 'income' : 'expense'}
                      className="shrink-0 text-[0.9375rem] font-semibold"
                    />
                  </div>
                </Link>
                <div className={cn('flex min-h-14 items-center self-stretch pr-1', i > 0 && 'border-t border-border')}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={t('common.actions')}>
                        <MoreHorizontal className="h-5 w-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link to="/transactions/$id/edit" params={{ id: String(tx.id) }}>
                          <Pencil className="h-4 w-4" />
                          {t('transactions.editAction')}
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete(tx)}>
                        <Trash2 className="h-4 w-4" />
                        {t('transactions.deleteAction')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
