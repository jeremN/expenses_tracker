import "varlock/auto-load";
import { ENV } from "varlock/env";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";

export default Effect.gen(function* () {
  const db = yield* Cloudflare.D1.Database("expenses-tracker-db", {
    migrations: "../../packages/db/drizzle",
  });

  // Values come from .env.schema (validated by varlock). The dev-only auth
  // bypass is deliberately never deployed.
  const app = yield* Cloudflare.Website.Vite("expenses-tracker-v2", {
    rootDir: ".",
    env: {
      expenses_tracker_db: db,
      CF_ACCESS_TEAM_DOMAIN: ENV.CF_ACCESS_TEAM_DOMAIN,
      CF_ACCESS_AUD: ENV.CF_ACCESS_AUD,
    },
  });

  return { db, app };
});
