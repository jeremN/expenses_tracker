import { createFileRoute } from '@tanstack/react-router'
import { withAuthApiHandler } from '~/server/logger'
import { handleMcpMessage } from '~/server/mcp'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// MCP Streamable HTTP endpoint. Auth is the same Cloudflare Access gate as the
// REST API — agents authenticate with an Access service token.
export const Route = createFileRoute('/api/mcp')({
  server: {
    handlers: {
      POST: withAuthApiHandler('api:POST /api/mcp', async ({ request }: { request: Request }) => {
        let message: unknown
        try {
          message = await request.json()
        } catch {
          return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400)
        }
        const response = await handleMcpMessage(message)
        return response ? json(response) : new Response(null, { status: 202 })
      }),
      // No server-initiated stream.
      GET: () => new Response(null, { status: 405, headers: { Allow: 'POST' } }),
    },
  },
})
