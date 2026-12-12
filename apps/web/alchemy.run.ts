import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";

export default Effect.gen(function* () {
  const db = yield* Cloudflare.D1.Database("expenses-tracker-db", {
    migrations: "../../packages/db/drizzle",
  });

  const app = yield* Cloudflare.Website.Vite("expenses-tracker-v2", {
    rootDir: ".",
    env: {
      expenses_tracker_db: db,
      CF_ACCESS_TEAM_DOMAIN: "jeremn-code.cloudflareaccess.com",
      CF_ACCESS_AUD:
        "2b47eb3fbc9d7ac058f2d5851c07b44d5d57ed51af30ab1dbce2835579e46a03",
    },
  });

  return { db, app };
});
