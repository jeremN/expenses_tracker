import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, deleteInvestmentSnapshotCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/investments/$id')({
  server: {
    handlers: {
      DELETE: toApiHandler(deleteInvestmentSnapshotCap, {
        op: 'api:DELETE /api/investments/$id',
        from: 'none',
        param: { name: 'id', label: 'snapshot' },
      }),
    },
  },
})
