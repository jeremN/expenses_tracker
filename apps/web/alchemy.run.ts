import "varlock/auto-load";
import { ENV } from "varlock/env";
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";

// v2 runs on its own database. The v1 database is named
// "expenses-tracker-db": never reuse that name here, or Alchemy would adopt
// (and migrate) it. v1 data is carried over with scripts/copy-v1-data.sh.
export const V2_DATABASE_NAME = "expenses-tracker-v2-db";

export default Alchemy.Stack(
  "expenses-tracker",
  {
    providers: Cloudflare.providers(),
    // State lives in a small Worker on the user's Cloudflare account, so a
    // deploy from any machine (or a fresh container) sees the same resources.
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const db = yield* Cloudflare.D1.Database("db", {
      name: V2_DATABASE_NAME,
      migrations: "../../packages/db/drizzle",
    });

    // Values come from .env.schema (validated by varlock). The dev-only auth
    // bypass is deliberately never deployed.
    const app = yield* Cloudflare.Website.Vite("web", {
      rootDir: ".",
      env: {
        expenses_tracker_db: db,
        CF_ACCESS_TEAM_DOMAIN: ENV.CF_ACCESS_TEAM_DOMAIN,
        CF_ACCESS_AUD: ENV.CF_ACCESS_AUD,
      },
    });

    return { url: app.url, database: db.databaseName };
  }),
);
