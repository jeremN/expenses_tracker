import { Context, Data, Effect, Layer } from "effect";
import { drizzle } from "drizzle-orm/d1";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { env } from "cloudflare:workers";
import type { AccessUser } from "../access";
import { verifyAccessJwt } from "../access";

export class UnauthorizedError extends Data.TaggedError("UnauthorizedError")<{
  readonly message: string;
}> {}

class DbService extends Context.Service<DbService, DrizzleD1Database>()(
  "DbService",
) {}

class AuthService extends Context.Service<
  AuthService,
  {
    readonly requireUser: (
      request: Request,
    ) => Effect.Effect<AccessUser, UnauthorizedError>;
  }
>()("AuthService") {}

export { DbService, AuthService };

export const DbServiceLive = Layer.sync(DbService, () =>
  drizzle(env.expenses_tracker_db),
);

export const AuthServiceLive = Layer.succeed(AuthService, {
  requireUser: (request: Request) =>
    Effect.gen(function* () {
      if (import.meta.env.DEV) {
        const devEmail = (env as any).CF_ACCESS_DEV_USER_EMAIL;
        if (devEmail) {
          return {
            email: devEmail,
            sub: `dev:${devEmail}`,
            raw: { email: devEmail, sub: `dev:${devEmail}` },
          } as AccessUser;
        }
      }
      const user = yield* Effect.tryPromise({
        try: () => verifyAccessJwt(request),
        catch: () => new UnauthorizedError({ message: "JWT verification failed" }),
      });
      if (!user) {
        return yield* Effect.fail(
          new UnauthorizedError({ message: "Access JWT missing or invalid" }),
        );
      }
      return user;
    }),
});

export const RuntimeLayer = Layer.merge(DbServiceLive, AuthServiceLive);
