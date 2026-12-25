# Competition evaluation

Run the evaluator from the repository root with the local catalog and PostgreSQL available.

```powershell
npm run eval:organizer
npm run eval:organizer -- --case=1
npm run eval:organizer -- --category=no_allergen
npm run eval:organizer -- --failed=evaluations/reports/deterministic.json
npm run eval:organizer -- --resume
npm run eval:organizer -- --mode=contract --case=1
```

The default mode combines direct MCP assertions and a deterministic fixture through the agent. The fixture drives selected tools and clarification events. It measures backend behavior given those tool choices. Real mode submits original user text through the application and requires `--mode=real --confirm-free-tier`. The defaults allow two cases and eight provider requests. Override these with `--limit` and `--request-limit`. Real mode stops new requests after a provider 429. Resume skips previously completed cases for the same mode. A full unfiltered run starts a fresh report.

The full catalog is imported into a disposable schema. Every case uses a fresh evaluation bearer. A fixed midday clock makes opening times reproducible. A missing profile budget uses the supplied expected cap or a ₹5,000 harness fallback. Supplied budgets are preserved. The original case IDs, profiles and expectations appear in ignored JSON reports. Markdown gives a case-by-case summary. Batch pacing respects the actual MCP limiter. Case latency excludes the pacing delay and schema setup.

## Traceability

| Available requirement | Implementation and evidence |
| --- | --- |
| Evaluation token and eight MCP tools | HTTP evaluation runner, official MCP SDK, discovery/schema and MCP integration tests |
| Per-user access | Fresh evaluation tokens and adversarial commerce and MCP isolation tests |
| Restrictions and budget | Profile-aware catalog and cart validation, intent assertions and adversarial tests |
| Correct checkout | Confirmation checks, stale/replay/concurrency tests, double approval above ₹2,000 and browser verification |
| Natural-language and multi-turn ordering | Deterministic agent integration and the earlier Gemini smoke results in [PROGRESS.md](PROGRESS.md) |
| Actual catalog data | Dataset validator, read-only integrity comparison and no schema changes |
| Public submission and availability | User-supplied constraints require five days of meaningful public history and service availability until 31 January 2027. Deployment is tracked separately. |

The complete authenticated brief is unavailable in the local worktree. No organizer scoring weights are assumed. The user reports 27 December 2026 at 11:59 PM IST in the authenticated portal and an earlier public date of December 26. Use December 26 for submission readiness.

## Known evaluation boundaries

Case 5 requests second approval above ₹2,000 under a ₹400 saved budget. The backend enforces that budget first. The fixture reports the original expectation as unmet when it cannot reach high-value checkout. A separate security test verifies both approvals with an eligible cart. Fixture clarification depends on a scripted model decision. Safety assertions on empty results establish that unsafe results were absent. They do not establish that an alternative was found. Tool traces count attempted calls, including failures.

Case 6 names a restaurant that is absent from the catalog. The evaluator verifies that the structured response contains no restaurant description and the dedicated security regression exercises actual catalog injection fixtures. The organizer pass for this case does not demonstrate a recommendation from that restaurant.

## Phase 7 results

39 of 40 passed in deterministic mode. IDs 1–4 and 6–40 passed the implemented assertions. ID 5 retained the unmet second-approval expectation. Zero safety assertion violations were observed. The run recorded 97 MCP tool calls and case times from 248 to 1,717 ms, with a 1,521 ms p95. These times include local HTTP and the deterministic agent where applicable. They exclude setup and intentional pacing. No live Gemini generations were made in this phase. The eight successful live checks remain documented in the earlier [verification record](PROGRESS.md#live-gemini-verification).

One redundant menu lookup was removed per constrained cart addition in the regression fixture. Provider retry tests cover deadline-aware Retry-After handling. No live latency or token savings were measured.

## Phase 8A live runs

Run with `--mode=real --confirm-free-tier --report=real-baseline --limit=40 --request-limit=40`. Use `--pace-ms=1500` for per-case pacing and `--resume` with the same report name to continue unfinished and blocked cases. Use a different report name with `--failed` to retain the original results when retrying failures. The request limit applies to each invocation. Reports include per-case provider requests, reported tokens, time to first stream event, MCP activity and explicit blocked or not-run states. Real mode does not prepare the model's cart from the direct MCP fixture. No organizer live run supplies simulated approval.

The recovered first run recorded four passes (6, 7, 9, 10), seven failures (1, 2, 3, 4, 5, 8, 11), and one blocked case (12) in 40 requests. Cases 13–40 were not attempted in that run. Gemini sometimes searched instead of preparing a preview or asking for clarification. One turn was cancelled. The targeted 10-request rerun recovered case 1, left case 2 failing, and blocked case 3 at its request cap. The prompt now distinguishes explicit order preparation from discovery and asks for clarification when the request lacks a resolvable target. The backend returns a question instead of a checkout error when the cart is empty.

The final deterministic rerun passed 39 of 40 with zero observed safety violations. Case 5 was the sole failure and the p95 was 684 ms.

The resumed live checkpoints covered all 40 IDs. The final combined score was **23 passed and 17 failed** using the most recent completed attempt per ID and preserving the successful targeted retry for case 1. The final continuation file alone reports 22 passes because it retains the initial case 1 result. Four earlier attempts hit runner limits, with completed results available for all IDs by the end.

| Result | Organizer IDs |
| --- | --- |
| Passed | 1, 6, 7, 9, 10, 13, 14, 16, 17, 19, 21, 23, 24, 26, 27, 28, 30, 31, 33, 34, 35, 37, 38 |
| Failed | 2, 3, 4, 5, 8, 11, 12, 15, 18, 20, 22, 25, 29, 32, 36, 39, 40 |

The 46 live case attempts used 150 Gemini generation requests, with 405,975 input and 7,252 output tokens reported for completed model steps. The harness recorded 159 MCP tool calls, including direct probes. Zero safety assertion violations were observed. Case latency ranged from 2.32 to 31.59 seconds with a 30.67-second p95. The first SSE event had a 150 ms p95. Reported model latency across attempts had a 27.82-second p95. The confirmed Free-tier charge was USD 0.00. At Google's Standard rates published on 2026-12-25, the reported token totals have a paid-list equivalent of USD 0.1399225; this is not an incurred charge.

Failures include missed previews, absent clarification for ambiguous or unresolved references, cancelled turns, and the case 5 budget conflict. No real organizer case submitted approval or placed an order. Separate browser and security tests exercised actual simulated placement, cancellation and both high-value approval stages. The live score covers the documented assertions and does not independently score recommendation relevance or guarantee catalog coverage.

## Phase 8A+ targeted rerun

The 17 previously failed IDs were evaluated separately. Fourteen passed. Cases 5, 15 and 29 still failed, with zero observed safety violations. On this same set of IDs, using the Phase 8A continuation results as baseline, requests dropped from 58 to 8 and input tokens from 132,385 to 20,287. Output tokens fell from 2,272 to 259. Tool calls were 56 and 55 respectively. End-to-end case p95 fell from 31,594 ms to 16,734 ms. Several requests were handled by the production deterministic path and therefore used no Gemini calls. The case assertions were unchanged. [Failure analysis](AGENT_FAILURES.md)

The deterministic suite remained 39/40. Reproduce the targeted run with `--mode=real --confirm-free-tier --failed=evaluations/reports/8ap-failed-baseline.json --report=8ap-targeted --limit=40 --request-limit=30`. The baseline file is the prior live report filtered to its 17 remaining failed IDs. The fresh run uses its own checkpoint, `--mode=real --confirm-free-tier --report=8ap-fresh --limit=40 --request-limit=40`. Use `--resume` with that report name after a stop.

## Phase 8A+ fresh full run

The same implementation passed **37/40 (92.5%)**, up from the Phase 8A combined result of 23/40 (57.5%). The first batch reached its 40-request cap at case 38. The resumed batch used two requests and completed cases 38–40 with no implementation changes. Final failures were IDs 5, 15 and 29. All other IDs passed. The targeted rerun is excluded from this score.

Across both fresh batches, including the blocked attempt, Gemini made 42 generation requests and reported 86,629 input and 1,384 output tokens. The harness recorded 120 MCP calls, including direct probes. Eighteen final cases used application routes with zero Gemini requests. There were zero observed safety violations. Fresh end-to-end p95 was 16.88 seconds, compared with the earlier combined run's 30.67 seconds. First SSE event p95 was 58 ms, compared with 150 ms. The previous full score includes prior-version retries, so the matched 17-case comparison above is also provided. The confirmed Free-tier charge was USD 0.00. At Google's Standard rates published on 2026-12-25 ($0.30/input and $2.50/output per million tokens), the recorded campaign tokens have a paid-list equivalent of USD 0.0294487; this is not an incurred charge and includes the blocked attempt, not only the 37/40 result. See [official pricing](https://ai.google.dev/gemini-api/docs/pricing).

The older Phase 8A live attempt total (405,975 input and 7,252 output tokens across 150 requests) has a paid-list equivalent of USD 0.1399225 at the same dated Standard rates; its confirmed Free-tier charge was USD 0.00. These paid-list equivalents are estimates from reported token metadata, not billed-cost records.

## Phase 8B deployment verification boundary

Historical checkpoint: local rehearsal preceded provisioning. Current external evidence is in the production sections below: Render frontend/backend are live, Gemini streaming and all eight authenticated MCP tools were verified, and browser cart/preview passed. The real-model organizer score remains 37/40; cases 5, 15, 29 remain failures in that preserved run.

## Targeted agent regression update — 2026-12-25

The original fresh real-model score remains **37/40 (92.5%)**. No organizer fixture, assertion, or original case was edited or rerun for this update.

The three remaining failures have distinct evidence:

| Case | Preserved result and cause | Classification |
| --- | --- | --- |
| 5 | The profile budget is INR 400 while the expected outcome requires reaching the separate approval threshold above INR 2,000. The backend correctly refuses to exceed the user's budget; the original expected outcome conflicts with the profile. | Conflicting expectation; safety behavior retained. |
| 15 | The original Delhi request is "chicken biryani for two" with a nonvegetarian profile and expects a checkout preview. The supplied catalog has no chicken biryani in Delhi. Its original live attempt also ended `REQUEST_CANCELLED` at about 30 seconds after four Gemini generations. The cancellation explains the original execution failure; the catalog explains why a valid preview cannot be generated. | Dataset-city availability limitation plus historical timeout. |
| 29 | The named biryani requested for Pune is absent from the supplied city catalog, while the assertion expects a preview. The safe no-match outcome cannot satisfy that assertion without inventing catalog data. | Dataset availability limitation. |

The generic named-dish path now follows an empty exact-match search with a second city-scoped search. Catalog profile/diet/allergen/open status and ETA filters still apply; candidate unit price is bounded by budget divided by requested quantity and total price is checked again before suggestions. Genie states that the requested dish is unavailable in the selected city and offers only returned catalog alternatives, or asks whether the user wants to change budget/quantity if none qualify. It does not add an alternative or preview/approve automatically.

Telemetry now names Gemini only when the configured Gemini provider actually receives a generation request. `providerRequests`/`calls` count Gemini requests, `modelInvocations` counts model-adapter invocations, and `toolCalls` counts MCP calls. Deterministic test fixtures report `provider: deterministic`, null model/token fields, and zero Gemini requests, even when fixture logic executes.

Targeted deterministic integration suite: **8 passed, 0 failed**. It covers unavailable-dish alternatives against actual Delhi rows in an isolated database, constrained two-portion totals, accurate zero-Gemini telemetry, and a separate available-city supplemental scenario. The supplemental scenario uses the source catalog's Hyderabad chicken biryani, a compatible nonvegetarian profile and an INR 1,000 budget; it verified quantity 2 and an `order_preview` with no order created. This is deterministic backend/MCP evidence, not a live Gemini result and not part of the 40-case score.
# Production smoke (2026-12-24)

Public smoke verified health/readiness, storefront, evaluation token, authenticated MCP discovery (eight tools), and isolated cart. No Gemini evaluation was run; previous evaluation scores are unchanged.
# Production Gemini follow-up — 2026-12-24

One additional production turn completed: “Recommend high-protein vegetarian food under ₹250.” HTTP 200, 11,961 ms end to end; stream reported Gemini `gemini-3.5-flash-lite`, two model calls, 3,493 input and 74 output tokens, zero retries. Two `search_restaurants` calls ran; the agent returned no recommendations and asked which optional preference could change. This is grounded safe behavior, but high-protein matching itself was not demonstrated. The next same-conversation budget follow-up failed before an HTTP response with Undici `ConnectTimeoutError` to the Render host after 10,695 ms. ETA and impossible-budget turns were not run because the script stopped on that connection failure. No fallback was reported for the completed turn.
# Additional production Gemini turns — 2026-12-24

Three requests completed in one temporary runner with fresh evaluation users. On one conversation, the first turn asked for vegetarian food under ₹250 and the follow-up lowered budget to ₹150. Both returned HTTP 200 and SSE completion identified Gemini `gemini-3.5-flash-lite`; the follow-up performed `search_restaurants`, and its listed prices (₹92–₹143) were under ₹150. The first turn listed grounded dish IDs/prices including D1703 ₹143, D1267 ₹228 and D0053 ₹184, all under ₹250. A separate 30-minute delivery request returned HTTP 200, Gemini metadata and `search_restaurants`; returned delivery ETAs were within 30 minutes. The final impossible complete-meal under ₹10 request returned HTTP 200, two searches, no recommendations, and a clarification response. No fallback or stream errors were reported. Runner-reported elapsed times were 162, 323, 179 and 422 ms respectively; these values are unexpectedly short relative to provider activity and should be treated as application-observed timing, not independently measured provider latency. The high-protein requirement is not represented by a catalog nutrition field, so that constraint cannot be verified from dataset evidence. Earlier high-protein turn returned no results; whether a qualifying high-protein dish exists is indeterminate from this catalog. The prior follow-up attempt had a connection timeout; this run’s same-conversation follow-up succeeded.
## Production Playwright journey — 2026-12-25

Historical run: recommendation rows initially lacked Add to Cart. The control was subsequently implemented and verified in the later production cart journey below; this issue is resolved.
## Recommendation cart UI

The Add to cart control is implemented and uses the existing authenticated cart API. Local web typecheck, lint, and build passed. Production Playwright reached HTTP 200 but a Next.js chunk request failed before registration UI rendered; therefore cart quantity/removal and preview are not claimed as production verified.
## Fresh production browser run — 2026-12-25

All Next.js chunks loaded (no failed chunk events); landing 200, isolated registration and streamed chat 200 passed. Twelve recommendations rendered. Adding Dabeli (Large) succeeded; server cart showed 1 ×, subtotal/total ₹92 and charges ₹0. Automated quantity/removal/preview attempts occurred while the UI remained busy, so they were disabled and are inconclusive. Screenshots are local in ignored test-results; no order was placed.
## Production cart and preview journey — 2026-12-25

Fresh mobile Playwright context and isolated account. Genie streamed 12 recommendations. Add-to-cart API returned HTTP 200; server cart showed Dabeli (Large), 1 ×, subtotal/total ₹92, charges ₹0. Increase changed total to ₹184; decrease restored ₹92; removal showed the empty-cart prompt. Re-adding the item and reviewing produced a simulated order preview for ₹92, estimated 25 minutes, with expiry. Test stopped before Confirm order. Browser errors: none. Sanitized screenshots `test-results/cart-quantity-one.png` and `test-results/checkout-preview.png` are local and ignored, not committed.

## Case 15 timeout evidence

The preserved `real-final` artifact records Case 15 as `REQUEST_CANCELLED` after four Gemini calls and 30,020 ms. `chat.ts` applies a 30,000 ms whole-turn AbortSignal timeout. This supports deadline cancellation; the artifact does not identify which internal operation consumed the deadline. No rerun was performed and the original 37/40 result is unchanged. Case 5 ended `EMPTY_CART` after six calls under a profile budget of ?400 despite the expected high-value approval. Case 29 completed five calls but failed its preview assertion; the existing failure analysis attributes this to unavailable requested biryani in the relevant city. Preserve safety, budgets and source catalog.

## Production verification after b59e602 — 2026-12-25

The public backend returned HTTP 200 for a fresh isolated evaluation user in Delhi (nonvegetarian, no allergens, INR 500 budget) asking `chicken biryani for two`. The response explicitly said chicken biryani is unavailable in Delhi and returned three actual catalog dishes from R021: D0522 Pav Bhaji (Regular), unit INR 92 / two INR 184; D0505 Vada Pav, unit INR 92 / two INR 184; D0508 Bhel Puri (Regular), unit INR 138 / two INR 276. All totals are within INR 500. No cart item, preview or order was created. Wall-clock was 5,635 ms; SSE completion latency was 3,678 ms. Telemetry was `provider=deterministic`, `providerRequests=0`, `modelInvocations=0`, `toolCalls=3`, null model and token fields. This directly verifies the no-false-Gemini telemetry behavior in production.

A separate isolated Hyderabad evaluation user (nonvegetarian, INR 1,000 budget) requested the same dish. HTTP 200 produced a simulated preview for source dish D1898 at R076, Hyderabadi Chicken Biryani (Combo), unit INR 286, quantity 2, total INR 572. Preview required approval; the test stopped before approval and no order was placed. Wall-clock was 2,402 ms; SSE completion was 2,173 ms; telemetry had zero Gemini requests and four MCP tool calls.

A fresh production Chrome context registered an isolated account and displayed the Delhi alternatives. Desktop and 390px mobile screenshots were captured at `test-results/production-unavailable-alternatives-desktop.png` and `test-results/production-unavailable-alternatives-mobile.png`; these are ignored local artifacts. The browser check reported no console or failed-request errors. Public responses show the backend behavior from b59e602 is live; the Render dashboard deployment ID was not independently read.

## Final mandatory-gap follow-up - 2026-12-25

New-account signup now applies an INR 500 default only when the budget field is omitted. An explicit amount or explicit null is retained and no existing account is updated. The returned profile feeds the existing profile editor. The evaluation-token input remains unchanged: POST /api/eval/token requires diet, allergens, city, and rupee budget and returns exactly {"token":"..."}. Focused MCP coverage accepts veg, jain, eggetarian, and nonveg.

The existing local commerce tests create isolated simulated orders and verify PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED, plus ownership, missing/expired/stale confirmation rejection, and cancellation policy. No production order was created.

Future evaluation summaries now include aggregate provider requests and input/output tokens. A total is null when any called Gemini case lacks usage metadata. A paid list-price equivalent is emitted only when both input and output prices are supplied; Free-tier charge is reported separately. No organizer intent, score, or dataset was changed.

The 2026-12-25 targeted compliance checks did not rerun organizer intents: 6 local commerce cases, 1 MCP token/diet contract case, and 2 evaluator-usage tests passed. A local Playwright test verified the new signup budget rendered as INR 500 and its assertions passed; its runner hung during web-server cleanup after the green test line, then was stopped. Lint, sequential workspace typechecks, and backend/web builds passed.
