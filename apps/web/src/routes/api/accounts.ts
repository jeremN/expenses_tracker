import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listAccounts, createAccountCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/accounts')({
  server: {
    handlers: {
      GET: toApiHandler(listAccounts, { op: 'api:GET /api/accounts', from: 'none' }),
      POST: toApiHandler(createAccountCap, { op: 'api:POST /api/accounts', status: 201 }),
    },
  },
})
