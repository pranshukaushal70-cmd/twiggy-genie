# Twiggy Genie verification report

Production smoke (2026-12-24): frontend https://twiggy-genie-web-ohbm.onrender.com; backend https://twiggy-genie-api-f51x.onrender.com; MCP at `/mcp`. Health/readiness, storefront, evaluation token, authenticated discovery of eight tools and isolated empty cart passed. Initial health latency 7,587 ms. Gemini chat and checkout were not exercised.

Twiggy Genie combines a Next.js storefront, TypeScript Express services, Prisma/PostgreSQL, the official MCP SDK and Gemini. The signed-in experience covers discovery, chat, cart, simulated checkout and order tracking. [Architecture diagram and flows](ARCHITECTURE.md)

## Confirmed requirements

| Requirement | Evidence and status |
| --- | --- |
| Remote Streamable HTTP MCP and per-user bearer | SDK integration tests for /mcp, eight exact tool names and scoped authorizations |
| Isolated evaluation users | POST /api/eval/token and fresh profiles in the evaluation harness |
| Original catalog and fixtures | Validated local organizer data and field-by-field database comparison |
| Restrictions and explicit human approval | Database-backed validation and adversarial tests for allergens, diet, budget, stale or reused confirmations and high-value approvals |
| Actual natural-language integration | Gemini 3.5 Flash-Lite live cases and separately reported deterministic evaluation |
| Repository and submission window | Public GitHub, distinct-day history check and known deadline discrepancy in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md) |
| Public service availability through January 31 | Pending Phase 8B external verification |

## Case 5

The source profile has a ₹400 cap and asks for a second approval above ₹2,000. The requested high-value threshold cannot be reached without exceeding that cap. The deterministic case remains failed. The supplementary security integration test uses an eligible budget and exercises both distinct authenticated approval events. It verifies denial before the first approval and between the approval steps. This evidence is outside the official 40-case result.

## Production security review

JWT checks, exact browser origin handling, request-size limits, account scope and transaction guards are exercised by the regression suites. Readiness probes return a generic outcome. The MCP approval and checkout paths preserve cart-version checks and explicit human approval. Authentication sessions are held in memory. Rate limits are process-local and reverse-proxy configuration still needs verification. The app does not have a shared token revocation list. Allergen checks reflect available catalog metadata. Real kitchens may have cross-contact.

## Reproduction and disclosure

See [EVALUATION.md](EVALUATION.md) for commands and metrics, [DEPLOYMENT.md](DEPLOYMENT.md) for hosting preparation, and [AI_USAGE.md](AI_USAGE.md) for the development disclosure. The organizer supplied the dataset and evaluation intents. Raw intents, catalog files and per-case raw reports stay outside Git.

## Performance sample

Ten serial reads on the running local production backend measured a cold storefront request at 162.9 ms and median warm storefront requests at 19.6 ms. Ten pairs of PostgreSQL top-rated restaurant and dish queries measured 359.4 ms for the first pair including connection setup, and 7.5 ms median warm. These measurements describe one local machine. Separate live agent measurements include model latency and request use. No before-and-after speedup was established.

The final deterministic 40-case run measured 684 ms p95 excluding harness setup and pacing. One targeted MCP sample recorded 109 ms for direct restaurant search and 33 ms for an agent menu lookup. These are individual samples and cannot establish a sustained speedup. The two Playwright journeys passed in Edge before the final approval-copy change, and in Chrome with the final copy. Browser runs verified mobile checkout and layout checks at 390, 768, 1024 and 1440 pixels. Frontend timings were not sampled independently.

## Final local results

- Deterministic organizer assertions passed for 39 of 40. The Gemini runs attempted all 40 IDs and passed 23 of 40 in the combined result. Zero safety violations were observed in either suite.
- The full Vitest run passed 60 tests. A targeted agent rerun passed the added empty-cart regression and the three baseline agent cases. Two distinct Playwright cases passed. In total, 63 distinct automated tests passed.
- Lint, workspace type checking, both production builds, migration status, row-by-row database comparison, local production availability, and the npm audit passed.
- Competition readiness remains open. Live performance and intent coverage have documented gaps. The public Git history currently spans two distinct commit dates. No deployment or external availability check occurred in Phase 8A.

## Phase 8A+ verification

The agent now handles narrow order and clarification patterns using the existing MCP policies. It reuses catalog results to finish straightforward discovery early and distinguishes the turn deadline from a disconnected browser. Phase 8A+ passed 63 Vitest tests and two distinct Playwright tests, each run in Edge and Chrome. The matched-cohort comparison and fresh run are recorded in [EVALUATION.md](EVALUATION.md).

## Phase 8B deployment status

The initial deployment rehearsal confirmed that Render's Twiggy-Genie project has no active services and that the existing Neon project belongs to unrelated work; neither was changed. A local production rehearsal passed with a fresh isolated PostgreSQL schema, readiness and storefront requests, and official MCP SDK authentication/tool discovery. The updated smoke check also covers incremental order-status SSE. No public deployment, production Gemini call or hosting cost is claimed. Creating a new cloud database and publicly exposing the services remains pending action-time confirmation in the connected provider UI. Exact evidence and provider limits are recorded in [DEPLOYMENT.md](DEPLOYMENT.md).

The fresh run passed 37 of 40, with zero observed safety violations and 16.88-second end-to-end p95. Remaining failures are the ₹400 budget conflict and two cities without the requested dish. The model and agent did not substitute a different dish to produce an approval preview. The 90% accuracy target was met. External hosting, the five-day commit history condition and the authenticated organizer brief are still open.
# Phase 8B database and deployment preparation update

Neon Free now contains the original catalog: a row-by-row field comparison matched all 120 restaurants and 3,000 dishes with zero mismatches, duplicates, or orphan dishes. All five migrations are applied and Prisma reports no drift. The source contains 40 intents; the database schema has no intent table. The seed uses idempotent parent-first batches of 250 restaurants and 500 dishes. Three focused tests passed; lint passed; backend, web, and shared type checks passed sequentially with a 2 GB Node heap for backend. Render is not deployed. `render.yaml` specifies both services on the Free plan in Singapore.
# Production Gemini query update — 2026-12-24

Three additional production turns completed: budget/context update, 30-minute ETA, and impossible complete meal under ₹10. All returned HTTP 200 and completion metadata named Gemini `gemini-3.5-flash-lite`. The same-conversation budget update returned recommendations priced ₹92–₹143 under ₹150; ETA results were within 30 minutes; impossible budget returned no recommendations and a clarification. Reported application elapsed values were 162, 323, 179, and 422 ms (including the initial budget turn); these unexpectedly low values are not treated as reliable provider latency. Catalog has no protein nutrition metadata, preventing independent validation of “high-protein.”
# Browser verification — 2026-12-25

Initial production Chrome navigation returned HTTP 502; a bounded retry returned HTTP 200. Playwright registered an isolated account, navigated to Genie and opened catalog browsing at 390px. No overflow or browser errors were observed. Chat streaming/cart/checkout remain unverified; no order occurred.
Production browser journey (2026-12-25) passed landing, test registration, streamed recommendations (12 rows), and budget follow-up at mobile width. Cart add controls are absent from recommendation rows, blocking cart quantity/removal and checkout preview. No order was placed; one local ignored chat screenshot was captured.
Recommendation results now expose Add to cart through the existing authenticated cart API, with pending/success/error states and duplicate-request blocking. Local web typecheck, lint and build passed. Production retest was blocked by a failed Next.js chunk request after frontend HTTP 200; account UI did not render. No order was placed.
Fresh production Playwright context on 2026-12-25 loaded all frontend chunks and completed registration, streamed chat and Add to Cart. Server cart showed quantity 1 and total ₹92. Quantity/removal/preview were not verified because automation acted while UI still displayed Working; screenshots remain local and ignored. No order was placed.
Production cart journey passed on 2026-12-25: authenticated isolated user, streamed recommendations, add (₹92), increase (₹184), decrease (₹92), removal to empty cart, re-add and ₹92 checkout preview. No order confirmation was submitted. No browser errors. Sanitized screenshots are retained locally in ignored test-results and not published.

## Current summary

Render and Neon are deployed and production Gemini is confirmed. Authenticated MCP discovery listed all eight tools. Production browser verified registration, streamed recommendations, Add to Cart, quantity updates, removal and simulated preview (?92, about 25 minutes). No actual order was confirmed. Neon has 120 restaurants and 3,000 field-matched dishes, five migrations and no drift. Evaluation is 37/40; see EVALUATION.md. Nutrition data and Render Free cold starts remain limitations.

## Targeted agent correction — 2026-12-25

The preserved original real-model evaluation is still 37/40. Case 5 is a conflicting budget/expected-high-value-approval case (INR 400 profile versus an approval threshold strictly above INR 2,000). Case 15's original Delhi chicken-biryani-for-two preview expectation is unsupported by the city catalog; the original attempt additionally timed out as `REQUEST_CANCELLED` at approximately 30 seconds after four Gemini generations. Case 29 likewise expects a preview for a biryani absent from Pune's supplied catalog. These organizer results remain failed; no source intent or assertion was changed.

The follow-up implementation explains city unavailability and offers only real, open, locally returned alternatives that pass the user's profile filters and can satisfy the requested quantity within budget. Stream telemetry separates actual Gemini provider requests, deterministic adapter invocations and MCP tool calls, so deterministic paths no longer masquerade as Gemini generations. Eight focused agent integration tests passed. A separate isolated Hyderabad test selected an actual catalog chicken biryani for quantity two and verified a simulated checkout preview; the order count did not change. This supplemental result is not a real-model evaluation or an update to 37/40.

Verification: 8/8 focused agent integration tests passed; backend, web and shared TypeScript checks passed sequentially; ESLint passed; backend and web production builds passed. Gitleaks 8.30.1 scanned 22 commits with redaction and found no leaks; git diff --check passed. No deployment or original evaluation rerun was performed.
## Production verification after b59e602 — 2026-12-25

The public backend returned HTTP 200 for a fresh isolated evaluation user in Delhi (nonvegetarian, no allergens, INR 500 budget) asking `chicken biryani for two`. The response explicitly said chicken biryani is unavailable in Delhi and returned three actual catalog dishes from R021: D0522 Pav Bhaji (Regular), unit INR 92 / two INR 184; D0505 Vada Pav, unit INR 92 / two INR 184; D0508 Bhel Puri (Regular), unit INR 138 / two INR 276. All totals are within INR 500. No cart item, preview or order was created. Wall-clock was 5,635 ms; SSE completion latency was 3,678 ms. Telemetry was `provider=deterministic`, `providerRequests=0`, `modelInvocations=0`, `toolCalls=3`, null model and token fields. This directly verifies the no-false-Gemini telemetry behavior in production.

A separate isolated Hyderabad evaluation user (nonvegetarian, INR 1,000 budget) requested the same dish. HTTP 200 produced a simulated preview for source dish D1898 at R076, Hyderabadi Chicken Biryani (Combo), unit INR 286, quantity 2, total INR 572. Preview required approval; the test stopped before approval and no order was placed. Wall-clock was 2,402 ms; SSE completion was 2,173 ms; telemetry had zero Gemini requests and four MCP tool calls.

A fresh production Chrome context registered an isolated account and displayed the Delhi alternatives. Desktop and 390px mobile screenshots were captured at `test-results/production-unavailable-alternatives-desktop.png` and `test-results/production-unavailable-alternatives-mobile.png`; these are ignored local artifacts. The browser check reported no console or failed-request errors. Public responses show the backend behavior from b59e602 is live; the Render dashboard deployment ID was not independently read.
## Final mandatory compliance closeout - 2026-12-25

New signups receive a configurable INR 500 budget only when omitted; explicit values and null are preserved, and existing profiles are not changed. The profile editor shows the saved value. Targeted local tests cover this default and enforcement, the four evaluation-token diet values and exact token response shape, and the simulated order lifecycle, confirmation rejection, and cancellation.

The preserved live score remains 37/40. The archived fresh campaign's reported tokens (86,629 input and 1,384 output across 42 requests) correspond to USD 0.00 Free-tier charge and USD 0.0294487 paid-list equivalent at the Google Standard rates dated 2026-12-25. Future evaluation reports now require complete token metadata for totals and explicit prices for list-equivalent estimates.

Targeted verification completed: 6 commerce cases, 1 MCP evaluation-token contract case, and 2 cost-reporting tests passed. The isolated Playwright signup/profile scenario verified INR 500 in the form and passed; its runner hung during web-server teardown after the test passed, so it was stopped. ESLint, all three workspace typechecks, and backend/web production builds passed. The historical 37/40 organizer score was not rerun or changed.
