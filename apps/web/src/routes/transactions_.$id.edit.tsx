import { useState } from 'react'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { Split } from 'lucide-react'
import { createServerFn } from '@tanstack/react-start'
import { splitTransactionSchema, updateTransactionSchema } from '@tracker/shared'
import type { Category, Transaction, UpdateTransaction } from '@tracker/shared'
import { Schema } from 'effect'
import { sv, svWithId } from '~/server/schema-validator'
import { TransactionForm } from '~/components/transactions/transaction-form'
import { TransactionFormSkeleton } from '~/components/transactions/transaction-form-skeleton'
import { RouteError } from '~/components/route-error'
import { getServerCategories } from '~/server/shared-fns'
import { useTranslation } from '~/i18n'
import { toast } from 'sonner'
import { translateApiError } from '~/i18n/errors'
import { withServerFn } from '~/server/logger'
import { runCapability, getTransaction, updateTransactionCap, splitTransactionCap, listSplitPartsCap, unsplitTransactionCap } from '~/server/capabilities'
import { Button } from '~/components/ui/button'
import { SplitDialog, type SplitPart } from '~/components/transactions/split-dialog'
import { useFormat } from '~/lib/format'
import { PageHeader } from '~/components/layout/page-header'

// --- Server Functions ---

const getServerTransaction = createServerFn({ method: 'GET' })
  .validator(sv(Schema.Struct({ id: Schema.Number })))
  .handler(withServerFn('server-fn:getServerTransaction', ({ data }) => runCapability(getTransaction, data)))

const updateServerTransaction = createServerFn({ method: 'POST' })
  .validator(svWithId(updateTransactionSchema))
  .handler(withServerFn('server-fn:updateServerTransaction', ({ data }) => runCapability(updateTransactionCap, data)))

const getServerSplitParts = createServerFn({ method: 'GET' })
  .validator(sv(Schema.Struct({ group: Schema.Number })))
  .handler(withServerFn('server-fn:getServerSplitParts', ({ data }) => runCapability(listSplitPartsCap, data)))

const splitServerTransaction = createServerFn({ method: 'POST' })
  .validator(svWithId(splitTransactionSchema))
  .handler(withServerFn('server-fn:splitServerTransaction', ({ data }) => runCapability(splitTransactionCap, data)))

const unsplitServerTransaction = createServerFn({ method: 'POST' })
  .validator(sv(Schema.Struct({ group: Schema.Number })))
  .handler(withServerFn('server-fn:unsplitServerTransaction', ({ data }) => runCapability(unsplitTransactionCap, data)))

// --- Route ---

export const Route = createFileRoute('/transactions_/$id/edit')({
  loader: async ({ params }) => {
    const id = Number(params.id)
    const [transaction, categories] = await Promise.all([
      getServerTransaction({ data: { id } }),
      getServerCategories(),
    ])
    const splitParts = transaction.splitGroup
      ? await getServerSplitParts({ data: { group: transaction.splitGroup } })
      : []
    return { transaction, categories, splitParts }
  },
  component: EditTransactionPage,
  pendingComponent: TransactionFormSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

// --- Page Component ---

function EditTransactionPage() {
  const { transaction, categories, splitParts } = Route.useLoaderData() as {
    transaction: Transaction
    categories: Category[]
    splitParts: Transaction[]
  }
  const { formatMoney } = useFormat()
  const [splitOpen, setSplitOpen] = useState(false)
  const categoryName = (id: number | null) => categories.find((c) => c.id === id)?.name ?? '—'

  async function handleSplit(parts: SplitPart[]) {
    setIsSubmitting(true)
    try {
      await splitServerTransaction({ data: { id: transaction.id, parts } })
      toast.success(t('transactions.split.done', { n: parts.length }))
      setSplitOpen(false)
      router.invalidate()
    } catch (error) {
      toast.error(translateApiError(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUnsplit() {
    if (!transaction.splitGroup) return
    setIsSubmitting(true)
    try {
      const kept = await unsplitServerTransaction({ data: { group: transaction.splitGroup } })
      toast.success(t('transactions.split.joined'))
      if (kept.id !== transaction.id) {
        router.navigate({ to: '/transactions/$id/edit', params: { id: String(kept.id) } })
      } else {
        router.invalidate()
      }
    } catch (error) {
      toast.error(translateApiError(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }
  const { t } = useTranslation()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const router = useRouter()

  async function handleSubmit(data: UpdateTransaction & { amount: number; date: string }) {
    setIsSubmitting(true)
    try {
      await updateServerTransaction({ data: { ...data, id: transaction.id } })
      toast.success(t('toast.updated'))
      router.navigate({ to: '/transactions' })
    } catch (error) {
      console.error('Failed to update transaction:', error)
      toast.error(translateApiError(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader title={t('transactions.edit.title')} subtitle={t('transactions.edit.subtitle')} />

      <TransactionForm
        categories={categories}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        defaultValues={transaction}
      />

      <section className="section-rule pt-3 pb-5" aria-labelledby="split-title">
        <h2 id="split-title" className="text-headline">{t('transactions.split.sectionTitle')}</h2>
        {splitParts.length > 1 ? (
          <>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground text-pretty">
              {t('transactions.split.partOf', {
                n: splitParts.length,
                amount: formatMoney(splitParts.reduce((s, p) => s + p.amount, 0)),
              })}
            </p>
            <ul className="mt-3 border-t border-border">
              {splitParts.map((p) => (
                <li key={p.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-border py-2 text-[0.9375rem]">
                  {p.id === transaction.id ? (
                    <span className="font-semibold">
                      {categoryName(p.categoryId)}{' '}
                      <span className="font-normal text-muted-foreground">· {t('transactions.split.thisPart')}</span>
                    </span>
                  ) : (
                    <Link to="/transactions/$id/edit" params={{ id: String(p.id) }} className="text-primary">
                      {categoryName(p.categoryId)}
                    </Link>
                  )}
                  <span className="tabular-nums">{formatMoney(p.amount)}</span>
                </li>
              ))}
            </ul>
            <Button variant="outline" className="mt-4" onClick={handleUnsplit} disabled={isSubmitting}>
              {t('transactions.split.join')}
            </Button>
          </>
        ) : (
          <>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground text-pretty">{t('transactions.split.intro')}</p>
            <Button variant="outline" className="mt-3" onClick={() => setSplitOpen(true)} disabled={isSubmitting}>
              <Split className="h-4 w-4" aria-hidden />
              {t('transactions.split.action')}
            </Button>
          </>
        )}
      </section>

      <SplitDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        transaction={transaction}
        categories={categories}
        onSubmit={handleSplit}
        isSubmitting={isSubmitting}
      />
    </div>
  )
}
