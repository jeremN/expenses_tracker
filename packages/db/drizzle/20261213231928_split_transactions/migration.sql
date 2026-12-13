-- drizzle-kit 1.0 also proposed rebuilding `budgets` and `categories` here, only to
-- turn their unique indexes into inline UNIQUE constraints. Same guarantee, so it is
-- left out: D1 ignores PRAGMA foreign_keys=OFF, which makes dropping a referenced
-- table unsafe. The snapshot records the 1.0 notation so later generates stay clean.
ALTER TABLE `transactions` ADD `split_group` integer;--> statement-breakpoint
CREATE INDEX `idx_transactions_split_group` ON `transactions` (`split_group`);
