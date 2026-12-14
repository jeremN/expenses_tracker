// Worker entry: TanStack Start's request handler plus the Gazette's cron.
import handler from '@tanstack/react-start/server-entry'
import { env } from 'cloudflare:workers'
import { getDB } from '~/server/db'
import { readGazetteConfig, runGazette } from '~/server/gazette/run'

export default {
  fetch: handler.fetch,
  scheduled(_controller: unknown, _env: unknown, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    ctx.waitUntil(
      runGazette(getDB(), readGazetteConfig(env as unknown as Record<string, unknown>)).then(
        (r) => console.log(JSON.stringify({ level: 'info', op: 'gazette:cron', ...r, timestamp: new Date().toISOString() })),
        (e: unknown) =>
          console.error(JSON.stringify({ level: 'error', op: 'gazette:cron', message: e instanceof Error ? e.message : String(e), timestamp: new Date().toISOString() })),
      ),
    )
  },
}
