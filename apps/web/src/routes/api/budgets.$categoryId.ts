import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, deleteBudgetCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/budgets/$categoryId')({
  server: {
    handlers: {
      DELETE: toApiHandler(deleteBudgetCap, {
        op: 'api:DELETE /api/budgets/$categoryId',
        from: 'none',
        param: { name: 'categoryId', label: 'category', key: 'categoryId' },
      }),
    },
  },
})
