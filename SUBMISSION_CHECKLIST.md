# Submission checklist

- [x] Public repository with the implementation and reproducible local setup.
- [x] Eight required bearer-authenticated MCP tools and evaluation-token endpoint.
- [x] Explicit human approval, with a separate high-value approval stage.
- [x] Catalog integrity and database migration checks.
- [x] Deterministic and live evaluation evidence with distinct scopes and known gaps.
- [x] Submission package drafted in [SUBMISSION_PACKAGE.md](SUBMISSION_PACKAGE.md); it preserves the 37/40 real-model result and states limitations.
- [x] 3–5 minute interaction script drafted in [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
- [x] Existing sanitized screenshots identified in the demo script; evidence remains local under ignored `test-results/`.
- [ ] Verify five distinct days of meaningful development. The Phase 7 baseline contained commits on December 21 and 22, 2026. Confirm the final public history without changing commit dates.
- [ ] Check the authenticated portal for any requirements absent from the local brief.
- [x] Public Render Free frontend/backend and Neon Free database verified: [frontend](https://twiggy-genie-web-ohbm.onrender.com), [backend](https://twiggy-genie-api-f51x.onrender.com), [MCP](https://twiggy-genie-api-f51x.onrender.com/mcp). See deployment evidence and cold-start limitation in [DEPLOYMENT.md](DEPLOYMENT.md).
- [x] Real-model evaluation documented as 37/40 (92.5%) with Cases 5, 15 and 29 and the nutrition-data limitation disclosed.
- [ ] Record the demonstration video and review it for credentials/personal information before upload.
- [ ] Confirm that the portal accepts the listed screenshots and attach the reviewed files if requested.
- [ ] Verify live availability near submission time; Render Free cold starts/sleep may affect access.
- [ ] Confirm current portal deadline and any five-distinct-day commit-history requirement in the organizer portal; do not infer these from repository notes alone.
- [ ] Submit only after the portal requirements, deadline, required attachments and repository-history condition are confirmed.

See [EVALUATION.md](EVALUATION.md) for the fresh run and its remaining failures before presenting the demo.

## Phase 8B checkpoint

- [x] Local production build and isolated-schema API/Next rehearsal passed.
- [x] Official MCP SDK discovered all eight authenticated tools locally.
- [x] Existing local database still has five applied migrations and 120 restaurants/3,000 dishes.
- [x] Cloud provisioning and external smoke checks; see [DEPLOYMENT.md](DEPLOYMENT.md).

## Demo walkthrough

Use [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Show catalog-backed streamed recommendations, cart quantity and total changes, then a simulated checkout preview. Stop before final confirmation; production order confirmation and lifecycle remain unverified. The full authenticated official rubric has not been reviewed, so complete rubric compliance is not claimed.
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
