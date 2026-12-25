# Phase 8B deployment runbook

## Current verified status

Public frontend: https://twiggy-genie-web-ohbm.onrender.com. Backend/API: https://twiggy-genie-api-f51x.onrender.com; MCP: `/mcp`. On 2026-12-24 the production smoke command passed health/readiness, storefront, evaluation-token authentication, all eight official MCP tools, and authenticated isolated cart. Initial health took 7,587 ms. No orders were created. Gemini chat and full browser/checkout flows have not been verified against production.

On 2026-12-25, an initial Chrome navigation returned Render HTTP 502; a bounded retry returned HTTP 200. Playwright then registered an isolated account, opened catalog browsing and Genie navigation at 390px with no overflow or console/network errors. Chat streaming, cart and checkout are not covered by this production journey. No order was placed.

Neon Free production import completed with the existing catalog. A field-by-field check matched all 120 restaurants and 3,000 dishes, with zero mismatches, duplicate IDs, or orphan dishes. All five migrations are applied and Prisma reported no schema drift. The 40 intents remain in the source dataset and are not stored in the application schema. Catalog import now uses idempotent `createMany(skipDuplicates)` batches (250 restaurants, 500 dishes) to avoid thousands of sequential requests. Three focused regression tests passed. Lint passed; backend, web, and shared type checks passed sequentially with a 2 GB Node heap for backend. A previous parallel workspace check exhausted Node memory; sequential execution resolved it. No Render deployment has occurred.

Production is deployed at the URLs below on Render Free with Neon Free. The previous “no services created” notes in later historical sections describe the pre-provisioning checkpoint only. Verified production flows include real Gemini, eight authenticated MCP tools, registration, recommendation streaming, cart mutations and preview. Actual order confirmation remains intentionally unverified. Free services can sleep and cold-start.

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

- The public Render services and Neon database are provisioned and reachable at the URLs above. New-account signup without a budget was verified to persist and display the ₹500 default; existing and explicitly supplied preferences remain unchanged.
- Production browser verification has confirmed registration, streamed recommendations, and authenticated MCP discovery. The simulator lifecycle check is recorded below; real restaurant fulfillment and payment are not integrated.
- Free-tier eligibility through January 31, 2027 cannot be guaranteed; quotas, sleep, account limits, and provider policies can change.
- No deployment cost has been incurred. The plan target is INR 0; account review must be stopped if any payment details or paid choice are requested.

## Production verification after b59e602 — 2026-12-25

The public backend returned HTTP 200 for a fresh isolated evaluation user in Delhi (nonvegetarian, no allergens, INR 500 budget) asking `chicken biryani for two`. The response explicitly said chicken biryani is unavailable in Delhi and returned three actual catalog dishes from R021: D0522 Pav Bhaji (Regular), unit INR 92 / two INR 184; D0505 Vada Pav, unit INR 92 / two INR 184; D0508 Bhel Puri (Regular), unit INR 138 / two INR 276. All totals are within INR 500. No cart item, preview or order was created. Wall-clock was 5,635 ms; SSE completion latency was 3,678 ms. Telemetry was `provider=deterministic`, `providerRequests=0`, `modelInvocations=0`, `toolCalls=3`, null model and token fields. This directly verifies the no-false-Gemini telemetry behavior in production.

A separate isolated Hyderabad evaluation user (nonvegetarian, INR 1,000 budget) requested the same dish. HTTP 200 produced a simulated preview for source dish D1898 at R076, Hyderabadi Chicken Biryani (Combo), unit INR 286, quantity 2, total INR 572. Preview required approval; the test stopped before approval and no order was placed. Wall-clock was 2,402 ms; SSE completion was 2,173 ms; telemetry had zero Gemini requests and four MCP tool calls.

A fresh production Chrome context registered an isolated account and displayed the Delhi alternatives. Desktop and 390px mobile screenshots were captured at `test-results/production-unavailable-alternatives-desktop.png` and `test-results/production-unavailable-alternatives-mobile.png`; these are ignored local artifacts. The browser check reported no console or failed-request errors. Public responses show the backend behavior from b59e602 is live; the Render dashboard deployment ID was not independently read.

## Production verification after edb13f1 — 2026-12-25

An isolated production signup omitted the budget; the API returned `budgetPaise=50000` and the authenticated profile UI displayed ₹500. The deployed frontend and backend responded, and authenticated `POST /api/eval/token` plus `/mcp` tool discovery returned all eight required tools. The order code and production service configuration were inspected: checkout is a local simulator with no payment processor or restaurant fulfillment integration.

Using authenticated MCP with a fresh isolated evaluation user, catalog-backed dish D2118 at restaurant R085 (₹272, 24-minute estimate) was added within a ₹1,000 profile budget. `preview_order` matched the server cart amount and required approval. The harness then supplied a separate explicit approval action to `place_order`. Authenticated tracking returned, in order, `PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, and `DELIVERED`. A second simulated checkout was placed and `cancel_order` returned `CANCELLED`. The test completed without a payment processor or external restaurant fulfillment. The deployed endpoints were also verified through a fresh signup (omitted budget persisted as ₹500), login, evaluation-token issuance, and authenticated discovery of all eight MCP tools. Render's dashboard deployment SHA was not independently queried; current deployed behavior for the tested changes was observed directly.
