import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, deleteNetWorthSnapshotCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/net-worth/snapshots/$id')({
  server: {
    handlers: {
      DELETE: toApiHandler(deleteNetWorthSnapshotCap, {
        op: 'api:DELETE /api/net-worth/snapshots/$id',
        from: 'none',
        param: { name: 'id', label: 'snapshot' },
      }),
    },
  },
})
