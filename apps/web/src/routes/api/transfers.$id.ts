import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, deleteTransferCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/transfers/$id')({
  server: {
    handlers: {
      DELETE: toApiHandler(deleteTransferCap, {
        op: 'api:DELETE /api/transfers/$id',
        from: 'none',
        param: { name: 'id', label: 'transfer' },
      }),
    },
  },
})
