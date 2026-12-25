# Twiggy Genie

Production: [Storefront](https://twiggy-genie-web-ohbm.onrender.com), [API](https://twiggy-genie-api-f51x.onrender.com), [MCP](https://twiggy-genie-api-f51x.onrender.com/mcp). Production verified: real Gemini streaming, authenticated discovery of eight MCP tools, registration, budget context follow-up, recommendation Add to Cart, quantity changes, removal, server totals ₹92→₹184→₹92, and simulated ₹92 checkout preview (about 25 minutes). No order was confirmed. Neon field comparison matched 120 restaurants and 3,000 dishes. Render Free cold starts remain possible.

Latest agent regressions distinguish Gemini requests from deterministic model-fixture invocations and MCP tool calls. An unavailable named dish now receives a clear city-specific response with catalog-backed alternatives filtered by profile safety and the requested quantity budget. A separate deterministic integration scenario verifies an actually available Hyderabad chicken biryani for two reaches a simulated checkout preview; it does not create an order and is not part of the original 40-case score. See [EVALUATION.md](EVALUATION.md).

See [agent failure analysis](AGENT_FAILURES.md) for the relationship between the live evaluation failures and the Phase 8A+ changes.

See the [verification report](FINAL_REPORT.md), [submission checklist and demo](SUBMISSION_CHECKLIST.md), and [deployment runbook](DEPLOYMENT.md) for the competition handoff.

Run `npm run eval:organizer` for the local organizer evaluation. It uses an isolated PostgreSQL schema and writes JSON and Markdown evidence to the ignored reports directory. See [evaluation instructions and requirement coverage](EVALUATION.md).

Open the storefront at `http://localhost:3000` and the Genie workspace at `/genie`. The landing page lists restaurants and top-rated dishes from the imported database. Sign in to browse menus filtered by your preferences, edit your cart, confirm simulated orders or follow their progress. Direct entry routes include `/restaurants`, `/orders`, `/cart`, `/profile`, `/login` and `/signup`. The browser keeps its access token in memory.

Twiggy Genie is an AI-powered food ordering project for the India AI Open Round 2. The workspace contains a Next.js frontend, an Express backend, and shared TypeScript schemas. See [project progress](PROGRESS.md) for implementation and verification status.

## Local setup

Use Node.js 24, npm, and Docker Compose. Copy `.env.example` to `.env` at the repository root. Run the command below and paste its output into `JWT_SECRET` in your local file. Compose binds PostgreSQL to loopback on port 55432. If you set `POSTGRES_HOST_PORT` for Compose, set the same port in `DATABASE_URL`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm ci
docker compose up -d --wait postgres
npm run db:migrate
```

Download the [organizer's dataset archive](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip) and extract it under `data/` so `data/twiggy_genie_v1/restaurants.json` exists. The loader uses JSON, preserves organizer IDs, converts rupees to integer paise, and imports the catalog in one transaction. The sample intents are validated alongside the catalog and remain available from the supplied file for evaluation.

```sh
npm run dataset:validate
npm run db:seed
npm run dev:api
```

Run `npm run dev:web` in a second terminal. The web workspace runs at <http://localhost:3000> and the API health route at <http://localhost:4000/health>. A PowerShell environment that blocks `npm.ps1` can use `npm.cmd`.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Backend runtime environment |
| `PORT` | Express listener port |
| `HOST` | API bind address, loopback by default |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Backend JWT signing secret, minimum 32 characters |
| `FRONTEND_ORIGIN` | Exact browser origin allowed by backend CORS |
| `MCP_ALLOWED_ORIGINS` | Optional comma-separated additional browser origins for direct MCP clients |
| `NEXT_PUBLIC_API_URL` | Public API base URL for frontend integration |
| `GEMINI_API_KEY` | Backend key for a Gemini project with free-tier access |
| `GENIE_PROVIDER`, `GENIE_MODEL` | Select Gemini and its model |
| `GENIE_TIMEOUT_MS`, `GENIE_MAX_RETRIES`, `GENIE_MAX_ITERATIONS`, `GENIE_MAX_TOOL_CALLS`, `GENIE_MAX_OUTPUT_TOKENS`, `GENIE_MAX_CONCURRENT_TURNS`, `GENIE_CONTEXT_MESSAGES` | Limits for model and chat execution |

## Commerce API

Sign up with `POST /api/auth/signup` and a JSON body containing `email`, `password`, and `profile`. Supply at least `profile.city` using one of the dataset's six city names. Login takes `email` and `password` at `POST /api/auth/login`. Both return a one-hour JWT. Send it as `Authorization: Bearer <token>` on commerce requests. New passwords need at least 12 characters and must fit within bcrypt's 72-byte limit. The API uses bcrypt cost 12. [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

There are no shared demo usernames or passwords in this public repository. For a UI test, create your own account at `/signup`; for isolated MCP/evaluation access, request a fresh account token (accepted diet values are `veg`, `jain`, `eggetarian`, and `nonveg`):

```powershell
$profile = @{ diet = 'veg'; allergens = @('peanuts'); city = 'Delhi'; budget = 500 } | ConvertTo-Json -Compress
$token = (Invoke-RestMethod -Method Post -Uri 'https://twiggy-genie-api-f51x.onrender.com/api/eval/token' -ContentType 'application/json' -Body $profile).token
```

`POST /api/eval/token` accepts that profile as JSON and returns exactly `{"token":"..."}`; the fresh token is an MCP/commerce bearer credential. Keep it private and do not commit or include it in screenshots.

Signup defaults an omitted budget to ₹500 (50,000 paise). A supplied budget is retained, and an explicitly supplied `null` remains unset. The profile editor displays the saved default and allows the owner to change or clear it.

| Method and path | Input and behavior |
| --- | --- |
| `GET /api/profile`, `PATCH /api/profile` | Read or update the authenticated profile. Editable fields are `city`, `diet`, `allergens`, `address`, `budgetPaise`, and `coordinates` with `latitude` and `longitude`. Use null to clear an address, coordinate pair, or budget. |
| `GET /api/restaurants` | Search restaurant names and cuisines. Use `dishQuery` to require a matching dish. |
| `GET /api/restaurants/:id/menu`, `GET /api/dishes` | Search available catalog dishes by name using `query`. |
| `GET /api/cart` | View the current cart, its revision, and the current checkout eligibility. |
| `POST /api/cart/items`, `PATCH /api/cart/items/:dishId` | Add with `dishId` and `quantity`, or replace the item's quantity with `quantity`. |
| `DELETE /api/cart/items/:dishId` | Remove a line from the current cart. |
| `POST /api/cart/preview` | Validate the cart and return a five-minute `confirmationId`, total, and ETA. |
| `POST /api/cart/confirm-high-value` | For totals above ₹2,000, send `confirmationId` and `acknowledgeHighValue: true` to obtain the additional confirmation ID. |
| `POST /api/orders` | Place the order with `confirmationId` and, if required by the preview, `additionalConfirmationId`. |
| `GET /api/orders`, `GET /api/orders/:id` | List or track the signed-in user's orders. |
| `POST /api/orders/:id/cancel` | Cancel an eligible order belonging to the signed-in user. |

Catalog query parameters include `city`, `cuisine`, `diet`, `minRating`, `minPricePaise`, `maxPricePaise`, `minSpice`, `maxSpice`, `maxEtaMinutes`, `openOnly`, `limit`, and `offset`. Filters can narrow the saved dietary constraints. Search defaults to the profile city. Ordering requires a restaurant in that city. Catalog output omits untrusted restaurant descriptions. Allergens use the organizer's recorded tags and explicit ingredient names. An unsupported allergy blocks recommendations and checkout because the dataset cannot verify it. The catalog has no cross-contact data.

One cart supports one restaurant and up to 25 servings per dish. All amounts are integer INR paise. Checkout charges the sum of server-side item prices with no simulated fees or payment collection. A saved budget is a hard cap. Update it through the authenticated profile, which invalidates earlier previews. Quantity, price, profile, and opening-hour checks run again at order placement. Confirmation consumption, order creation, and cart clearing commit together.

### Delivery estimates and cancellation

Travel uses straight-line haversine distance, a 1.25 road-distance multiplier, a speed of 24 km/h, and a four-minute handoff allowance. Cart preparation uses the longest individual preparation time because the simulation assumes items are prepared in parallel. ETA is preparation plus travel and does not account for traffic or kitchen queues. Without delivery coordinates, the response labels its approximate city-center fallback as `city_center`. Street addresses are stored as delivery details. No geocoding service is configured. Opening times use India Standard Time and the dataset's availability flag.

The database stores the current status and next transition. The simulation accepts an order after 30 seconds, starts preparation after 90 seconds, sends it out at 60% of the ETA, and marks it delivered at the ETA. Tracking catches up after downtime. Cancellation is available while placed or accepted, up to the start of preparation. Repeating a successful cancellation returns the cancelled order.

### Genie browser checkout

Under `/api/genie/conversations/:conversationId/checkout`, call `POST /preview` for the summary, `POST /:approvalId/approve` after a user action, and `POST /:approvalId/place` to submit through MCP. Requests use the ordinary account bearer and configured frontend Origin. The approval body contains `approvalChallenge`, `version`, `totalPaise` and `decision: "approve"`. Above ₹2,000, use `decision: "approve_high_value"` and the returned `additionalApprovalChallenge` after a second explicit action. Placement accepts `approvalChallenge`. Bind the server to loopback or a wildcard address so its trusted client can reach its own MCP endpoint. The Genie chat page displays the preview and collects user approval. [Security boundaries](SECURITY.md)

## MCP server

Open `/genie` for the local chat interface, setup instructions and approval flow. [Genie guide](GENIE.md)

Connect to `/mcp` over Streamable HTTP with `Authorization: Bearer <token>`. Use `POST /api/eval/token` for a fresh evaluation account. The [MCP guide](MCP.md) contains the eight tool schemas, token generation, sample calls and Inspector and VS Code setup. See the [architecture](ARCHITECTURE.md) for confirmation lifecycles and the planned Genie approval boundary, and [AI usage](AI_USAGE.md) for the development disclosure.

## Checks

```sh
npm run lint
npm run typecheck
npm run test
npm run test:commerce
npm run test:mcp
npm run test:security
npm run test:conversations
npm run test:agent
npm run test:browser
npm run build
```

The commerce suite drives the Express routes with Supertest and real PostgreSQL. It imports a subset of the local organizer data into a uniquely named test schema and removes only that schema afterward. It requires a loopback PostgreSQL connection, using `COMMERCE_TEST_DATABASE_URL` when set or the local `DATABASE_URL` otherwise.

The browser suite uses an installed Chrome by default and an isolated PostgreSQL schema. Set `PLAYWRIGHT_BROWSER_CHANNEL=msedge` to use installed Edge. The Gemini smoke command and its Free-tier prerequisite are in the Genie guide. [Genie guide](GENIE.md)

Real Gemini 3.5 Flash-Lite verification exercised constrained recommendations and simulated checkout over the same MCP transport used in production. The live results and the initial failures are recorded in the progress log. [Live Gemini results](PROGRESS.md#live-gemini-verification)

## Evaluation summary

The preserved end-to-end real-model organizer run passed **37/40 intents (92.5%)** and observed **0 constraint violations**. From its archived 40-case report, the recorded average was **2.95 tool calls per case** (118 calls / 40 cases); mean case execution latency was **3,816 ms**, with **16.88 s p95**. Case timing includes application/tool work and is not model-only latency. Across the fresh request campaign (42 Gemini calls, including a blocked attempt), provider metadata recorded 86,629 input and 1,384 output tokens. The confirmed Free-tier charge was **USD 0.00**. At Google's Standard rates published on 2026-12-25, those campaign tokens have a paid-list equivalent of approximately **USD 0.02945**; that amount was not incurred and is not assigned solely to the 37/40 result. Case 5 conflicts with its INR 400 profile budget and high-value approval expectation. Cases 15 and 29 request city-unavailable biryani items. The dataset lacks nutrition fields, so high-protein claims cannot be independently validated. See [the full evaluation record](EVALUATION.md).

## Feature status

| Area | Status |
| --- | --- |
| Signup/login, profile, per-user cart/order isolation | Implemented and covered by authenticated integration tests. New signups default to ₹500 only when the budget is omitted; explicit values and explicit null are preserved. No shared public test credentials are published. |
| Catalog filters, menus, distance-based ETA and order simulator | Implemented; API and simulator regressions cover filtering, restaurant closure and status/cancellation policy. ETA is an estimate using saved coordinates or a documented city-center fallback. |
| Remote MCP and eight required tools | Deployed at `/mcp`; bearer-authenticated discovery was verified with the official TypeScript SDK. |
| Genie chat, streaming, cart edits, preview and approval | Implemented; production browser verified streaming, cart quantity changes, removal and preview without confirming an order. Local focused integration also verifies item replacement and quantity-two preview. |
| Guardrails | Enforced in backend for supported diet/allergen metadata, server prices, profile budget, restaurant availability and checkout approval. No kitchen cross-contact guarantee. |
| Organizer evaluation | All 40 original intents were evaluated; real-model score 37/40. The three failures and metrics are reported above and in `EVALUATION.md`. |
| Optional bonuses | Voice I/O, shared-link group ordering and weather-based suggestions are not implemented. Explicit Hinglish support and persistent preference learning from past orders are not verified. Order status is available through chat tool calls and the authenticated order-update stream; the stream is not pushed as unsolicited chat text. |

## AI usage log

Codex assisted with implementation, regression tests, evaluation tooling and documentation; details and phase notes are in [AI_USAGE.md](AI_USAGE.md). Gemini `gemini-3.5-flash-lite` was used for the recorded live evaluation. Deterministic agent fixtures and direct deterministic paths are reported separately and are not counted as Gemini calls. The available official rubric is mapped in [SUBMISSION_PACKAGE.md](SUBMISSION_PACKAGE.md); unresolved or partial items are listed in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md), so full compliance is not claimed.

## Deployment status

Production deployment and its verified scope are documented in [DEPLOYMENT.md](DEPLOYMENT.md). The application uses Render Free and Neon Free; service cold starts may delay access.
# Browser verification update — 2026-12-25

An initial Chrome visit returned HTTP 502; a bounded retry recovered. Later isolated production browser runs verified registration, streamed recommendations, cart add/update/remove and simulated checkout preview without order confirmation. See EVALUATION.md for evidence and remaining limits.
