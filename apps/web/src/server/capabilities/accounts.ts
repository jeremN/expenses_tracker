import { Effect, Schema } from "effect"
import {
  getAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  reconcileAccount,
  getAccountValuations,
  getHoldings,
  createHolding,
  updateHolding,
  deleteHolding,
} from "@tracker/db"
import {
  createAccountSchema,
  updateAccountSchema,
  reconcileAccountSchema,
  createHoldingSchema,
  updateHoldingSchema,
} from "@tracker/shared"
import { defineContract, implement, orNotFound, query, withId } from "./core"
import { Empty, IdInput, PositiveInt } from "./inputs"

const today = () => new Date().toISOString().slice(0, 10)

export const listAccounts = implement(
  defineContract({ name: "list_accounts", description: "List all accounts (assets and liabilities) with current values in cents.", input: Empty }),
  () => query((db) => getAccounts(db)),
)

export const createAccountCap = implement(
  defineContract({ name: "create_account", description: "Create an account. currentValue is in cents.", input: createAccountSchema, mutates: true }),
  (input) => query((db) => createAccount(db, input)),
)

export const updateAccountCap = implement(
  defineContract({ name: "update_account", description: "Update an account's fields.", input: withId(updateAccountSchema), mutates: true }),
  ({ id, ...rest }) => query((db) => updateAccount(db, id, rest)).pipe(Effect.flatMap(orNotFound("Account not found"))),
)

export const deleteAccountCap = implement(
  defineContract({ name: "delete_account", description: "Delete an account with its holdings and valuation history.", input: IdInput, mutates: true }),
  ({ id }) =>
    query((db) => deleteAccount(db, id)).pipe(
      Effect.flatMap(orNotFound("Account not found")),
      Effect.as({ success: true as const }),
    ),
)

export const reconcileAccountCap = implement(
  defineContract({
    name: "reconcile_account",
    description: "Set an account's observed balance (cents) on a date. Cash-flow accounts book the difference as a Reconciliation transaction.",
    input: withId(reconcileAccountSchema),
    mutates: true,
  }),
  ({ id, value, date, note }) =>
    query((db) => reconcileAccount(db, id, { value, date: date ?? today(), note })).pipe(
      Effect.flatMap(orNotFound("Account not found")),
    ),
)

export const listAccountValuations = implement(
  defineContract({
    name: "list_account_valuations",
    description: "An account's recorded balances over time, newest first.",
    input: Schema.Struct({ accountId: PositiveInt, limit: Schema.optionalKey(PositiveInt) }),
  }),
  ({ accountId, limit }) => query((db) => getAccountValuations(db, accountId, limit ?? 60)),
)

export const listHoldings = implement(
  defineContract({ name: "list_holdings", description: "List the holdings (positions) of a tracked account.", input: Schema.Struct({ accountId: PositiveInt }) }),
  ({ accountId }) => query((db) => getHoldings(db, accountId)),
)

export const createHoldingCap = implement(
  defineContract({ name: "create_holding", description: "Add a holding to a tracked account; the account value is recomputed.", input: createHoldingSchema, mutates: true }),
  (input) => query((db) => createHolding(db, input)),
)

export const updateHoldingCap = implement(
  defineContract({ name: "update_holding", description: "Update a holding; the account value is recomputed.", input: withId(updateHoldingSchema), mutates: true }),
  ({ id, ...rest }) => query((db) => updateHolding(db, id, rest)).pipe(Effect.flatMap(orNotFound("Holding not found"))),
)

export const deleteHoldingCap = implement(
  defineContract({ name: "delete_holding", description: "Delete a holding; the account value is recomputed.", input: IdInput, mutates: true }),
  ({ id }) =>
    query((db) => deleteHolding(db, id)).pipe(
      Effect.flatMap(orNotFound("Holding not found")),
      Effect.as({ success: true as const }),
    ),
)

export const accountCapabilities = [
  listAccounts, createAccountCap, updateAccountCap, deleteAccountCap, reconcileAccountCap,
  listAccountValuations, listHoldings, createHoldingCap, updateHoldingCap, deleteHoldingCap,
]
