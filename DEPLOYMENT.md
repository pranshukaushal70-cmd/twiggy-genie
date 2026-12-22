# Phase 8B deployment runbook

Use two Render Free web services for Next.js and Express, plus Neon Free PostgreSQL. Both providers advertise cardless free plans for these services. Verify the plan in the account before creating resources. [Render Node hosting](https://render.com/hosting/nodejs) · [Neon pricing](https://neon.com/pricing)

Render Free sleeps after 15 idle minutes and can take about a minute to wake. Its workspace shares 750 included instance hours monthly and local files are ephemeral. Render Free Postgres expires after 30 days. Neon Free currently includes 100 compute unit hours, 1 GB of storage and 5 GB of transfer per project per month. Compute sleeps after five idle minutes. Cold starts and quota exhaustion can interrupt access. [Render free limits](https://render.com/docs/free) · [Neon plan limits](https://neon.com/docs/introduction/plans)

Vercel Hobby is an alternative for Next.js if the competition use qualifies under its personal or non-commercial terms. Keep Express running on the backend origin for MCP and browser streaming. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Vercel terms](https://vercel.com/legal/terms)

## Setup

1. Create a Neon Free project and use its direct TLS connection for migrations. Keep the connection string in the provider environment and a private local shell.
2. From the repository root with Node 24, set DATABASE_URL for the intended database and run `npm ci`, `npm run db:migrate`, then `npm run db:seed` with the private organizer files available locally. The idempotent seed preserves original catalog IDs.
3. Create a Render Free backend service from the repository root. Build with `npm ci && npm run build -w @twiggy/backend` and start with `npm run start -w @twiggy/backend`. Set NODE_ENV=production, HOST=0.0.0.0, DATABASE_URL, a unique random JWT_SECRET, the exact HTTPS FRONTEND_ORIGIN, and the free-tier Gemini settings. Use Render's PORT and set the health check to /ready after migration.
4. Create a separate frontend service from the root. Build with `npm ci && npm run build -w @twiggy/web` and start with `npm run start -w @twiggy/web -- --hostname 0.0.0.0`. Set NEXT_PUBLIC_API_URL to the backend HTTPS origin at build time. Confirm backend CORS matches the browser origin exactly.
5. Verify HTTPS externally. Check readiness, storefront, evaluation-token setup, all eight MCP tools, incremental chat streaming, order updates and simulated checkout approval. Repeat after an idle start.

## Recovery and operations

Keep private PostgreSQL backups with pg_dump in custom format. Inspect backups with pg_restore --list and rehearse restoring into a separate database. Apply Prisma migrations explicitly during releases. Keep database dumps and organizer data outside the public build context.

If /ready returns 503, verify database connectivity, credentials and quota. The /health route indicates process liveness. For browser connection failures, compare the exact origin and rebuild Next.js if the API URL changes. Connect official SDK clients directly to the HTTPS backend /mcp endpoint. Verify that the proxy forwards SSE incrementally and polling works after a stream closes. Persisted orders remain available across process restarts.

The native Node setup uses the workspace build commands. Free plans provide no uninterrupted-availability guarantee through January 31, 2027. Account provisioning, regional behavior, external streaming and availability still need Phase 8B verification.
