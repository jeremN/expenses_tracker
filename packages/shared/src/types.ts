import type {
  createTransactionSchema,
  updateTransactionSchema,
  createCategorySchema,
  updateCategorySchema,
  createRecurringRuleSchema,
  updateRecurringRuleSchema,
  createInvestmentSnapshotSchema,
  upsertBudgetSchema,
  createAccountSchema,
  updateAccountSchema,
  createHoldingSchema,
  updateHoldingSchema,
  createNetWorthSnapshotSchema,
  reconcileAccountSchema,
  createTransferSchema,
} from './validators'

export type CreateTransaction = typeof createTransactionSchema.Type
export type UpdateTransaction = typeof updateTransactionSchema.Type
export type CreateCategory = typeof createCategorySchema.Type
export type UpdateCategory = typeof updateCategorySchema.Type
export type CreateRecurringRule = typeof createRecurringRuleSchema.Type
export type UpdateRecurringRule = typeof updateRecurringRuleSchema.Type
export type CreateInvestmentSnapshot = typeof createInvestmentSnapshotSchema.Type
export type UpsertBudget = typeof upsertBudgetSchema.Type
export type CreateAccount = typeof createAccountSchema.Type
export type UpdateAccount = typeof updateAccountSchema.Type
export type CreateHolding = typeof createHoldingSchema.Type
export type UpdateHolding = typeof updateHoldingSchema.Type
export type CreateNetWorthSnapshot = typeof createNetWorthSnapshotSchema.Type
export type ReconcileAccount = typeof reconcileAccountSchema.Type
export type CreateTransfer = typeof createTransferSchema.Type

export type TransactionType = 'income' | 'expense'
export type Frequency = 'weekly' | 'monthly' | 'yearly'
export type ImportStatus = 'pending' | 'completed' | 'partial'

export interface Transaction {
  id: number
  type: TransactionType
  amount: number
  description: string | null
  date: string
  categoryId: number | null
  recurringId: number | null
  /** Shared by the parts of a split purchase (the id of the row that was split). */
  splitGroup: number | null
  createdAt: string
  updatedAt: string
  category?: Category | null
}

export interface Category {
  id: number
  name: string
  color: string | null
  icon: string | null
  createdAt: string
}

export interface RecurringRule {
  id: number
  type: TransactionType
  amount: number
  description: string | null
  categoryId: number | null
  frequency: Frequency
  startDate: string
  endDate: string | null
  isActive: boolean
  createdAt: string
  category?: Category | null
}

export interface InvestmentSnapshot {
  id: number
  date: string
  totalValue: number
  note: string | null
  createdAt: string
}

export interface MonthlySummary {
  month: string
  income: number
  expenses: number
  balance: number
}

export interface CategoryBreakdown {
  categoryId: number
  categoryName: string
  categoryColor: string | null
  total: number
  percentage: number
}

export interface Budget {
  id: number
  categoryId: number
  amount: number
  createdAt: string
  updatedAt: string
}

export interface BudgetOverviewItem {
  categoryId: number
  categoryName: string
  categoryColor: string | null
  budget: number | null
  spent: number
}

export type AccountKind = 'asset' | 'liability'
export type AccountType =
  | 'cash' | 'checking' | 'savings' | 'brokerage' | 'retirement'
  | 'real_estate' | 'crypto' | 'vehicle' | 'loan' | 'credit_card' | 'other'
export type AccountValuation = 'manual' | 'tracked'

export interface Account {
  id: number
  name: string
  kind: AccountKind
  type: AccountType
  valuation: AccountValuation
  currentValue: number
  institution: string | null
  color: string | null
  icon: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface NetWorthTotals {
  totalAssets: number
  totalLiabilities: number
}

export interface Holding {
  id: number
  accountId: number
  symbol: string | null
  name: string
  quantity: number | null
  costBasis: number | null
  marketValue: number
  createdAt: string
  updatedAt: string
}

export interface NetWorthSnapshot {
  id: number
  date: string
  totalAssets: number
  totalLiabilities: number
  netWorth: number
  note: string | null
  createdAt: string
}

export interface NetWorthSummary extends NetWorthTotals {
  netWorth: number
  accounts: Account[]
}

export interface AssetTransfer {
  id: number
  date: string
  fromAccountId: number | null
  toAccountId: number | null
  amount: number
  note: string | null
  transactionId: number | null
  createdAt: string
}

export interface AccountValuationEntry {
  id: number
  accountId: number
  date: string
  value: number
  createdAt: string
}
