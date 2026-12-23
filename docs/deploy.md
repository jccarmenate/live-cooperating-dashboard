# Deploying Relay

Two services, both on a free plan and without a credit card: the sync server on Cloudflare
Workers and the web app on Vercel. The first deploy has an order, because each side needs the
other's address.

## 1. Sync server (Cloudflare)

```bash
npx wrangler login
cd apps/sync-server
npx wrangler deploy                    # prints https://relay-sync.<account>.workers.dev
npx wrangler secret put ROOM_SECRET    # paste a long random value, e.g. from: openssl rand -hex 32
```

Every board link is signed with `ROOM_SECRET`: changing it later invalidates all of them.

## 2. Web app (Vercel)

Import the repository in Vercel and set:

| Setting | Value |
|---|---|
| Root Directory | `apps/web` (leave "Include files outside the root directory" on) |
| Environment variable `NEXT_PUBLIC_SYNC_HOST` | `relay-sync.<account>.workers.dev`, with no `https://` |

The host is written into the page when it is built, so changing it needs a new deployment.

## 3. Let the web app call the server

```bash
cd apps/sync-server
npx wrangler deploy --var ALLOWED_ORIGINS:https://<project>.vercel.app
```

Several origins go separated by commas. A later deploy without `--var` goes back to the value
in `wrangler.jsonc` (localhost), so use this form, or the workflow below, every time.

## Later deploys

Vercel deploys the web app on every push to `main`. The sync server deploys from **Actions →
Deploy sync server → Run workflow**, once the repository has the secrets `CLOUDFLARE_API_TOKEN`
and `CLOUDFLARE_ACCOUNT_ID` and the variable `WEB_ORIGIN` (`https://<project>.vercel.app`).

## Check it

1. `https://relay-sync.<account>.workers.dev/health` answers `ok`.
2. `/r/demo` on the web app opens today's demo board. It is a new room every day at 00:00 UTC.
3. **New board** opens a board, and its link works in a private window.
4. Pressing **New board** many times in a minute says "Too many new boards". Cloudflare counts
   loosely: with the limit at 10, the live server refused from about the 20th.
