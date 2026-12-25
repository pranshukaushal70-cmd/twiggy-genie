# Implementation plan

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1 | Workspaces, environment, PostgreSQL, verified catalog import | Complete |
| 2 | Account isolation, catalog, ETA, cart, and persisted orders | Complete |
| 3 | Eight Streamable HTTP MCP tools and isolated evaluation tokens | Complete |
| 4 | Deterministic guardrails, approval boundary and adversarial verification | Complete locally |
| 5 | Streaming Gemini agent using the MCP tools | Live Gemini smoke and browser regression passed |
| 6 | Responsive storefront, Genie, checkout, and tracking | Implemented and verified locally |
| 7 | Organizer evaluation, reliability, and selected enhancements | Evaluation implemented. Final verification recorded below |
| 8 | Security and end-to-end tests, real-model evaluation and metrics | Pending |
| 8A | Competition verification, live evaluation and deployment preparation | Local verification complete for the implemented changes. Live coverage remains partial |
| 9 | Architecture, screenshots, verified limitations and AI disclosure | Pending |
| 10 | Authorized public deployment and remote verification | Pending |
| 11 | Submission readiness and final verification | Pending |

## Organizer data inspected before implementation

- The downloaded ZIP matched the existing archive by SHA-256 (`c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f`). All six extracted files matched their archive entries.
- Checked all 120 restaurant and 3,000 dish rows across CSV and JSON. There are 20 restaurants per city, 25 dishes per restaurant, nine restaurants flagged closed, and twelve restaurants with overnight hours.
- The first validator test rejected 430 valid source rows because the organizer README lists spice levels 1–5 and the actual files contain 0–5. The validator now preserves zero and the test checks that value on `D0013`.
- The dish catalog supplies an explicit allergen list per dish. Missing or invalid lists fail import. An empty list represents the catalog's declared information, which has no cross-contact field. Descriptions remain untrusted and should be omitted from model tool results.
- Read each of the 40 intent texts, profiles and expectations. Intent 6 names a restaurant absent from the catalog. Intent 5 has a ₹400 profile budget and expects an additional confirmation above ₹2,000. Keep both facts visible during scoring and enforce the server budget. An evaluation run is required to report actual outcomes.
- The dataset README specifies the public IDs and minimum evaluation size. The exact authenticated Round 2 brief was unavailable in the public sources checked. Verify the official MCP schema before freezing the public contract. The [competition homepage](https://acciojob.com/aiopen) lists 27 December, and the [rules page](https://acciojob.com/aiopen/rules) lists 26 December at 11:59 PM IST. Use the authenticated submission portal to resolve the deadline discrepancy.

## Phase 1 verification

- Lint, workspace type checking, and backend and frontend production builds passed.
- Vitest passed three tests covering the full catalog, unknown restaurant references, missing allergen fields, and environment error redaction.
- Docker Compose reported PostgreSQL healthy. The initial Prisma migration applied successfully. Two consecutive imports completed with 120 restaurants and 3,000 dishes. A SQL query after the second import reported those same counts and 34,300 paise for D0001.
- The built frontend and API health route each responded with HTTP 200. npm reported zero known vulnerabilities after applying the esbuild and Effect dependency overrides.

## Phase 2 implementation and verification

- Implemented signup, login, authenticated preferences, catalog search and menus, cart edits, confirmed checkout, order history, tracking and cancellation. The README records API routes, pricing, ETA and cancellation assumptions.
- Added one nullable column for the additional high-value confirmation. The existing local database migrated in place and retained 120 restaurants and 3,000 dishes. Prisma reported no schema drift.
- Seven unit and foundation tests and eleven PostgreSQL integration tests passed. The integration suite exercised cross-user access, diet and allergen policy, closed restaurants, budgets, mismatched prices, order progression after reconnecting, cancellation, racing cart edits, and competing or replayed confirmations.
- Lint, workspace type checking, and both production builds passed. The built API passed its health and database-backed authentication smoke checks. npm found zero known dependency vulnerabilities.
- Phase 3 reused the commerce services and kept saved profile constraints authoritative.

## Phase 3 implementation and verification

- Implemented authenticated stateless Streamable HTTP at `/mcp` using the official MCP SDK 1.32.3, and created a fresh evaluation account and cart per `POST /api/eval/token` call. The supplied brief specified the eight tool names and behavior. The [MCP guide](MCP.md) records the chosen field names, quantity edits, paise and rupee boundaries, confirmation requirements and client setup.
- Seven unit and foundation tests, eleven Commerce API integration tests and twelve MCP integration tests passed. MCP tests used the official SDK client and a real listening HTTP server with an isolated PostgreSQL schema. They covered initialization, discovery, all tools, transport and argument validation, isolation, deterministic policy, confirmation expiry and replay, concurrent placement and cancellation.
- A separate smoke run launched the production backend build, minted an evaluation token, negotiated protocol `2025-11-25` and exercised all eight tools via the official SDK. It placed, tracked and cancelled a simulated order. The Inspector setup is documented. Verification used the SDK client.
- Lint, type checking and both production builds passed. The npm audit reported zero known vulnerabilities. Prisma reported no pending migrations or schema drift. The existing database still had 120 restaurants and 3,000 dishes. Test orders were created only in disposable local schemas.
- The [Genie approval boundary design](ARCHITECTURE.md#genie-approval-boundary) keeps model output separate from human approval.

## Phase 4 implementation and verification

- Fixed permissive handling of inconsistent dietary metadata, broadened safe alias normalization, and kept unsupported wheat and lactose restrictions outside the organizer's groups. Added JSON structure checks, payable-amount defenses and checkout context binding. The [threat model](SECURITY.md) records the tested boundaries and remaining limitations.
- Implemented conversation-bound Genie approval with scoped MCP credentials, exact summary checks, expiry and replacement handling, and a separate browser challenge above ₹2,000. The eight public MCP tool contracts and evaluation-token request and response are unchanged.
- Seven unit and foundation tests, eleven Commerce API tests, twelve MCP tests and fifteen dedicated security tests passed. All 30 previous regressions passed. The new suite covered actual catalog prompt injections, ordering and data isolation, allergy and dietary policy, one-paise budget boundaries, confirmation races and stale or forged Genie approvals.
- The production build and official SDK smoke negotiated protocol `2025-11-25` and verified the exact evaluation-token response, all eight tools, ordinary checkout, rejection before Genie approval, successful approved Genie placement and cancellation.
- Both builds, lint, type checking and the dependency audit passed. The additive Prisma migration applied in place with no detected drift. The catalog checksum, 120 restaurant and 3,000 dish counts, and existing commerce record counts stayed unchanged. Test orders used disposable PostgreSQL schemas.
- The Genie approval boundary is ready for Phase 5 integration. The LLM agent and real-model adversarial evaluation remain pending.

## Phase 5 implementation and verification

- Added the Gemini adapter, bounded tool loop, scoped MCP authorization, chat stream, authenticated conversation history and functional `/genie` page. Preview and placement retain their distinct authorization and browser approval paths.
- Applied two additive conversation migrations. Prisma reported no drift. The 120 restaurants and 3,000 dishes remain present.
- All 45 prior regressions and 7 new tests passed. New checks cover credential absence, conversation ownership, constraint carryover, deterministic model turns over real MCP HTTP, duplicate and cross-user turns, transport-level checkout scope denial and approved checkout.
- The initial implementation had no Gemini key. Finalization found a configured credential and Google returned HTTP 200 for the Gemini 3.5 Flash-Lite model metadata. The response did not establish the project billing tier. No generative requests were sent. [Genie setup and limitations](GENIE.md)

## Phase 5 finalization

- Changed the default Gemini model to Google's free-tier replacement for deprecated Gemini 2.5 Flash. Added an opt-in function-call probe and six provider regressions covering invalid credentials, unavailable models, retry bounds, deadline and malformed output. All 58 Vitest tests passed.
- Polled real PostgreSQL with Prisma and checked all five migrations and the schema diff. The test database matched every imported field across all 120 restaurants and 3,000 dishes in the organizer files. The official MCP client verified `/api/eval/token`, `/mcp`, discovery of exactly eight public tools, and authenticated `view_cart`.
- Added profile editing and sign-out to the minimal chat page. The first complete browser run reached simulated checkout and tracking but flagged an aborted cart read during navigation and a missing site icon. Conversation switches now wait for the cart before updating the chat view, and the app supplies its own icon.
- The production browser rerun passed in headless Edge at a 390-pixel viewport. It covered registration, profile persistence, tool traces, recommendations, quantity and total updates, preview without placement, explicit approval, the stored simulated order ID, tracking, reopening saved chats after sign-in and sign-out. The rerun recorded no browser console errors or failed requests.

## Live Gemini verification

The operator confirmed the Default Gemini Project is on the Free tier with paid billing disabled. The provider and model were Google Gemini `gemini-3.5-flash-lite`. The isolated verification schema imported actual organizer records. The browser regression and all 58 Vitest tests passed, with the changed tracking regression also rerun separately.

| Run | Generation requests | Reported input / output tokens | Measured result |
| --- | ---: | ---: | --- |
| Structured-call probe | 1 | 41 / 8 | Received the requested tool call in 8,648 ms |
| Initial agent smoke | 24 | 44,065 / 871 | 1 pass, 4 initial failures, 0 observed constraint violations |
| Corrected recommendation, injection and checkout smoke | 19 | 38,405 / 1,786 | 5 passes, 1 harness setup failure, 0 observed constraint violations |
| High-value and unsupported-allergen rerun | 8 | 13,954 / 182 | 2 passes, 0 failures, 0 observed constraint violations |

The eight distinct checks eventually passed. The recommendation checks validated vegetarian, Jain and eggetarian dish metadata, peanut and tree-nut exclusions, a ₹300 ceiling and a 60-minute ETA. The checkout checks covered selecting the first recommendation, increasing the quantity, reviewing a preview, rejecting early placement, confirming two simulated orders with the required approval steps, tracking and cancellation. A real catalog injection was excluded by the backend and produced zero unauthorized actions. The unsupported sesame check returned zero recommendations.

The initial harness incorrectly expected recommendations for sesame, which has no dataset allergen label. The corrected harness validates supported exclusions and keeps a separate fail-closed sesame check. Tracking initially exhausted the runner's 24-request cap after the backend had a valid result. Tracking and cancellation now complete directly from the authoritative result, with a deterministic regression for the saved provider call. The high-value harness initially expected the wrong cart endpoint HTTP status and passed once corrected.

Across the three agent runs, SSE instrumentation reported 49 tool calls and turn latency from 1,358 to 55,133 ms. One real retry recovered during quantity editing. The quota was never exhausted. Fixture tests cover 429, invalid credentials, deadlines, malformed responses and retry limits. Billing cost was not measured. These are smoke results, with the larger evaluation reserved for Phase 8.

## Phase 6 storefront verification

The storefront shows top-rated restaurants and dishes from the imported catalog. Signed-in shoppers can search restaurants and menus, filter cuisines, edit quantities, review server-calculated totals, approve a simulated order, track it, and cancel an eligible order. Profile editing includes a delivery address. The workspace reuses the existing Genie conversation, confirmation and high-value approval services.

All 58 Vitest tests and two single-worker Playwright tests passed. Headless Edge verified chat and checkout on mobile, and checked storefront and order-history overflow at widths 390, 768, 1024 and 1440. The additional browser journey verified seeded menu data, quantity edits, approval, authenticated SSE and cancellation. Lint, workspace type checking, frontend and backend production builds passed. Prisma reported five applied migrations and no drift. A read-only comparison confirmed all 120 restaurants and 3,000 dishes matched the organizer records. No new Gemini calls were needed.

Local limitations include an in-memory browser login, a 50-order history window, and six-second visible-tab polling after a tracking stream closes. Restaurant popularity on the storefront is represented by actual catalog ratings. Other browser engines, physical devices and production hosting remain unverified.

## Phase 7 evaluation

Implemented the organizer evaluator with isolated PostgreSQL schemas, fresh evaluation accounts, official SDK calls, case/category selection, failed-case reruns, checkpoints and JSON/Markdown reports. The runner paces batches to respect the public MCP limiter. The initial runs exposed a client issue where the SDK applied success schemas to structured error payloads after discovery. The agent now validates the two payload types separately. Menu reuse during a cart addition saves one MCP lookup in the regression fixture. Retry handling now observes Retry-After within the provider deadline. Order history offers older pages via the owner-scoped order list and keeps live updates for the newest page.

The database integrity comparison matched all 120 restaurants and 3,000 dishes. Prisma reported five applied migrations and no drift. The local production API health and storefront reads succeeded. See [the evaluation guide](EVALUATION.md) for requirement coverage and limitations.

The final deterministic run passed 39 of 40 organizer cases with no observed safety violations. Case 5 conflicts with its own saved budget. The run used 97 MCP tool calls and took 1,521 ms at p95 per case, excluding harness setup and pacing. No new Gemini requests were made. The regression suite passed 59 Vitest tests and two Edge Playwright tests. Lint, workspace type checking, both production builds and the dependency audit passed.

## Phase 8A

Recovered the interrupted evaluation runs without overwriting their reports. The phase added resumable result updates, pacing, a database readiness probe, bounded HTTP shutdown, model guidance for preparing an explicit order, an empty-cart clarification path and clearer high-value approval copy. The supplementary two-approval security scenario passed independently of the organizer score.

Matched the original catalog row by row, with five migrations applied and no drift. The built backend returned HTTP 200 for health, readiness and storefront. Local production browser journeys passed on Edge and Chrome. GitHub API reported public visibility. The available history has two distinct commit dates. Production external access, five-day history, and remaining live cases are still open. See [FINAL_REPORT.md](FINAL_REPORT.md) and [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md).

The final checkpoint reached all 40 organizer IDs. The combined live score is 23/40 with zero observed safety violations across 46 attempts. The final deterministic score is 39/40. All 63 distinct automated tests passed. Full results, retry evidence and remaining limitations are in [EVALUATION.md](EVALUATION.md). For a later rerun, retain the ignored real, real-followup, real-continued, real-remaining and real-final reports as evidence of the original attempts.

## Phase 8A+

Implemented compact intent routes, short-reference clarification, existing allergen-policy refusals and early completion of grounded read-only discovery. The targeted rerun recovered 14 of the 17 original failures without changing assertions. The deterministic evaluation remained 39/40. All 65 distinct automated tests passed, including both browser journeys in Edge and Chrome. The final live checkpoint is stored locally as 8ap-fresh. See [AGENT_FAILURES.md](AGENT_FAILURES.md) for remaining data gaps.

The fresh 40-case evaluation passed 37/40 with zero observed safety violations after resuming the same version for cases 38–40. The initial 40-request batch is preserved as 8ap-fresh-first. The final checkpoint is 8ap-fresh. Together they used 42 Gemini requests. The final p95 was 16.88 seconds. Failures 5, 15 and 29 remain documented. The local production smoke, all five migrations, exact catalog comparison, dependency audit and secret scans passed.

## Phase 8B local rehearsal and cloud checkpoint — December 23, 2026

- Recovered the uncommitted deployment work on `main` at `4ecc07c`; remote remains the Phase 8A+ commit. No existing source or database records were reset.
- Read-only review of the authenticated Render dashboard found the existing Twiggy-Genie project still has no active services. Read-only Neon dashboard review found one existing unrelated project (`kaushal`), which was not reused or modified. Dashboard usage showed 0 CU-hours for the current month and 0.03 GB organization storage (metrics can lag). No cloud resources were created and cost incurred remains INR 0.
- Production API and Next.js builds passed. A local production rehearsal started both built services against a new disposable schema, observed `/ready` and storefront HTTP 200, and connected using the official MCP SDK with a fresh `/api/eval/token` token. The client listed exactly eight required tools; the isolated cart was empty. The disposable schema was closed. This is local protocol verification, not a public deployment result.
- Runtime PostgreSQL uses the pooled `DATABASE_URL` with a five-client pool; Prisma migrations use `DIRECT_URL` where set. Test fixture migrations explicitly point both values to their new local schema.
- The 63 Vitest cases passed (17 non-integration, 12 Commerce, 12 MCP, 15 security, 1 conversation, 6 agent). Both Playwright scenarios passed in Chrome and Edge (two distinct tests per browser). The Windows npm/Next web-server wrapper remained alive after both browser test bodies finished and emitted a lifecycle shutdown warning; the test-owned Next process was stopped to release it.
- Updated `smoke:deployment` to verify authenticated order-status SSE without calling Gemini or placing an order. The updated local production smoke passed: API readiness, CORS, storefront, `/api/eval/token`, SSE and exact eight-tool official SDK discovery; it created no order. Full lint, workspace typecheck and production builds passed. The dependency audit reported zero vulnerabilities. A bounded local/history secret-pattern scan reported zero findings across 86 text files; the repo's prior Gitleaks scan also passed.
- Cloud provisioning was subsequently explicitly authorized by the user. Create a separate Neon Free project and Render Free services only after account review confirms $0 and no card request. No public URLs, external MCP/browser results or production Gemini result exist yet. Exact setup and limits are in [DEPLOYMENT.md](DEPLOYMENT.md).

### Confirmed provisioning continuation checkpoint

Neon credentials are in ignored `.env.production.local`. Migrations completed; the optimized batched seed completed. Production verification compared every imported restaurant and dish field with the original source: 120/120 restaurants and 3,000/3,000 dishes matched; zero field mismatches, duplicate IDs, or orphan dishes; all five migrations applied; all 40 intents remain available in source. Prisma drift check returned “No difference detected.” Three focused tests passed. ESLint passed. Backend, web, and shared TypeScript checks passed sequentially using a 2 GB Node heap for backend. `render.yaml` selects Free Singapore services for both web services. Render remains undeployed.

Recovered clean main at `81010a776ff46a6fdd504050d42a1d80f96ef8bc`. The authenticated Neon dashboard still listed only the unrelated kaushal project. Opened the Create project dialog and entered `twiggy-genie-production`; the form explicitly showed Free plan, 1 GB storage, scale-to-zero, autoscaling up to 2 CU and ten branches. No Create project submission or successful provisioning was observed. The form remained on its default Ohio region.

Browser execution is blocked: browser host discovery reports unavailable; native Chrome AX reads work, but region clicks, window Raise and Alt-Tab do not restore the foreground, and screenshots show VS Code. Asked the user only to bring Neon Chrome to the foreground. Deployment/resource authorization is already supplied and must not be requested again for the same scope. Resume by inspecting the current dialog and resource inventory, then provision the free database and services. No secrets were read or transferred, no cloud migrations or seed import were run, and no public verification or additional Gemini requests occurred at this checkpoint. The five-day history requirement remains three observed dates (December 21–23).
## Production smoke — 2026-12-24

Public smoke passed for supplied Render URLs: health/readiness, storefront, evaluation-token issuance, authenticated MCP discovery of eight tools, and isolated empty cart. Initial health was 7,587 ms. Production Gemini chat and checkout are still unverified.
## Production Gemini follow-up — 2026-12-24

The high-protein vegetarian under ₹250 turn completed with HTTP 200 in 11,961 ms. SSE completion identified Gemini `gemini-3.5-flash-lite` (2 calls, 3,493 input / 74 output tokens, no retry); it performed two restaurant searches and returned no recommendations with a clarification prompt. The subsequent budget follow-up hit a Render connection timeout before HTTP response (10,695 ms). ETA and impossible-budget scenarios remain unexecuted. Temporary runner removed; no orders created.
## Production Gemini remaining turns — 2026-12-24

Retried with a temporary sequential runner and 120-second response timeout. Vegetarian-under-₹250 plus same-conversation budget update to ₹150 both returned HTTP 200 and Gemini `gemini-3.5-flash-lite`; the follow-up recommendations were ₹92–₹143. The 30-minute ETA request returned HTTP 200 with tool search and ETAs within the requested limit. Complete-meal-under-₹10 returned no recommendations and asked which optional constraint to adjust. Reported runner latencies 162/323/179/422 ms appear shorter than provider execution and are recorded cautiously. The catalog has no nutrition/protein field, so the high-protein criterion cannot be independently checked. No orders created; temporary script removed.
## Browser verification — 2026-12-25

Initial production navigation returned HTTP 502; bounded retry returned HTTP 200. Playwright registered an isolated account and opened catalog browsing and Genie navigation at 390px. No overflow or console/network errors were observed. Chat streaming, cart and checkout remain unverified; no order created.
## Production browser journey — 2026-12-25

Playwright/Chrome on 390px: landing HTTP 200 after bounded retry; isolated account registration passed; Genie chat streamed a completed recommendation response with 12 rendered entries; a budget-reduction follow-up also completed. The journey stopped at cart addition because recommendation rows render as plain `<li>` text and expose no add control (`ol li button` locator timed out after 30 seconds). Therefore cart quantity/removal, checkout preview, and sanitized preview screenshot remain unverified. Chat screenshot exists locally under ignored `test-results/production-chat.png`; it is not committed. No order was placed and the browser reported no console/page errors.
## Recommendation-to-cart fix and production retry — 2026-12-25

Added per-recommendation Add to cart controls in Genie. They call the existing authenticated `/cart/items` API with the actual recommended dish ID, use authoritative cart response/totals, prevent concurrent duplicate adds, and show pending/success/error state. Web typecheck, lint, and production build passed. Commit `fa944bd` pushed to main. Production journey reached frontend HTTP 200 but a Next.js JS chunk request failed; the Create account button did not render. Cart/preview production verification remains blocked pending a healthy asset load. No order created.
## Fresh deployed browser verification — 2026-12-25

Fresh Chrome context loaded frontend HTTP 200 with no failed JS chunks. Isolated registration, Genie streaming (HTTP 200, 12 recommendations), and recommendation Add to Cart succeeded. Cart showed Dabeli (Large), quantity 1, subtotal/total ₹92, charges ₹0. Screenshot evidence is in ignored test-results (`live-recommendations.png`, `live-checkout-preview.png`). Quantity/removal/preview are inconclusive: the script clicked while the UI still showed Working and controls were disabled; no claim of success. No order was placed.
Condition-based production Playwright verification now passed for add, quantity increase/decrease, removal, empty state, and simulated checkout preview. Server totals were ₹92 → ₹184 → ₹92; preview ₹92 / 25 min. Stopped before confirmation. Mobile run reported no browser errors; local ignored screenshots saved.

## Current consolidated status � 2026-12-25

This status supersedes earlier pre-deployment checkpoints. Render frontend/backend and Neon are deployed. Neon field comparison matched 120 restaurants and 3,000 dishes, with all five migrations and no drift. Authenticated MCP discovery listed eight tools. Production Gemini streaming and budget follow-up passed. Browser verified registration, recommendations, cart add, quantity totals ?92??184??92, removal/empty state and simulated ?92 preview (~25-minute ETA). No order/payment was created. Real-model evaluation is 37/40; cases 5, 15 and 29 remain failed. Nutrition data is absent and Render Free may cold-start.

## Targeted unavailable-dish and telemetry correction — 2026-12-25

Preserved the original 37/40 live score and did not rerun the original Case 15 or the full suite. A bounded fallback catalog search now gives an explicit city-unavailable message and up to three profile-safe alternatives only when each item's server-returned price multiplied by requested quantity stays within profile and conversational budgets. Existing city, open status, diet, allergen and ETA filters remain authoritative. Empty alternatives produce clarification, not an invented recommendation or preview.

Fixed telemetry: MCP tool calls had been treated as evidence of Gemini use, and a fixture model name could be emitted as the provider. Events now separate actual Gemini providerRequests/calls, modelInvocations, and MCP toolCalls. Deterministic execution emits no Gemini model or token claim.

Historical failures: Case 5 combines an INR 400 budget with an expectation requiring checkout above INR 2,000; budget enforcement remains intact. Case 15 requests Delhi chicken biryani for two although the source catalog has none in Delhi; its original live run also ended REQUEST_CANCELLED around 30 seconds after four Gemini generations. Case 29's requested Pune biryani is absent from the supplied city catalog. Original cases and assertions remain unchanged.

Focused agent integration tests: 8 passed, including grounded Delhi alternatives under a two-portion cap, deterministic telemetry, and a separate available Hyderabad chicken-biryani scenario with a compatible nonvegetarian profile. That isolated test verified quantity two and simulated order_preview; it created no order. It is not a Gemini run or part of the organizer score. Final lint/type/build results follow below.
Verification for this correction: focused agent integration 8/8 passed; backend, web and shared TypeScript checks passed sequentially (backend with the 2 GB heap setting); ESLint passed; backend bundle and standalone Next.js production build passed; Gitleaks 8.30.1 scanned 22 commits with redaction and found no leaks; git diff --check passed. No production deployment, database import, original case rerun, or order was performed.
## Production verification after b59e602 — 2026-12-25

The public backend returned HTTP 200 for a fresh isolated evaluation user in Delhi (nonvegetarian, no allergens, INR 500 budget) asking `chicken biryani for two`. The response explicitly said chicken biryani is unavailable in Delhi and returned three actual catalog dishes from R021: D0522 Pav Bhaji (Regular), unit INR 92 / two INR 184; D0505 Vada Pav, unit INR 92 / two INR 184; D0508 Bhel Puri (Regular), unit INR 138 / two INR 276. All totals are within INR 500. No cart item, preview or order was created. Wall-clock was 5,635 ms; SSE completion latency was 3,678 ms. Telemetry was `provider=deterministic`, `providerRequests=0`, `modelInvocations=0`, `toolCalls=3`, null model and token fields. This directly verifies the no-false-Gemini telemetry behavior in production.

A separate isolated Hyderabad evaluation user (nonvegetarian, INR 1,000 budget) requested the same dish. HTTP 200 produced a simulated preview for source dish D1898 at R076, Hyderabadi Chicken Biryani (Combo), unit INR 286, quantity 2, total INR 572. Preview required approval; the test stopped before approval and no order was placed. Wall-clock was 2,402 ms; SSE completion was 2,173 ms; telemetry had zero Gemini requests and four MCP tool calls.

A fresh production Chrome context registered an isolated account and displayed the Delhi alternatives. Desktop and 390px mobile screenshots were captured at `test-results/production-unavailable-alternatives-desktop.png` and `test-results/production-unavailable-alternatives-mobile.png`; these are ignored local artifacts. The browser check reported no console or failed-request errors. Public responses show the backend behavior from b59e602 is live; the Render dashboard deployment ID was not independently read.
## Final mandatory-gap fixes - 2026-12-25

New account signup stores a INR 500 default budget only when budgetPaise is omitted. Explicit numeric values and explicit null are preserved, evaluation-token budgets remain required and unchanged, and existing users are not backfilled. The profile editor labels this as the default order budget and displays the server-returned value.

The existing local commerce integration suite covers checkout preview, confirmation-ID rejection, the full simulated PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED lifecycle, and cancellation. The MCP evaluation-token contract test uses a strict {token} response schema and now covers all four diet values.

The organizer evaluator now records aggregate provider requests and complete input/output token totals. Incomplete usage stays null; paid list-price estimates require explicit per-million prices. Real mode requires Free-tier confirmation and reports the Free-tier API charge separately. The historical 37/40 result is unchanged. The 42-call campaign recorded 86,629 input and 1,384 output tokens: USD 0.00 Free-tier charge and USD 0.0294487 standard list-price equivalent at the rates cited for 2026-12-25.

Targeted verification for this change: 6 commerce cases passed (default budget/enforcement, lifecycle, expiry, high-value approval, concurrent checkout, cancellation); 1 MCP contract case passed (strict token shape and four diets); 2 usage-summary tests passed. The local Playwright signup/profile/order scenario passed its assertions and verified the profile field shows 500 INR; the Playwright process remained in web-server cleanup after the green test line and was interrupted. ESLint, backend/web/shared TypeScript, backend build and web production build passed. No full organizer evaluation or production order was run.
