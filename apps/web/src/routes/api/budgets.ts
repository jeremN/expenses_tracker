import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listBudgets, upsertBudgetCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/budgets')({
  server: {
    handlers: {
      GET: toApiHandler(listBudgets, { op: 'api:GET /api/budgets', from: 'none' }),
      // Upsert (insert-or-update), so 200 rather than 201.
      POST: toApiHandler(upsertBudgetCap, { op: 'api:POST /api/budgets' }),
    },
  },
})
