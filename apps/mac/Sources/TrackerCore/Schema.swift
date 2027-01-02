/// The same tables as the web app, so its data loads as is. Never edit a
/// released step: append a new one. `PRAGMA user_version` counts applied steps.
enum Schema {
    /// App tables, parents first.
    static let tables = [
        "categories", "recurring_rules", "transactions", "investment_snapshots", "budgets", "bank_imports",
        "accounts", "holdings", "net_worth_snapshots", "account_valuations", "asset_transfers",
        "market_quotes", "gazette_articles",
    ]

    static let migrations = [v1]

    static func migrate(_ db: SQLiteDatabase) throws {
        let version = try db.query("PRAGMA user_version").first?.int("user_version") ?? 0
        for (index, script) in migrations.enumerated() where index >= version {
            try db.transaction {
                try db.execute(script: script)
                try db.execute(script: "PRAGMA user_version = \(index + 1)")
            }
        }
    }

    static func needsMigration(_ db: SQLiteDatabase) throws -> Bool {
        let version = try db.query("PRAGMA user_version").first?.int("user_version") ?? 0
        return version > 0 && version < migrations.count
    }

    private static let v1 = #"""
    CREATE TABLE "bank_imports" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "filename" text NOT NULL,
      "imported_at" text DEFAULT (current_timestamp) NOT NULL,
      "row_count" integer,
      "status" text DEFAULT 'pending' NOT NULL
    );
    CREATE TABLE "categories" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "name" text NOT NULL,
      "color" text,
      "icon" text,
      "created_at" text DEFAULT (current_timestamp) NOT NULL
    );
    CREATE UNIQUE INDEX "categories_name_unique" ON "categories" ("name");
    CREATE TABLE "investment_snapshots" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "date" text NOT NULL,
      "total_value" integer NOT NULL,
      "note" text,
      "created_at" text DEFAULT (current_timestamp) NOT NULL
    );
    CREATE TABLE "recurring_rules" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "type" text NOT NULL,
      "amount" integer NOT NULL,
      "description" text,
      "category_id" integer,
      "frequency" text NOT NULL,
      "start_date" text NOT NULL,
      "end_date" text,
      "is_active" integer DEFAULT true NOT NULL,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON UPDATE no action ON DELETE no action
    );
    CREATE TABLE "transactions" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "type" text NOT NULL,
      "amount" integer NOT NULL,
      "description" text,
      "date" text NOT NULL,
      "category_id" integer,
      "recurring_id" integer,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      "updated_at" text DEFAULT (current_timestamp) NOT NULL,
      FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON UPDATE no action ON DELETE no action,
      FOREIGN KEY ("recurring_id") REFERENCES "recurring_rules"("id") ON UPDATE no action ON DELETE no action
    );

    CREATE UNIQUE INDEX "uniq_recurring_date" ON "transactions" ("recurring_id","date");
    CREATE INDEX "idx_transactions_date" ON "transactions" ("date");
    CREATE INDEX "idx_transactions_category_id" ON "transactions" ("category_id");
    CREATE INDEX "idx_transactions_type" ON "transactions" ("type");
    CREATE TABLE "budgets" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "category_id" integer NOT NULL,
      "amount" integer NOT NULL,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      "updated_at" text DEFAULT (current_timestamp) NOT NULL,
      FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON UPDATE no action ON DELETE no action
    );
    CREATE UNIQUE INDEX "budgets_category_id_unique" ON "budgets" ("category_id");
    CREATE TABLE "account_valuations" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "account_id" integer NOT NULL,
      "date" text NOT NULL,
      "value" integer NOT NULL,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON UPDATE no action ON DELETE no action
    );
    CREATE UNIQUE INDEX "uniq_account_valuation_date" ON "account_valuations" ("account_id","date");
    CREATE INDEX "idx_account_valuations_date" ON "account_valuations" ("date");
    CREATE TABLE "accounts" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "name" text NOT NULL,
      "kind" text NOT NULL,
      "type" text NOT NULL,
      "valuation" text DEFAULT 'manual' NOT NULL,
      "current_value" integer DEFAULT 0 NOT NULL,
      "institution" text,
      "color" text,
      "icon" text,
      "is_active" integer DEFAULT true NOT NULL,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      "updated_at" text DEFAULT (current_timestamp) NOT NULL
    );
    CREATE INDEX "idx_accounts_kind" ON "accounts" ("kind");
    CREATE INDEX "idx_accounts_type" ON "accounts" ("type");
    CREATE TABLE "asset_transfers" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "date" text NOT NULL,
      "from_account_id" integer,
      "to_account_id" integer,
      "amount" integer NOT NULL,
      "note" text,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      FOREIGN KEY ("from_account_id") REFERENCES "accounts"("id") ON UPDATE no action ON DELETE no action,
      FOREIGN KEY ("to_account_id") REFERENCES "accounts"("id") ON UPDATE no action ON DELETE no action
    );
    CREATE INDEX "idx_asset_transfers_date" ON "asset_transfers" ("date");
    CREATE INDEX "idx_asset_transfers_from" ON "asset_transfers" ("from_account_id");
    CREATE INDEX "idx_asset_transfers_to" ON "asset_transfers" ("to_account_id");
    CREATE TABLE "holdings" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "account_id" integer NOT NULL,
      "symbol" text,
      "name" text NOT NULL,
      "quantity" real,
      "cost_basis" integer,
      "market_value" integer DEFAULT 0 NOT NULL,
      "created_at" text DEFAULT (current_timestamp) NOT NULL,
      "updated_at" text DEFAULT (current_timestamp) NOT NULL,
      FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON UPDATE no action ON DELETE no action
    );
    CREATE INDEX "idx_holdings_account_id" ON "holdings" ("account_id");
    CREATE TABLE "net_worth_snapshots" (
      "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      "date" text NOT NULL,
      "total_assets" integer NOT NULL,
      "total_liabilities" integer NOT NULL,
      "net_worth" integer NOT NULL,
      "note" text,
      "created_at" text DEFAULT (current_timestamp) NOT NULL
    );
    CREATE UNIQUE INDEX "uniq_net_worth_date" ON "net_worth_snapshots" ("date");
    ALTER TABLE "asset_transfers" ADD "transaction_id" integer REFERENCES transactions(id);
    ALTER TABLE "transactions" ADD "split_group" integer;
    CREATE INDEX "idx_transactions_split_group" ON "transactions" ("split_group");

    CREATE TABLE "gazette_articles" (
      "id" integer PRIMARY KEY AUTOINCREMENT,
      "symbol" text NOT NULL,
      "name" text NOT NULL,
      "date" text NOT NULL,
      "change_pct" real NOT NULL,
      "position_value" integer,
      "headline" text NOT NULL,
      "dek" text NOT NULL,
      "body" text NOT NULL,
      "explained" integer NOT NULL,
      "sources" text DEFAULT '[]' NOT NULL,
      "locale" text DEFAULT 'fr' NOT NULL,
      "model" text,
      "created_at" text DEFAULT (current_timestamp) NOT NULL
    );
    CREATE TABLE "market_quotes" (
      "id" integer PRIMARY KEY AUTOINCREMENT,
      "symbol" text NOT NULL,
      "date" text NOT NULL,
      "name" text,
      "currency" text,
      "close" real NOT NULL,
      "previous_close" real NOT NULL,
      "change_pct" real NOT NULL,
      "created_at" text DEFAULT (current_timestamp) NOT NULL
    );
    CREATE UNIQUE INDEX "uniq_gazette_symbol_date" ON "gazette_articles" ("symbol","date");
    CREATE INDEX "idx_gazette_date" ON "gazette_articles" ("date");
    CREATE UNIQUE INDEX "uniq_market_quote_symbol_date" ON "market_quotes" ("symbol","date");
    CREATE INDEX "idx_market_quotes_date" ON "market_quotes" ("date");
    """#
}
