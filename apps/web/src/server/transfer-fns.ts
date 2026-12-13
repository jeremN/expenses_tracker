import { createServerFn } from "@tanstack/react-start"
import { Effect } from "effect"
import { z } from "zod"
import { getDB } from "~/server/db"
import { deleteTransfer } from "@tracker/db"
import { createTransferSchema, assertFound, AppError } from "@tracker/shared"
import { withServerFn } from "~/server/logger"
import { sv } from "~/server/schema-validator"
import * as transferProgram from "./effect/programs/transfer"
import { RuntimeLayer } from "./effect/services"

export const createServerTransfer = createServerFn({ method: "POST" })
  .validator(sv(createTransferSchema))
  .handler(
    withServerFn("server-fn:createServerTransfer", async ({ data }) => {
      return Effect.runPromise(
        transferProgram.create(data).pipe(
          Effect.catch((e) => Effect.fail(new AppError(e._tag === "NotFoundError" ? "NOT_FOUND" : "VALIDATION", e.message))),
          Effect.provide(RuntimeLayer),
        ),
      )
    }),
  )

export const deleteServerTransfer = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number() }))
  .handler(
    withServerFn("server-fn:deleteServerTransfer", async ({ data }) => {
      assertFound(
        await deleteTransfer(getDB(), data.id),
        "Transfer not found",
      )
      return { success: true }
    }),
  )
