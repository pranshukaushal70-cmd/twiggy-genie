# Submission checklist

- [x] Public repository with the implementation and reproducible local setup.
- [x] Eight required bearer-authenticated MCP tools and evaluation-token endpoint.
- [x] Explicit human approval, with a separate high-value approval stage.
- [x] Catalog integrity and database migration checks.
- [x] Deterministic and live evaluation evidence with distinct scopes and known gaps.
- [x] Submission package drafted in [SUBMISSION_PACKAGE.md](SUBMISSION_PACKAGE.md); it preserves the 37/40 real-model result and states limitations.
- [x] 3–5 minute interaction script drafted in [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
- [x] Existing sanitized screenshots identified in the demo script; evidence remains local under ignored `test-results/`.
- [ ] Check the authenticated portal for any requirements absent from the local brief.
- [x] Public Render Free frontend/backend and Neon Free database verified: [frontend](https://twiggy-genie-web-ohbm.onrender.com), [backend](https://twiggy-genie-api-f51x.onrender.com), [MCP](https://twiggy-genie-api-f51x.onrender.com/mcp). See deployment evidence and cold-start limitation in [DEPLOYMENT.md](DEPLOYMENT.md).
- [x] Real-model evaluation documented as 37/40 (92.5%) with Cases 5, 15 and 29 and the nutrition-data limitation disclosed.
- [x] Official M1–M6 requirements mapped in `SUBMISSION_PACKAGE.md`; README now includes success, observed violations, average calls, latency, cost status, safe test-access instructions and AI usage disclosure.
- [x] Public repository creation time checked from GitHub metadata: 2026-12-21 21:58:35 IST, after the stated 21 December 00:00 IST threshold.
- [x] No shared test credentials included; UI self-registration and fresh `/api/eval/token` access are documented.
- [ ] Optional: record and review the demo video. The visible official submission form does not require a recorded demo video; check for any separate current official instruction before uploading one.
- [ ] Confirm that the portal accepts the listed screenshots and attach the reviewed files if requested.
- [ ] Verify live availability near submission time; Render Free cold starts/sleep may affect access.
- [ ] Confirm the current portal deadline and final attachment requirements before submission.
- [ ] Continue monitoring service accessibility through 31 January 2027; free-tier uptime is not guaranteed.
- [ ] Submit only after the portal requirements, deadline, required attachments and repository-history condition are confirmed.

See [EVALUATION.md](EVALUATION.md) for the fresh run and its remaining failures before presenting the demo.

## Official rubric status summary

| Requirement | Status |
| --- | --- |
| M1 Authentication/profile/isolation | Signup/login, address, diet, allergen and isolation are implemented. New signup defaults to ₹500 only when budget is omitted; explicit values/null and existing preferences are preserved. Targeted tests verify the profile response and budget enforcement; the profile form displays the returned saved value. |
| M2 Commerce API and simulator | Implemented and covered by API/MCP/security tests, including ETA calculation and closed-restaurant rejection. |
| M3 Remote authenticated MCP | Implemented; all eight tools discovered using the official MCP SDK against the deployed endpoint. Confirmation validation is covered by integration/security tests. |
| M4 Genie ordering and approval | Streaming, multi-turn cart editing, clarification, preview and explicit approval are implemented. Production simulator preview, deliberate approval, placement, all lifecycle states through `DELIVERED`, and separate cancellation were verified; no external fulfillment/payment exists. |
| M5 Deterministic guardrails | Diet, allergens, budget, catalog grounding, confirmation and high-value approval controls are implemented and tested. Kitchen cross-contact cannot be inferred from catalog data. |
| M6 Intent evaluation/reporting | 40 original cases were run; real-model result is 37/40 (92.5%), with 0 observed constraint violations. README reports average calls, latency, USD 0.00 confirmed Free-tier charge and a separate paid-list equivalent. Three failures remain documented. |

The rubric table describes repository evidence, not an independent organizer certification. Production order confirmation and lifecycle remain unverified; lifecycle and cancellation have isolated local simulator coverage.

## Historical Phase 8B checkpoints (superseded by current status above)

- [x] Local production build and isolated-schema API/Next rehearsal passed.
- [x] Official MCP SDK discovered all eight authenticated tools locally.
- [x] Existing local database still has five applied migrations and 120 restaurants/3,000 dishes.
- [x] Cloud provisioning and external smoke checks; see [DEPLOYMENT.md](DEPLOYMENT.md).

## Demo walkthrough

Use [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Show catalog-backed streamed recommendations, cart quantity and total changes, then a simulated checkout preview. Stop before final confirmation; production order confirmation and lifecycle remain unverified. The available official rubric is mapped above and in `SUBMISSION_PACKAGE.md`; full compliance is not claimed because profile budget defaults and some production lifecycle behavior remain unverified.
# Phase 8B checkpoint

- [x] Neon catalog field comparison: 120 restaurants, 3,000 dishes; zero mismatches, duplicates, or orphan dishes.
- [x] Five migrations applied; Prisma drift check clean.
- [x] Three focused seed/verifier tests passed; lint and sequential TypeScript checks passed.
- [x] Both Render Free services configured for Singapore in `render.yaml`.
- [x] Public Render deployment and external endpoint verification (completed in later checkpoints).
- [x] Public smoke: frontend/API, readiness, evaluation token, eight authenticated MCP tools, isolated cart.
- [x] Production Gemini conversation, cart/preview journey, and simulator lifecycle (later evidence is recorded below and in `DEPLOYMENT.md`).
- [x] Production landing, isolated registration, Genie navigation and mobile catalog entry verified after a transient HTTP 502; no overflow or browser errors.
- [x] Production chat streaming, cart and checkout preview browser journey (completed in later checkpoints).
- [x] Production landing, isolated registration, Genie streaming, recommendations, budget follow-up at 390px.
- [x] Historical Add-to-cart control gap was fixed; production cart and preview were verified afterward.
- [x] Add-to-cart control implemented through existing authenticated API; local checks passed.
- [x] Historical Next.js chunk failure was transient; fresh production chunks and the browser journey were verified afterward.
- [x] Fresh production chunks, registration, Genie stream and recommendation add-to-cart; server total ₹92.
- [x] Historical busy-control attempt was superseded by successful production quantity, removal, empty-cart and checkout-preview verification.
- [x] Production cart quantity changes, removal, empty state and checkout preview verified with server totals; stopped before order confirmation.

## Current submission status

- [x] Public Render frontend/backend and Neon catalog verified (120 restaurants, 3,000 dishes).
- [x] Real Gemini production streaming and authenticated discovery of all eight MCP tools.
- [x] Production registration, recommendations, budget follow-up, cart add/update/remove and simulated preview.
- [x] Signup without a budget saved and displayed the ₹500 default; production ordering is simulator-only with no payment/restaurant integration.
- [ ] Real-model organizer evaluation 37/40; cases 5, 15 and 29 remain failed (see EVALUATION.md).
- [ ] Demo video and full authenticated organizer rubric review remain outstanding.
- [ ] Nutrition matching is unverifiable because nutrition fields are absent; account for Render Free cold starts.

Production lifecycle and cancellation are verified in `DEPLOYMENT.md` using isolated authenticated simulator accounts and explicit harness approval. No real-world restaurant order or payment was created.
