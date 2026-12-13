import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listRecurringRules, createRecurringRuleCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/recurring')({
  server: {
    handlers: {
      GET: toApiHandler(listRecurringRules, { op: 'api:GET /api/recurring', from: 'none' }),
      POST: toApiHandler(createRecurringRuleCap, { op: 'api:POST /api/recurring', status: 201 }),
    },
  },
})
