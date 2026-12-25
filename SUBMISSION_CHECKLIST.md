# Submission checklist

- [x] Public repository with the implementation and reproducible local setup.
- [x] Eight required bearer-authenticated MCP tools and evaluation-token endpoint.
- [x] Explicit human approval, with a separate high-value approval stage.
- [x] Catalog integrity and database migration checks.
- [x] Deterministic and live evaluation evidence with distinct scopes and known gaps.
- [ ] Verify five distinct days of meaningful development. The Phase 7 baseline contained commits on December 21 and 22, 2026. Confirm the final public history without changing commit dates.
- [ ] Check the authenticated portal for any requirements absent from the local brief.
- [x] Public Render Free frontend/backend and Neon Free database verified: [frontend](https://twiggy-genie-web-ohbm.onrender.com), [backend](https://twiggy-genie-api-f51x.onrender.com), [MCP](https://twiggy-genie-api-f51x.onrender.com/mcp). See deployment evidence and cold-start limitation in [DEPLOYMENT.md](DEPLOYMENT.md).
- [ ] Submit after the remaining requirements are verified. The authenticated portal deadline was reported as December 27, 2026 at 11:59 PM IST. An earlier public rules page gave December 26. Use December 26 as the readiness target.

See [EVALUATION.md](EVALUATION.md) for the fresh run and its remaining failures before presenting the demo.

## Phase 8B checkpoint

- [x] Local production build and isolated-schema API/Next rehearsal passed.
- [x] Official MCP SDK discovered all eight authenticated tools locally.
- [x] Existing local database still has five applied migrations and 120 restaurants/3,000 dishes.
- [x] Cloud provisioning and external smoke checks; see [DEPLOYMENT.md](DEPLOYMENT.md).

## Demo walkthrough

1. Follow local setup in [README.md](README.md). Open the storefront and show seeded restaurants.
2. Sign in and set a dietary preference, allergen exclusion and budget. In Genie, ask for a meal within those constraints and inspect the tool trace.
3. Add a grounded recommendation and review the cart. Show its exact simulated total and click approval. For high-value checkout, demonstrate that the first approval alone cannot place the order.
4. Open Orders and show status updates. Cancel a still-eligible simulated order.
5. Connect an official MCP SDK client using the [MCP guide](MCP.md). Show discovery and a read-only tool call. Summarize the evidence from [EVALUATION.md](EVALUATION.md).
# Phase 8B checkpoint

- [x] Neon catalog field comparison: 120 restaurants, 3,000 dishes; zero mismatches, duplicates, or orphan dishes.
- [x] Five migrations applied; Prisma drift check clean.
- [x] Three focused seed/verifier tests passed; lint and sequential TypeScript checks passed.
- [x] Both Render Free services configured for Singapore in `render.yaml`.
- [ ] Public Render deployment and external endpoint verification.
- [x] Public smoke: frontend/API, readiness, evaluation token, eight authenticated MCP tools, isolated cart.
- [ ] Production Gemini conversation and full checkout/browser journey.
- [x] Production landing, isolated registration, Genie navigation and mobile catalog entry verified after a transient HTTP 502; no overflow or browser errors.
- [ ] Production chat streaming, cart and checkout browser journey.
- [x] Production landing, isolated registration, Genie streaming, recommendations, budget follow-up at 390px.
- [ ] Add-to-cart control on recommendation results; cart and preview browser verification blocked by missing control.
- [x] Add-to-cart control implemented through existing authenticated API; local checks passed.
- [ ] Production cart/preview journey: blocked by failed Next.js chunk request before account UI rendered.
- [x] Fresh production chunks, registration, Genie stream and recommendation add-to-cart; server total ₹92.
- [ ] Quantity/removal/preview browser proof; prior attempt ran while UI was busy and controls disabled.
- [x] Production cart quantity changes, removal, empty state and checkout preview verified with server totals; stopped before order confirmation.

## Current submission status

- [x] Public Render frontend/backend and Neon catalog verified (120 restaurants, 3,000 dishes).
- [x] Real Gemini production streaming and authenticated discovery of all eight MCP tools.
- [x] Production registration, recommendations, budget follow-up, cart add/update/remove and simulated preview.
- [x] No real order or payment created.
- [ ] Real-model organizer evaluation 37/40; cases 5, 15 and 29 remain failed (see EVALUATION.md).
- [ ] Demo video and full authenticated organizer rubric review remain outstanding.
- [ ] Nutrition matching is unverifiable because nutrition fields are absent; account for Render Free cold starts.
