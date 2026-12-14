CREATE TABLE `gazette_articles` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`symbol` text NOT NULL,
	`name` text NOT NULL,
	`date` text NOT NULL,
	`change_pct` real NOT NULL,
	`position_value` integer,
	`headline` text NOT NULL,
	`dek` text NOT NULL,
	`body` text NOT NULL,
	`explained` integer NOT NULL,
	`sources` text DEFAULT '[]' NOT NULL,
	`locale` text DEFAULT 'fr' NOT NULL,
	`model` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `market_quotes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`symbol` text NOT NULL,
	`date` text NOT NULL,
	`name` text,
	`currency` text,
	`close` real NOT NULL,
	`previous_close` real NOT NULL,
	`change_pct` real NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uniq_gazette_symbol_date` ON `gazette_articles` (`symbol`,`date`);--> statement-breakpoint
CREATE INDEX `idx_gazette_date` ON `gazette_articles` (`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `uniq_market_quote_symbol_date` ON `market_quotes` (`symbol`,`date`);--> statement-breakpoint
CREATE INDEX `idx_market_quotes_date` ON `market_quotes` (`date`);