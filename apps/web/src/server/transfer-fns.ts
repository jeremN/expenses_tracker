import { createServerFn } from "@tanstack/react-start"
import { Schema } from "effect"
import { createTransferSchema } from "@tracker/shared"
import { withServerFn } from "~/server/logger"
import { sv } from "~/server/schema-validator"
import { runCapability, createTransferCap, deleteTransferCap } from "~/server/capabilities"

export const createServerTransfer = createServerFn({ method: "POST" })
  .validator(sv(createTransferSchema))
  .handler(withServerFn("server-fn:createServerTransfer", ({ data }) => runCapability(createTransferCap, data)))

export const deleteServerTransfer = createServerFn({ method: "POST" })
  .validator(sv(Schema.Struct({ id: Schema.Number })))
  .handler(withServerFn("server-fn:deleteServerTransfer", ({ data }) => runCapability(deleteTransferCap, data)))
