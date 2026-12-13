import { Effect, Schema } from "effect"
import type { DrizzleD1Database } from "drizzle-orm/d1"
import {
  AppError,
  NotFoundError,
  safeParse,
  toAppError,
  type AppErrorCode,
} from "@tracker/shared"
import { jsonResponse } from "~/server/api-helpers"
import { withAuthApiHandler } from "~/server/logger"
import { DbService, DbServiceLive } from "~/server/effect/services"
import { stripUndefined } from "~/server/schema-validator"

export interface Contract<S extends Schema.Constraint = Schema.Constraint> {
  readonly name: string
  readonly description: string
  readonly input: S
  /** Mutating capabilities are flagged so agent surfaces (MCP) can warn. */
  readonly mutates?: boolean
}

export interface Capability<S extends Schema.Constraint = Schema.Constraint, A = unknown> {
  readonly contract: Contract<S>
  readonly handler: (input: S["Type"]) => Effect.Effect<A, unknown, DbService>
}

export type CapabilityOutput<C> = C extends Capability<any, infer A> ? A : never

export const defineContract = <S extends Schema.Constraint>(contract: Contract<S>): Contract<S> => contract

export const implement = <S extends Schema.Constraint, A>(
  contract: Contract<S>,
  handler: (input: S["Type"]) => Effect.Effect<A, unknown, DbService>,
): Capability<S, A> => ({ contract, handler })

/** Run a Drizzle query against the DbService. Raw DB errors are kept so toAppError can classify them (e.g. UNIQUE → DUPLICATE_NAME). */
export const query = <A>(
  fn: (db: DrizzleD1Database) => PromiseLike<A>,
): Effect.Effect<A, unknown, DbService> =>
  Effect.gen(function* () {
    const db = yield* DbService
    return yield* Effect.tryPromise({ try: () => Promise.resolve(fn(db)), catch: (e) => e })
  })

export const orNotFound =
  (message: string) =>
  <A>(value: A | null | undefined): Effect.Effect<A, NotFoundError> =>
    value == null ? Effect.fail(new NotFoundError({ message })) : Effect.succeed(value)

export const withId = <F extends Schema.Struct.Fields>(schema: Schema.Struct<F>) =>
  Schema.Struct({ ...schema.fields, id: Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0)) })

const unwrapUnknown = (e: unknown): unknown =>
  typeof e === "object" && e !== null && (e as { _tag?: string })._tag === "UnknownError" && "cause" in e
    ? (e as { cause: unknown }).cause
    : e

export function runCapability<S extends Schema.Constraint, A>(
  cap: Capability<S, A>,
  input: S["Type"],
): Promise<A> {
  return Effect.runPromise(
    cap.handler(input).pipe(
      Effect.mapError((e) => toAppError(unwrapUnknown(e))),
      Effect.provide(DbServiceLive),
    ),
  )
}

export function decodeInput<S extends Schema.Constraint>(
  schema: S,
  input: unknown,
  code: AppErrorCode = "VALIDATION",
  message?: string,
): S["Type"] {
  const parsed = safeParse(schema, stripUndefined(input))
  if (parsed.success) return parsed.data
  const issue = parsed.error.issues[0]
  throw new AppError(code, message ?? (issue.path?.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
}

/** Validate untrusted input against the contract, then run. Used by MCP and other non-TanStack surfaces. */
export function invokeCapability<S extends Schema.Constraint, A>(
  cap: Capability<S, A>,
  input: unknown,
): Promise<A> {
  return runCapability(cap, decodeInput(cap.contract.input, input))
}

export interface ApiOptions {
  /** Logger op label, e.g. `api:PUT /api/categories/$id`. */
  readonly op: string
  readonly from?: "body" | "query" | "none"
  /** Map URL search params to the capability's input shape (default: plain object). */
  readonly query?: (params: URLSearchParams) => Record<string, unknown>
  /** Path param parsed as a number and merged into the input. */
  readonly param?: { readonly name: string; readonly label: string; readonly key?: string }
  readonly status?: number
  /** Report input failures as BAD_QUERY with this fixed message instead of VALIDATION. */
  readonly badQuery?: string
  /** Treat a missing/invalid JSON body as `{}`. */
  readonly optionalBody?: boolean
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toApiHandler<S extends Schema.Constraint, A>(cap: Capability<S, A>, opts: ApiOptions): (ctx: any) => Promise<Response> {
  const from = opts.from ?? "body"
  return withAuthApiHandler(opts.op, async ({ request, params }: { request: Request; params?: Record<string, string> }) => {
    let raw: Record<string, unknown> = {}
    if (from === "query") {
      const sp = new URL(request.url).searchParams
      raw = opts.query ? opts.query(sp) : Object.fromEntries(sp.entries())
    } else if (from === "body") {
      raw = opts.optionalBody ? await request.json().catch(() => ({})) : await request.json()
    }

    if (opts.param) {
      const value = Number(params?.[opts.param.name])
      if (Number.isNaN(value)) throw new AppError("INVALID_ID", `Invalid ${opts.param.label} ID`)
      raw = { ...raw, [opts.param.key ?? "id"]: value }
    }

    const input = opts.badQuery
      ? decodeInput(cap.contract.input, raw, "BAD_QUERY", opts.badQuery)
      : decodeInput(cap.contract.input, raw)
    return jsonResponse(await runCapability(cap, input), opts.status ?? 200)
  })
}
