# Deploying v2

v2 deploys with [Alchemy](https://alchemy.run) to a **new** Cloudflare Worker
and a **new** D1 database (`expenses-tracker-v2-db`). The v1 app and its
database (`expenses-tracker-db`) are never touched; copying v1 data is a
separate, read-only export you run yourself.

## What gets created

| Resource | Name |
|---|---|
| D1 database | `expenses-tracker-v2-db` (all migrations in `packages/db/drizzle` applied) |
| Worker + static assets | generated, `expenses-tracker-web-prod-…`, served on `*.workers.dev` |
| Alchemy state store | Worker `alchemy-state-store` + Secrets Store `default_secrets_store` |

The state store keeps track of what Alchemy deployed, so any machine (or a
fresh cloud container) can redeploy or destroy the same stack.

## Credentials

Non-interactive (CI or a cloud session):

```sh
export CI=1
export CLOUDFLARE_ACCOUNT_ID=…   # 32 hex chars, Cloudflare dashboard → Account home
export CLOUDFLARE_API_TOKEN=…    # see permissions below
export DO_NOT_TRACK=1            # optional: no Alchemy telemetry
```

On your laptop you can use `pnpm alchemy profile` (OAuth) instead.

API token permissions (Account scope): Workers Scripts **Edit**, D1 **Edit**,
Secrets Store **Edit**, Account Settings **Read**, and Zone → Workers Routes
**Edit** only if you later attach a custom domain.

`CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` come from `.env.schema` / varlock,
as in development.

### Gazette keys (optional)

The Gazette runs on a cron (weekdays 22:15 UTC) and needs two keys. Put them
in `apps/web/.env.local` (gitignored) before `pnpm deploy`; Alchemy uploads
them as Worker secrets. Without them the app works and the Gazette page says
what is missing.

| Variable | What for |
|---|---|
| `TWELVE_DATA_API_KEY` | daily quotes for held tickers, free tier: 800 credits/day, 8/min |
| `ANTHROPIC_API_KEY` | Claude writes the articles (`claude-opus-5-5`, a few cents per article) |
| `GAZETTE_LOCALE` | `fr` (default) or `en` |
| `GAZETTE_MOVE_PCT` | day move that triggers an article, default `3` |

Tickers come from the `symbol` of your holdings, in Twelve Data's notation
(`AAPL`, `AIR:Euronext`, `VWCE:XETR`…). News headlines come from Google News
RSS and need no key.

## Deploy

```sh
cd apps/web
pnpm alchemy plan --stage prod   # preview
pnpm deploy                      # = alchemy deploy --stage prod
```

The output prints `url` and `database`.

## After the first deploy: Cloudflare Access

The app checks the Cloudflare Access JWT on every request and rejects anything
without one. Add the new `*.workers.dev` hostname (from the deploy output) to
your existing Access application (Zero Trust → Access → Applications → your
app → Public hostnames), or create a new one and update `CF_ACCESS_AUD`.

## Copy v1 data (optional)

```sh
cd apps/web
./scripts/copy-v1-data.sh
```

It:

1. takes a full backup of v1 into `backups/` (gitignored),
2. exports v1 rows only (no schema) for the 11 app tables,
3. refuses to run if any v2 table already has rows,
4. imports into `expenses-tracker-v2-db`,
5. compares row counts table by table.

v1 → v2 schema differs only by `transactions.split_group` (nullable), so v1
rows load as-is. Run it once, right after the first deploy and before using
v2. To start over: `pnpm alchemy destroy --stage prod` (deletes only the v2
resources) and deploy again.
