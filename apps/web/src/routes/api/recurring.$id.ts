import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, getRecurringRule, updateRecurringRuleCap, deleteRecurringRuleCap } from '~/server/capabilities'

const param = { name: 'id', label: 'recurring rule' }

export const Route = createFileRoute('/api/recurring/$id')({
  server: {
    handlers: {
      GET: toApiHandler(getRecurringRule, { op: 'api:GET /api/recurring/$id', from: 'none', param }),
      PUT: toApiHandler(updateRecurringRuleCap, { op: 'api:PUT /api/recurring/$id', param }),
      DELETE: toApiHandler(deleteRecurringRuleCap, { op: 'api:DELETE /api/recurring/$id', from: 'none', param }),
    },
  },
})
