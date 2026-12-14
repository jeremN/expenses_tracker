import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate, useRouter, Link } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Schema } from 'effect'
import type { Transaction, Category } from '@tracker/shared'
import { sv } from '~/server/schema-validator'
import { Plus, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { TransactionTable } from '~/components/transactions/transaction-table'
import { TransactionFilters, type TypeFilter } from '~/components/transactions/transaction-filters'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { useTranslation } from '~/i18n'
import { toast } from 'sonner'
import { translateApiError } from '~/i18n/errors'
import { withServerFn } from '~/server/logger'
import { runCapability, summarizeTransactionsCap, listCategories, listTransactions, deleteTransactionCap } from '~/server/capabilities'
import { PageHeader, headerActionClass } from '~/components/layout/page-header'
import { useFormat } from '~/lib/format'

const PAGE_SIZE = 25

interface TxSearch {
  page?: number
  q?: string
  month?: string
  category?: string
  type?: 'income' | 'expense'
  /** Amount bounds in major units (e.g. min=50). */
  min?: number
  max?: number
}

/** A complete amount as typed: digits with up to two decimals. */
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/
const isAmount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const toCents = (n?: number) => (isAmount(n) ? Math.round(n * 100) : undefined)

function parseTxSearch(search: Record<string, unknown>): TxSearch {
  const result: TxSearch = {}
  if (search.page != null) {
    const n = Number(search.page)
    if (Number.isInteger(n) && n > 0) result.page = n
  }
  if (typeof search.q === 'string') result.q = search.q
  if (typeof search.month === 'string') result.month = search.month
  if (typeof search.category === 'string') result.category = search.category
  if (search.type === 'income' || search.type === 'expense') result.type = search.type
  for (const key of ['min', 'max'] as const) {
    const n = typeof search[key] === 'string' ? Number(search[key]) : search[key]
    if (isAmount(n)) result[key] = n
  }
  return result
}

const txSearchServerSchema = Schema.Struct({
  page: Schema.optionalKey(Schema.Number),
  q: Schema.optionalKey(Schema.String),
  month: Schema.optionalKey(Schema.String),
  category: Schema.optionalKey(Schema.String),
  type: Schema.optionalKey(Schema.Literals(["income", "expense"])),
  min: Schema.optionalKey(Schema.Number),
  max: Schema.optionalKey(Schema.Number),
})

// --- Server Functions ---

const getServerTransactions = createServerFn({ method: 'GET' })
  .validator(sv(txSearchServerSchema))
  .handler(withServerFn('server-fn:getServerTransactions', async ({ data }) => {
    const filters = {
      month: data.month || undefined,
      categoryId: data.category && data.category !== 'all' ? Number(data.category) : undefined,
      type: data.type,
      search: data.q?.trim() || undefined,
      minAmount: toCents(data.min),
      maxAmount: toCents(data.max),
    }
    // Count + categories first so we can clamp the page before fetching it.
    const [summary, categories] = await Promise.all([
      runCapability(summarizeTransactionsCap, filters),
      runCapability(listCategories, {}),
    ])
    // Clamp to the available range: a stale URL (e.g. after deleting the last
    // rows on a page) must not overshoot into an empty offset.
    const total = summary.count
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
    const page = Math.min(Math.max(data.page ?? 1, 1), pageCount)
    const transactions = await runCapability(listTransactions, {
      ...filters,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    })
    return { transactions, total, page, categories, summary }
  }))

const deleteServerTransaction = createServerFn({ method: 'POST' })
  .validator(sv(Schema.Struct({ id: Schema.Number })))
  .handler(withServerFn('server-fn:deleteServerTransaction', ({ data }) => runCapability(deleteTransactionCap, data)))

// --- Route ---

export const Route = createFileRoute('/transactions')({
  validateSearch: (search): TxSearch => parseTxSearch(search as Record<string, unknown>),
  // Re-parse: the router can hand loaderDeps raw values (e.g. ?type=bogus),
  // which would otherwise fail server validation and crash the page.
  loaderDeps: ({ search }) => parseTxSearch(search as Record<string, unknown>),
  loader: ({ deps }) => getServerTransactions({ data: deps }),
  component: TransactionsPage,
  pendingComponent: TransactionsSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

function TransactionsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Skeleton className="h-8 w-40" />
          <Skeleton className="mt-2 h-4 w-64" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-32" />
      </div>
      <Skeleton className="h-96" />
    </div>
  )
}

// --- Page Component ---

function TransactionsPage() {
  const { t } = useTranslation()
  const { transactions, total, page, categories, summary } = Route.useLoaderData() as {
    transactions: Transaction[]; total: number; page: number; categories: Category[]
    summary: { count: number; income: number; expense: number }
  }
  const { formatMoney, currencySymbol } = useFormat()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const router = useRouter()

  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Local search box mirrors the URL `q`, debounced into navigation.
  const [searchInput, setSearchInput] = useState(search.q ?? '')
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => setSearchInput(search.q ?? ''), [search.q])
  const [amountInput, setAmountInput] = useState({ min: search.min?.toString() ?? '', max: search.max?.toString() ?? '' })
  useEffect(
    () => setAmountInput({ min: search.min?.toString() ?? '', max: search.max?.toString() ?? '' }),
    [search.min, search.max],
  )
  useEffect(() => () => clearTimeout(debounce.current), [])

  function setSearchParams(next: Partial<TxSearch>, resetPage = true) {
    navigate({
      search: (prev) => {
        const merged = { ...prev, ...next, ...(resetPage ? { page: undefined } : {}) }
        return Object.fromEntries(
          Object.entries(merged).filter(([, v]) => v !== '' && v != null && v !== 'all'),
        ) as TxSearch
      },
    })
  }

  function handleSearchChange(value: string) {
    setSearchInput(value)
    clearTimeout(debounce.current)
    debounce.current = setTimeout(() => setSearchParams({ q: value || undefined }), 300)
  }

  function handleAmountChange(bound: 'min' | 'max', value: string) {
    setAmountInput((prev) => ({ ...prev, [bound]: value }))
    clearTimeout(debounce.current)
    // Ignore partial input like "12." until it parses as an amount.
    if (value !== '' && !AMOUNT_RE.test(value)) return
    debounce.current = setTimeout(() => setSearchParams({ [bound]: value === '' ? undefined : Number(value) }), 300)
  }

  const hasFilters = !!(search.q || search.month || search.category || search.type || search.min != null || search.max != null)
  function clearFilters() {
    clearTimeout(debounce.current)
    setSearchInput('')
    setAmountInput({ min: '', max: '' })
    navigate({ search: {} })
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const start = (page - 1) * PAGE_SIZE
  const showingTo = start + transactions.length

  function handleEdit(tx: Transaction) {
    navigate({ to: '/transactions/$id/edit', params: { id: String(tx.id) } })
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await deleteServerTransaction({ data: { id: deleteTarget.id } })
      toast.success(t('toast.deleted'))
      setDeleteTarget(null)
      // Force the loader to re-run regardless of staleTime config.
      router.invalidate()
    } catch (error) {
      console.error('Failed to delete transaction:', error)
      toast.error(translateApiError(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={t('transactions.title')}
        subtitle={t('transactions.subtitle')}
        actions={
          <>
        <Button className={headerActionClass} asChild>
          <Link to="/transactions/new">
            <Plus className="h-4 w-4" />
            <span className="max-sm:sr-only">{t('transactions.add')}</span>
          </Link>
        </Button>
          </>
        }
      />

      {/* Filters */}
      <TransactionFilters
        search={searchInput}
        onSearchChange={handleSearchChange}
        month={search.month ?? ''}
        onMonthChange={(m) => setSearchParams({ month: m || undefined })}
        categoryId={search.category ?? 'all'}
        onCategoryChange={(c) => setSearchParams({ category: c === 'all' ? undefined : c })}
        typeFilter={(search.type ?? 'all') as TypeFilter}
        onTypeChange={(ty) => setSearchParams({ type: ty === 'all' ? undefined : ty })}
        categories={categories}
        minAmount={amountInput.min}
        maxAmount={amountInput.max}
        onAmountChange={handleAmountChange}
        currencySymbol={currencySymbol}
      />

      {/* What the current filters add up to */}
      {(summary.count > 0 || hasFilters) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[0.9375rem] text-muted-foreground" aria-live="polite">
          <span className="font-semibold text-foreground tabular-nums">
            {summary.count === 0
              ? t('transactions.summary.many', { count: 0 })
              : summary.count === 1
              ? t('transactions.summary.one')
              : t('transactions.summary.many', { count: summary.count })}
          </span>
          {summary.expense > 0 && (
            <>
              {' · '}
              <span className="tabular-nums">{t('transactions.summary.out', { amount: formatMoney(summary.expense) })}</span>
            </>
          )}
          {summary.income > 0 && (
            <>
              {' · '}
              <span className="tabular-nums">{t('transactions.summary.in', { amount: formatMoney(summary.income) })}</span>
            </>
          )}
        </p>
        {hasFilters && (
          <Button variant="ghost" size="sm" className="-mr-2 text-primary" onClick={clearFilters}>
            <X className="h-4 w-4" aria-hidden />
            {t('transactions.filter.clear')}
          </Button>
        )}
        </div>
      )}

      {/* Transaction Table */}
      <TransactionTable transactions={transactions} onEdit={handleEdit} onDelete={setDeleteTarget} />

      {/* Pagination */}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-footnote text-muted-foreground">
          <span className="tabular-nums">
            {t('transactions.pagination.showing', { from: start + 1, to: showingTo, total })}
          </span>
          {pageCount > 1 && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchParams({ page: Math.max(1, page - 1) }, false)}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-4 w-4" />
                {t('transactions.pagination.previous')}
              </Button>
              <span className="tabular-nums">
                {t('transactions.pagination.page', { page, pages: pageCount })}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchParams({ page: Math.min(pageCount, page + 1) }, false)}
                disabled={page >= pageCount}
              >
                {t('transactions.pagination.next')}
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('transactions.delete.title')}</DialogTitle>
            <DialogDescription>
              {t('transactions.delete.confirm', {
                name: deleteTarget?.description ? ` "${deleteTarget.description}"` : '',
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isSubmitting}>
              {isSubmitting ? t('common.deleting') : t('common.delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
