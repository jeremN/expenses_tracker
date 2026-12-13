import { Effect, Schema } from "effect"
import {
  getTransactions,
  countTransactions,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from "@tracker/db"
import { createTransactionSchema, transactionTypeSchema, updateTransactionSchema } from "@tracker/shared"
import { defineContract, implement, orNotFound, query, withId } from "./core"
import { IdInput, MonthString, PositiveInt } from "./inputs"

const NonNegativeInt = Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))

export const TransactionFilters = Schema.Struct({
  month: Schema.optionalKey(MonthString),
  categoryId: Schema.optionalKey(PositiveInt),
  type: Schema.optionalKey(transactionTypeSchema),
  search: Schema.optionalKey(Schema.String),
  limit: Schema.optionalKey(PositiveInt),
  offset: Schema.optionalKey(NonNegativeInt),
})

export const listTransactions = implement(
  defineContract({
    name: "list_transactions",
    description: "List transactions, newest first. Filter by month (YYYY-MM), categoryId, type, or search text. Amounts are positive cents.",
    input: TransactionFilters,
  }),
  (filters) =>
    query((db) => getTransactions(db, filters)).pipe(
      Effect.map((rows) => rows.map((row) => ({ ...row.transactions, category: row.categories }))),
    ),
)

export const countTransactionsCap = implement(
  defineContract({ name: "count_transactions", description: "Count transactions matching the same filters as list_transactions.", input: TransactionFilters }),
  (filters) => query((db) => countTransactions(db, filters)).pipe(Effect.map((row) => row?.value ?? 0)),
)

export const getTransaction = implement(
  defineContract({ name: "get_transaction", description: "Get one transaction with its category.", input: IdInput }),
  ({ id }) =>
    query((db) => getTransactionById(db, id)).pipe(
      Effect.flatMap(orNotFound("Transaction not found")),
      Effect.map((row) => ({ ...row.transactions, category: row.categories })),
    ),
)

export const createTransactionCap = implement(
  defineContract({
    name: "create_transaction",
    description: "Record an income or expense. amount is positive cents; date is YYYY-MM-DD.",
    input: createTransactionSchema,
    mutates: true,
  }),
  (input) => query((db) => createTransaction(db, input)),
)

export const updateTransactionCap = implement(
  defineContract({ name: "update_transaction", description: "Update a transaction's fields.", input: withId(updateTransactionSchema), mutates: true }),
  ({ id, ...rest }) => query((db) => updateTransaction(db, id, rest)).pipe(Effect.flatMap(orNotFound("Transaction not found"))),
)

export const deleteTransactionCap = implement(
  defineContract({ name: "delete_transaction", description: "Delete a transaction.", input: IdInput, mutates: true }),
  ({ id }) =>
    query((db) => deleteTransaction(db, id)).pipe(
      Effect.flatMap(orNotFound("Transaction not found")),
      Effect.as({ success: true as const }),
    ),
)

export const transactionCapabilities = [
  listTransactions, countTransactionsCap, getTransaction, createTransactionCap, updateTransactionCap, deleteTransactionCap,
]
