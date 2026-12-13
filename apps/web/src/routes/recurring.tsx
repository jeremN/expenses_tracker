import { useState } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getDB } from '~/server/db'
import {
  getRecurringRules,
  getCategories,
  createRecurringRule,
  updateRecurringRule,
  deleteRecurringRule,
} from '@tracker/db'
import { Schema } from 'effect'
import {
  createRecurringRuleSchema,
  updateRecurringRuleSchema,
  assertFound,
} from '@tracker/shared'
import type { RecurringRule, CreateRecurringRule, Category } from '@tracker/shared'
import { Plus } from 'lucide-react'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { RecurringForm } from '~/components/recurring/recurring-form'
import { RecurringList } from '~/components/recurring/recurring-list'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { useTranslation } from '~/i18n'
import { toast } from 'sonner'
import { translateApiError } from '~/i18n/errors'
import { withServerFn } from '~/server/logger'
import { sv, svWithId } from '~/server/schema-validator'

// --- Server Functions ---

const getServerRecurringRules = createServerFn({ method: 'GET' }).handler(
  withServerFn('server-fn:getServerRecurringRules', async () => {
    const db = getDB()
    const [rules, categories] = await Promise.all([
      getRecurringRules(db),
      getCategories(db),
    ])
    return { rules, categories }
  }),
)

const createServerRecurringRule = createServerFn({ method: 'POST' })
  .validator(sv(createRecurringRuleSchema))
  .handler(withServerFn('server-fn:createServerRecurringRule', async ({ data }) => {
    const db = getDB()
    return createRecurringRule(db, data)
  }))

const updateServerRecurringRule = createServerFn({ method: 'POST' })
  .validator(svWithId(updateRecurringRuleSchema))
  .handler(withServerFn('server-fn:updateServerRecurringRule', async ({ data }) => {
    const { id, ...rest } = data
    const db = getDB()
    return assertFound(await updateRecurringRule(db, id, rest), 'Recurring rule not found')
  }))

const deleteServerRecurringRule = createServerFn({ method: 'POST' })
  .validator(sv(Schema.Struct({ id: Schema.Number })))
  .handler(withServerFn('server-fn:deleteServerRecurringRule', async ({ data }) => {
    const db = getDB()
    assertFound(await deleteRecurringRule(db, data.id), 'Recurring rule not found')
    return { success: true }
  }))

const toggleServerRecurringRule = createServerFn({ method: 'POST' })
  .validator(sv(Schema.Struct({ id: Schema.Number, isActive: Schema.Boolean })))
  .handler(withServerFn('server-fn:toggleServerRecurringRule', async ({ data }) => {
    const db = getDB()
    return assertFound(
      await updateRecurringRule(db, data.id, { isActive: data.isActive }),
      'Recurring rule not found',
    )
  }))

// --- Route ---

export const Route = createFileRoute('/recurring')({
  loader: () => getServerRecurringRules(),
  component: RecurringPage,
  pendingComponent: RecurringSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

function RecurringSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-2 h-4 w-64" />
        </div>
        <Skeleton className="h-10 w-28" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    </div>
  )
}

// --- Page Component ---

function RecurringPage() {
  const { t } = useTranslation()
  const { rules, categories } = Route.useLoaderData()

  const [formOpen, setFormOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RecurringRule | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const router = useRouter()

  function openCreate() {
    setEditingRule(null)
    setFormOpen(true)
  }

  function openEdit(rule: RecurringRule) {
    setEditingRule(rule)
    setFormOpen(true)
  }

  async function handleSubmit(data: CreateRecurringRule) {
    setIsSubmitting(true)
    try {
      if (editingRule) {
        await updateServerRecurringRule({ data: { ...data, id: editingRule.id } })
        toast.success(t('toast.updated'))
      } else {
        await createServerRecurringRule({ data })
        toast.success(t('toast.created'))
      }
      setFormOpen(false)
      setEditingRule(null)
      router.invalidate()
    } catch (error) {
      console.error('Failed to save recurring rule:', error)
      toast.error(translateApiError(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setIsSubmitting(true)
    try {
      await deleteServerRecurringRule({ data: { id: deleteTarget.id } })
      toast.success(t('toast.deleted'))
      setDeleteTarget(null)
      router.invalidate()
    } catch (error) {
      console.error('Failed to delete recurring rule:', error)
      toast.error(translateApiError(error, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleToggle(rule: RecurringRule) {
    try {
      await toggleServerRecurringRule({
        data: { id: rule.id, isActive: !rule.isActive },
      })
      toast.success(t('toast.updated'))
      router.invalidate()
    } catch (error) {
      console.error('Failed to toggle recurring rule:', error)
      toast.error(translateApiError(error, t))
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('recurring.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('recurring.subtitle')}
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t('recurring.add')}
        </Button>
      </div>

      {/* Recurring Rules List */}
      <RecurringList
        rules={rules}
        onEdit={openEdit}
        onDelete={setDeleteTarget}
        onToggle={handleToggle}
      />

      {/* Create / Edit Dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) {
            setFormOpen(false)
            setEditingRule(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingRule ? t('recurring.edit.title') : t('recurring.new.title')}
            </DialogTitle>
            <DialogDescription>
              {editingRule
                ? t('recurring.edit.subtitle')
                : t('recurring.new.subtitle')}
            </DialogDescription>
          </DialogHeader>
          <RecurringForm
            key={editingRule?.id ?? 'new'}
            defaultValues={editingRule ?? undefined}
            categories={categories as Category[]}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('recurring.deactivate.title')}</DialogTitle>
            <DialogDescription>
              {t('recurring.deactivate.confirm', {
                name: deleteTarget?.description || t('recurring.untitled'),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isSubmitting}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isSubmitting}
            >
              {isSubmitting ? t('recurring.deactivating') : t('recurring.deactivate.action')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
