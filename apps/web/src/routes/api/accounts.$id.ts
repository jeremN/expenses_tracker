import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, updateAccountCap, deleteAccountCap } from '~/server/capabilities'

const param = { name: 'id', label: 'account' }

export const Route = createFileRoute('/api/accounts/$id')({
  server: {
    handlers: {
      PUT: toApiHandler(updateAccountCap, { op: 'api:PUT /api/accounts/$id', param }),
      DELETE: toApiHandler(deleteAccountCap, { op: 'api:DELETE /api/accounts/$id', from: 'none', param }),
    },
  },
})
