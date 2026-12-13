import { useState } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getDB } from '~/server/db'
import { getTransactionById, updateTransaction } from '@tracker/db'
import { updateTransactionSchema, AppError, assertFound } from '@tracker/shared'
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

// --- Server Functions ---

const getServerTransaction = createServerFn({ method: 'GET' })
  .validator(sv(Schema.Struct({ id: Schema.Number })))
  .handler(withServerFn('server-fn:getServerTransaction', async ({ data }) => {
    const db = getDB()
    const row = await getTransactionById(db, data.id)
    if (!row) throw new AppError('NOT_FOUND', 'Transaction not found')
    return { ...row.transactions, category: row.categories }
  }))

const updateServerTransaction = createServerFn({ method: 'POST' })
  .validator(svWithId(updateTransactionSchema))
  .handler(withServerFn('server-fn:updateServerTransaction', async ({ data }) => {
    const { id, ...rest } = data
    const db = getDB()
    return assertFound(await updateTransaction(db, id, rest), 'Transaction not found')
  }))

// --- Route ---

export const Route = createFileRoute('/transactions_/$id/edit')({
  loader: async ({ params }) => {
    const id = Number(params.id)
    const [transaction, categories] = await Promise.all([
      getServerTransaction({ data: { id } }),
      getServerCategories(),
    ])
    return { transaction, categories }
  },
  component: EditTransactionPage,
  pendingComponent: TransactionFormSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

// --- Page Component ---

function EditTransactionPage() {
  const { transaction, categories } = Route.useLoaderData() as {
    transaction: Transaction
    categories: Category[]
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('transactions.edit.title')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('transactions.edit.subtitle')}
        </p>
      </div>

      <TransactionForm
        categories={categories}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        defaultValues={transaction}
      />
    </div>
  )
}
