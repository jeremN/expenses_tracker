import { Effect, Schema } from "effect"
import {
  getRecurringRules,
  getRecurringRuleById,
  createRecurringRule,
  updateRecurringRule,
  deleteRecurringRule,
} from "@tracker/db"
import { createRecurringRuleSchema, updateRecurringRuleSchema } from "@tracker/shared"
import { generateMissing } from "~/server/effect/programs/recurring"
import { defineContract, implement, orNotFound, query, withId } from "./core"
import { Empty, IdInput } from "./inputs"

export const listRecurringRules = implement(
  defineContract({ name: "list_recurring_rules", description: "List recurring rules with their categories.", input: Empty }),
  () => query((db) => getRecurringRules(db)),
)

export const getRecurringRule = implement(
  defineContract({ name: "get_recurring_rule", description: "Get one recurring rule.", input: IdInput }),
  ({ id }) => query((db) => getRecurringRuleById(db, id)).pipe(Effect.flatMap(orNotFound("Recurring rule not found"))),
)

export const createRecurringRuleCap = implement(
  defineContract({
    name: "create_recurring_rule",
    description: "Create a weekly/monthly/yearly recurring income or expense (amount in cents).",
    input: createRecurringRuleSchema,
    mutates: true,
  }),
  (input) => query((db) => createRecurringRule(db, input)),
)

export const updateRecurringRuleCap = implement(
  defineContract({
    name: "update_recurring_rule",
    description: "Update a recurring rule; set isActive to pause or resume it.",
    input: withId(Schema.Struct({ ...updateRecurringRuleSchema.fields, isActive: Schema.optionalKey(Schema.Boolean) })),
    mutates: true,
  }),
  ({ id, ...rest }) => query((db) => updateRecurringRule(db, id, rest)).pipe(Effect.flatMap(orNotFound("Recurring rule not found"))),
)

export const deleteRecurringRuleCap = implement(
  defineContract({ name: "delete_recurring_rule", description: "Deactivate a recurring rule (generated transactions are kept).", input: IdInput, mutates: true }),
  ({ id }) =>
    query((db) => deleteRecurringRule(db, id)).pipe(
      Effect.flatMap(orNotFound("Recurring rule not found")),
      Effect.as({ success: true as const }),
    ),
)

export const generateRecurringCap = implement(
  defineContract({
    name: "generate_recurring_transactions",
    description: "Create any transactions due from active recurring rules up to today. Returns how many were created.",
    input: Empty,
    mutates: true,
  }),
  () => generateMissing.pipe(Effect.map((generated) => ({ generated }))),
)

export const recurringCapabilities = [
  listRecurringRules, getRecurringRule, createRecurringRuleCap, updateRecurringRuleCap, deleteRecurringRuleCap, generateRecurringCap,
]
