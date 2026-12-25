# Phase 8B deployment runbook

## Current verified status

Public frontend: https://twiggy-genie-web-ohbm.onrender.com. Backend/API: https://twiggy-genie-api-f51x.onrender.com; MCP: `/mcp`. On 2026-12-24 the production smoke command passed health/readiness, storefront, evaluation-token authentication, all eight official MCP tools, and authenticated isolated cart. Initial health took 7,587 ms. No orders were created. Gemini chat and full browser/checkout flows have not been verified against production.

On 2026-12-25, an initial Chrome navigation returned Render HTTP 502; a bounded retry returned HTTP 200. Playwright then registered an isolated account, opened catalog browsing and Genie navigation at 390px with no overflow or console/network errors. Chat streaming, cart and checkout are not covered by this production journey. No order was placed.

Neon Free production import completed with the existing catalog. A field-by-field check matched all 120 restaurants and 3,000 dishes, with zero mismatches, duplicate IDs, or orphan dishes. All five migrations are applied and Prisma reported no schema drift. The 40 intents remain in the source dataset and are not stored in the application schema. Catalog import now uses idempotent `createMany(skipDuplicates)` batches (250 restaurants, 500 dishes) to avoid thousands of sequential requests. Three focused regression tests passed. Lint passed; backend, web, and shared type checks passed sequentially with a 2 GB Node heap for backend. A previous parallel workspace check exhausted Node memory; sequential execution resolved it. No Render deployment has occurred.

No public services or new database have been created. The signed-in Render workspace showed a `Twiggy-Genie` project with no active services. The signed-in Neon organization already contains an unrelated project named `kaushal`; it was left untouched. The dashboard showed 0 CU-hours for the month and 0.03 GB organization storage, with usage metrics subject to delay. No deployment cost has been incurred. The authenticated provider UI requires action-time approval before creating a database and publishing public services; the next user action is a single confirmation to create the new free resources and publish the app. Do not reuse `kaushal`.

The public plan descriptions advertise $0 services without a payment card. Account-specific eligibility and final free-plan selection must still be checked on the resource creation review screen. Do not continue if it requests a card, billing, an upgrade, or a paid option.

## Recommended architecture

- Render Free web service for Next.js.
- Render Free web service for Express and the stateless Streamable HTTP MCP endpoint.
- Neon Free PostgreSQL, using a pooled connection for the API and a direct TLS connection for Prisma migrations.
- The already-configured Google Gemini Free-tier API key, server-side only.

Two Render services share the workspace's 750 free instance hours per calendar month. They sleep after 15 minutes without inbound traffic; an idle wake can take about a minute. Service files are ephemeral, so PostgreSQL is the source of truth. Free services are not guaranteed continuous availability. Avoid uptime pings and keep-alive traffic. Neon Free currently lists 100 compute-unit hours, 1 GB storage and 5 GB transfer per project each month; compute idles after five minutes. Quota exhaustion or a provider policy change can make the application unavailable before January 31, 2027. Recheck current provider pages and the account's own review screen before provisioning: [Render Free](https://render.com/docs/free), [Render Node version](https://render.com/docs/node-version), [Neon plans](https://neon.com/docs/introduction/plans), [Neon pricing](https://neon.com/pricing), [Neon connection pooling](https://neon.com/docs/connect/connection-pooling).

## Blueprint

`render.yaml` defines two `free` Node web services. It uses the repository root for both build contexts, Node 24, generated JWT secret, server-only database/provider settings, and the platform's injected `PORT`. The backend liveness check is `/health`; manually verify database readiness at `/ready`. Review the Blueprint plan before approving it and ensure both services remain Free. Do not put credentials in the repository.

## Provisioning steps

1. Create a **new** Neon Free project for Twiggy Genie in the authenticated account. If the account cannot create it without a card or charge, stop. Do not reuse the existing `kaushal` project. Select the free plan and a nearby region if one is available.
2. Keep Neon credentials private. Set the pooled TLS connection URL as Render backend `DATABASE_URL` and the direct TLS URL as `DIRECT_URL`. The Prisma runtime uses a pool of at most five client connections. Prisma migration commands use `DIRECT_URL` so schema DDL and locks do not depend on transaction pooling.
3. Before deployment, run migrations and import the supplied catalog only after confirming the free-plan review. Set the shell's private `DATABASE_URL` and `DIRECT_URL`, then run from the repository root:

   ```powershell
   npm ci
   npm run db:migrate
   npm run db:seed
   npm run dataset:validate
   ```

   `db:seed` is an idempotent upsert and keeps original IDs. Compare all restaurant and dish fields and verify counts 120/3,000. Do not upload local users, carts, orders, or test records. Keep credentials out of shell history and logs.
4. Create the Render Blueprint from this public GitHub repository and select the Free plan for both services. Provide the new database URLs, the exact deployed frontend HTTPS origin, and the existing Gemini Free-tier key through Render's secret environment-variable controls. The Blueprint generates a JWT secret. `NEXT_PUBLIC_API_URL` is public configuration and must be the backend HTTPS origin; rebuild the frontend when it changes.
5. Wait for deployment and verify backend `/health`, `/ready`, `/api/storefront`, `POST /api/eval/token`, and `/mcp`. Run `npm run smoke:deployment -- https://<backend-origin> https://<frontend-origin>`; it uses the official SDK to verify the token contract, exact tool list, authenticated cart, CORS, and incremental order-status SSE. The smoke check does not place an order.
6. Use isolated accounts to verify registration, Genie streaming, an exact preview, explicit browser approval, two separate approvals over INR 2,000, simulated placement, tracking, and cancellation. Do not place real food orders or payments. Verify cold start after idle rather than sending keep-alive traffic.

## Operations and recovery

`/health` is liveness; `/ready` checks PostgreSQL. If readiness returns 503, check the direct and pooled URLs, TLS, migration status, and Neon quota. Use `npm run db:migrate` for additive Prisma migrations. Keep backups private; do not store dumps or organizer files in the public repository/build artifacts. After an interrupted SSE stream, the UI can reload persisted status. Order progression is advanced on persisted reads in production, so an idle API does not poll Neon.

The local production rehearsal uses a fresh isolated PostgreSQL schema, starts the built API and Next server, runs the official MCP client smoke check, then closes only that fixture schema. `npm run smoke:deployment` accepts backend and frontend origins; only HTTPS and local loopback HTTP are accepted.

## Current limitations

- The user explicitly confirmed Neon Free provisioning, two Render Free services and public deployment on December 23, 2026. Provisioning is currently blocked by browser control: the browser access host is unavailable, and native Chrome actions return its accessibility text while screenshots remain on VS Code. No successful resource creation has been observed. Restore browser control and inspect resources again before creating anything.
- Neon access exists, but its existing project is unrelated and was not modified. A new production database and connection strings do not yet exist.
- No public frontend, API, or MCP URL exists. External MCP, streaming, cold-start, and production Gemini checks are therefore pending.
- Free-tier eligibility through January 31, 2027 cannot be guaranteed; quotas, sleep, account limits, and provider policies can change.
- No deployment cost has been incurred. The plan target is INR 0; account review must be stopped if any payment details or paid choice are requested.
