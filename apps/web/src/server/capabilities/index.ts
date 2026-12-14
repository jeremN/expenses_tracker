import type { Capability } from "./core"
import { categoryCapabilities } from "./categories"
import { accountCapabilities } from "./accounts"
import { transactionCapabilities } from "./transactions"
import { budgetCapabilities } from "./budgets"
import { recurringCapabilities } from "./recurring"
import { investmentCapabilities } from "./investments"
import { netWorthCapabilities } from "./net-worth"
import { statsCapabilities } from "./stats"
import { transferCapabilities } from "./transfers"
import { importCapabilities } from "./import-export"
import { gazetteCapabilities } from "./gazette"

export * from "./core"
export * from "./categories"
export * from "./accounts"
export * from "./transactions"
export * from "./budgets"
export * from "./recurring"
export * from "./investments"
export * from "./net-worth"
export * from "./stats"
export * from "./transfers"
export * from "./import-export"
export * from "./gazette"

/** Every capability, for registry-driven surfaces (MCP). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const allCapabilities: ReadonlyArray<Capability<any, unknown>> = [
  ...categoryCapabilities,
  ...accountCapabilities,
  ...transactionCapabilities,
  ...budgetCapabilities,
  ...recurringCapabilities,
  ...investmentCapabilities,
  ...netWorthCapabilities,
  ...statsCapabilities,
  ...transferCapabilities,
  ...importCapabilities,
  ...gazetteCapabilities,
]
