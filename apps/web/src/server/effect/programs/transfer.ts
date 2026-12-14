import { Effect } from "effect"
import { createTransfer, deleteTransfer } from "@tracker/db"
import { NotFoundError, ValidationError } from "@tracker/shared"
import { DbService } from "../services"

export const create = (data: {
  amount: number
  date?: string | null
  fromAccountId?: number | null
  toAccountId?: number | null
  note?: string | null
  countAsCashFlow?: boolean | null
}) =>
  Effect.gen(function* () {
    const db = yield* DbService
    const result = yield* Effect.tryPromise(() =>
      createTransfer(db, {
        amount: data.amount,
        date: data.date ?? new Date().toISOString().slice(0, 10),
        fromAccountId: data.fromAccountId ?? undefined,
        toAccountId: data.toAccountId ?? undefined,
        note: data.note ?? undefined,
        countAsCashFlow: data.countAsCashFlow ?? undefined,
      }),
    )
    if (!result.ok) {
      if (result.reason === "not_found")
        return yield* Effect.fail(
          new NotFoundError({ message: "Account not found" }),
        )
      if (result.reason === "tracked_leg")
        return yield* Effect.fail(
          new ValidationError({
            message:
              "Transfers are only allowed on manually-valued accounts",
          }),
        )
      return yield* Effect.fail(
        new ValidationError({
          message: "A transfer needs at least one account",
        }),
      )
    }
    return result.transfer
  })

export const remove = (id: number) =>
  Effect.gen(function* () {
    const db = yield* DbService
    const result = yield* Effect.tryPromise(() => deleteTransfer(db, id))
    if (!result) {
      return yield* Effect.fail(
        new NotFoundError({ message: "Transfer not found" }),
      )
    }
    return result
  })
