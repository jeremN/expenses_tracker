import { Schema } from "effect"

// --- Reusable checked schemas ---
const PositiveInt = Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))
const NonNegativeInt = Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))
const NonNegativeNumber = Schema.Number.check(Schema.isGreaterThanOrEqualTo(0))
const DateString = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/))
const MonthString = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}$/))
const YearString = Schema.String.check(Schema.isPattern(/^\d{4}$/))
const HexColor = Schema.String.check(Schema.isPattern(/^#[0-9a-fA-F]{6}$/))
const Name1to50 = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(50))
const Name1to80 = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80))
const StrMax80 = Schema.String.check(Schema.isMaxLength(80))
const StrMax20 = Schema.String.check(Schema.isMaxLength(20))
const StrMax200 = Schema.String.check(Schema.isMaxLength(200))

// --- Enum-like types ---
export const transactionTypeSchema = Schema.Literals(["income", "expense"])
export const frequencySchema = Schema.Literals(["weekly", "monthly", "yearly"])
export const accountKindSchema = Schema.Literals(["asset", "liability"])
export const accountTypeSchema = Schema.Literals([
  "cash", "checking", "savings", "brokerage", "retirement",
  "real_estate", "crypto", "vehicle", "loan", "credit_card", "other",
])
export const accountValuationSchema = Schema.Literals(["manual", "tracked"])

// --- Transaction ---
export const createTransactionSchema = Schema.Struct({
  type: transactionTypeSchema,
  amount: PositiveInt,
  description: Schema.optionalKey(Schema.String),
  date: DateString,
  categoryId: Schema.optionalKey(PositiveInt),
})

export const updateTransactionSchema = Schema.Struct({
  type: Schema.optionalKey(transactionTypeSchema),
  amount: Schema.optionalKey(PositiveInt),
  description: Schema.optionalKey(Schema.String),
  date: Schema.optionalKey(DateString),
  categoryId: Schema.optionalKey(PositiveInt),
})

/**
 * Split one transaction into 2–10 parts, each with its own category. The
 * amounts must add up to the original amount exactly (checked server-side
 * against the stored row).
 */
export const splitTransactionSchema = Schema.Struct({
  parts: Schema.Array(
    Schema.Struct({ categoryId: PositiveInt, amount: PositiveInt }),
  ).check(Schema.isMinLength(2), Schema.isMaxLength(10)),
})

// --- Category ---
export const createCategorySchema = Schema.Struct({
  name: Name1to50,
  color: Schema.optionalKey(HexColor),
  icon: Schema.optionalKey(Schema.String),
})

export const updateCategorySchema = Schema.Struct({
  name: Schema.optionalKey(Name1to50),
  color: Schema.optionalKey(HexColor),
  icon: Schema.optionalKey(Schema.String),
})

// --- Recurring Rule ---
export const createRecurringRuleSchema = Schema.Struct({
  type: transactionTypeSchema,
  amount: PositiveInt,
  description: Schema.optionalKey(Schema.String),
  categoryId: Schema.optionalKey(PositiveInt),
  frequency: frequencySchema,
  startDate: DateString,
  endDate: Schema.optionalKey(DateString),
})

export const updateRecurringRuleSchema = Schema.Struct({
  type: Schema.optionalKey(transactionTypeSchema),
  amount: Schema.optionalKey(PositiveInt),
  description: Schema.optionalKey(Schema.String),
  categoryId: Schema.optionalKey(PositiveInt),
  frequency: Schema.optionalKey(frequencySchema),
  startDate: Schema.optionalKey(DateString),
  endDate: Schema.optionalKey(DateString),
})

// --- Investment Snapshot ---
export const createInvestmentSnapshotSchema = Schema.Struct({
  date: DateString,
  totalValue: PositiveInt,
  note: Schema.optionalKey(Schema.String),
})

// --- Budget ---
export const upsertBudgetSchema = Schema.Struct({
  categoryId: PositiveInt,
  amount: PositiveInt,
})

// --- Account ---
export const createAccountSchema = Schema.Struct({
  name: Name1to80,
  kind: accountKindSchema,
  type: accountTypeSchema,
  valuation: Schema.optionalKey(accountValuationSchema),
  currentValue: NonNegativeInt,
  institution: Schema.optionalKey(StrMax80),
  color: Schema.optionalKey(HexColor),
  icon: Schema.optionalKey(Schema.String),
  isActive: Schema.optionalKey(Schema.Boolean),
})

export const updateAccountSchema = Schema.Struct({
  name: Schema.optionalKey(Name1to80),
  kind: Schema.optionalKey(accountKindSchema),
  type: Schema.optionalKey(accountTypeSchema),
  valuation: Schema.optionalKey(accountValuationSchema),
  currentValue: Schema.optionalKey(NonNegativeInt),
  institution: Schema.optionalKey(StrMax80),
  color: Schema.optionalKey(HexColor),
  icon: Schema.optionalKey(Schema.String),
  isActive: Schema.optionalKey(Schema.Boolean),
})

// --- Holding ---
export const createHoldingSchema = Schema.Struct({
  accountId: PositiveInt,
  name: Name1to80,
  symbol: Schema.optionalKey(StrMax20),
  quantity: Schema.optionalKey(NonNegativeNumber),
  costBasis: Schema.optionalKey(NonNegativeInt),
  marketValue: NonNegativeInt,
})

export const updateHoldingSchema = Schema.Struct({
  name: Schema.optionalKey(Name1to80),
  symbol: Schema.optionalKey(StrMax20),
  quantity: Schema.optionalKey(NonNegativeNumber),
  costBasis: Schema.optionalKey(NonNegativeInt),
  marketValue: Schema.optionalKey(NonNegativeInt),
})

// --- Net Worth Snapshot ---
export const createNetWorthSnapshotSchema = Schema.Struct({
  date: Schema.optionalKey(DateString),
  note: Schema.optionalKey(Schema.String),
})

// --- Reconcile ---
export const reconcileAccountSchema = Schema.Struct({
  value: NonNegativeInt,
  date: Schema.optionalKey(DateString),
  note: Schema.optionalKey(Schema.String),
})

// --- Transfer ---
export const createTransferSchema = Schema.Struct({
  amount: PositiveInt,
  date: Schema.optionalKey(DateString),
  fromAccountId: Schema.optionalKey(Schema.NullOr(PositiveInt)),
  toAccountId: Schema.optionalKey(Schema.NullOr(PositiveInt)),
  note: Schema.optionalKey(StrMax200),
  countAsCashFlow: Schema.optionalKey(Schema.Boolean),
}).check(
  Schema.makeFilter((d) => {
    if (d.fromAccountId == null && d.toAccountId == null) {
      return { path: ["fromAccountId"], issue: "A transfer needs at least one account" }
    }
    return undefined
  }),
  Schema.makeFilter((d) => {
    if (d.fromAccountId != null && d.fromAccountId === d.toAccountId) {
      return { path: ["toAccountId"], issue: "From and to must be different accounts" }
    }
    return undefined
  }),
)

// --- Query ---
export const monthQuerySchema = Schema.Struct({
  month: Schema.optionalKey(MonthString),
})

export const yearQuerySchema = Schema.Struct({
  year: Schema.optionalKey(YearString),
})

export const dateRangeQuerySchema = Schema.Struct({
  from: Schema.optionalKey(MonthString),
  to: Schema.optionalKey(MonthString),
})

// --- safeParse compatibility layer ---
type SafeParseSuccess<T> = { success: true; data: T }
type SafeParseFailure = { success: false; error: { issues: Array<{ message: string; path?: Array<string | number> }> } }
type SafeParseResult<T> = SafeParseSuccess<T> | SafeParseFailure

export function safeParse<S extends Schema.Constraint>(
  schema: S,
  input: unknown,
): SafeParseResult<S["Type"]> {
  const result = Schema.decodeUnknownResult(schema as any)(input)
  if (result._tag === "Success") {
    return { success: true, data: result.success }
  }
  const issues = extractIssues(result.failure.issue)
  return {
    success: false,
    error: { issues: issues.length > 0 ? issues : [{ message: "Validation failed" }] },
  }
}

function extractIssues(
  issue: any,
  path: Array<string | number> = [],
): Array<{ message: string; path?: Array<string | number> }> {
  const results: Array<{ message: string; path?: Array<string | number> }> = []
  if (issue._tag === "Pointer") {
    let childPath = path
    if (Array.isArray(issue.path)) {
      childPath = [...path, ...issue.path]
    } else {
      const key = issue.path?.key ?? issue.path?.index
      if (key != null) childPath = [...path, key]
    }
    results.push(...extractIssues(issue.issue, childPath))
  } else if (issue._tag === "Composite") {
    for (const sub of issue.issues ?? []) {
      results.push(...extractIssues(sub, path))
    }
  } else {
    const msg = issue.message ?? issue.description ?? "Invalid value"
    results.push({ message: msg, path: path.length > 0 ? path : undefined })
  }
  return results
}
