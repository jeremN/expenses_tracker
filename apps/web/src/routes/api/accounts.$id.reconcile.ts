import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, reconcileAccountCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/accounts/$id/reconcile')({
  server: {
    handlers: {
      POST: toApiHandler(reconcileAccountCap, {
        op: 'api:POST /api/accounts/$id/reconcile',
        param: { name: 'id', label: 'account' },
      }),
    },
  },
})
