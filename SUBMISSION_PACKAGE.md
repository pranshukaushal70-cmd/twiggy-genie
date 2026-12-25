# Twiggy Genie — Submission Package

## Project title

**Twiggy Genie: A Safer Food Order, Powered by Conversation**

**One-line description:** An AI food-ordering assistant that grounds recommendations in a verified restaurant catalog and routes cart and checkout actions through authenticated MCP tools and deterministic safeguards.

## Abstract

Choosing food is a constrained decision: diners balance taste, delivery time, budget, dietary needs and allergens, then still need to trust the final cart and price. Twiggy Genie brings those steps into a conversational ordering workspace. The Genie agent uses Gemini for natural-language interaction and the official Model Context Protocol (MCP) tools to search the live catalog, edit a cart and prepare a checkout preview. The system retains user and conversation constraints, uses original restaurant and dish IDs, and returns server-calculated prices and delivery estimates. Backend services enforce profile restrictions, availability, budget limits and checkout validity regardless of model output. A preview requires explicit user approval before simulated placement; orders above INR 2,000 require a separate second approval. The deployed catalog contains 120 restaurants and 3,000 dishes verified field by field against the supplied source. The preserved real-model evaluation result is 37/40 (92.5%); remaining failures and dataset limitations are documented rather than hidden.

## Problem and solution

Food ordering interfaces make users repeat preferences across search, menu, cart and checkout. Conversational agents can simplify that flow, but can also recommend unavailable or unsafe dishes, invent prices or treat a request as permission to purchase.

Twiggy Genie accepts natural-language requests, combines them with the authenticated profile and conversation state, and searches the actual catalog. It uses the same commerce and MCP services for recommendation follow-through, cart edits and preview. The backend remains authoritative for safety, price and approval decisions.

## Key features and differentiators

- Natural-language restaurant and dish discovery with streamed tool activity.
- Real catalog-grounded dish IDs, server prices, availability and delivery estimates.
- Multi-turn constraint retention, including budget changes.
- Dietary and allergen filtering, city/open-status filtering and budget enforcement across catalog, cart and checkout paths.
- Recommendation-to-cart controls backed by the existing authenticated cart API.
- Quantity edits, removal and authoritative subtotal/charge/total updates.
- Expiring previews bound to the authenticated user, cart revision and validated totals.
- Explicit approval boundary; separate approval for orders strictly above INR 2,000.
- Remote authenticated Streamable HTTP MCP, using the same tools as the Genie agent.
- Clear unavailable-dish responses with locally available alternatives when eligible alternatives exist.

## Architecture and technology

```text
Next.js browser workspace
        | authenticated JSON and SSE
        v
Express API and Genie orchestrator
        | scoped bearer / official MCP SDK
        v
Stateless Streamable HTTP MCP (/mcp)
        |
        +--> catalog, cart, checkout and order services
                    |
                    v
              Prisma / PostgreSQL (Neon production)

Genie orchestrator <--> Gemini tool-calling provider
```

- **Frontend:** Next.js and React with TypeScript.
- **Backend:** Node.js and Express with TypeScript.
- **Data:** PostgreSQL and Prisma; five existing migrations are applied in production.
- **Agent/provider:** Gemini `gemini-3.5-flash-lite` was used in the recorded live evaluation and production conversation checks. Some straightforward named-order flows are handled deterministically; telemetry distinguishes those paths from Gemini requests.
- **Tool protocol:** Official MCP TypeScript SDK over stateless Streamable HTTP.
- **Validation:** Zod schemas for API and MCP inputs/outputs.
- **Hosting:** Render Free frontend/backend and Neon Free PostgreSQL. Free-tier cold starts may delay service access.

The production database was verified to contain exactly 120 restaurants and 3,000 dishes, matched field by field to the source, with no duplicate IDs or orphan dishes and no Prisma schema drift.

## Gemini and MCP tools

Gemini interprets user language and can select typed tools. Tool arguments and outputs are schema-validated. The model has no direct database, filesystem or unrestricted HTTP access. The agent uses a scoped user/conversation credential and cannot create or record the user's approval. The production backend can route clearly recognized named quantity requests deterministically; this is reported as deterministic with zero Gemini requests, not as a Gemini completion.

The eight public authenticated MCP tools are:

1. `search_restaurants` — find restaurants and matching catalog dishes with supported filters.
2. `get_menu` — retrieve a restaurant's actual menu and filtered dish fields.
3. `add_to_cart` — add or change a dish quantity using server-side catalog prices.
4. `view_cart` — return the user's current cart and calculated totals.
5. `preview_order` — create a short-lived, validated order preview.
6. `place_order` — place an order only when the required approval credentials are valid.
7. `track_order` — read the authenticated user's order status.
8. `cancel_order` — cancel an owned order when policy allows.

**Public MCP endpoint:** <https://twiggy-genie-api-f51x.onrender.com/mcp>

## Safety and approval

- User identity is derived from a verified bearer token. Tool callers cannot authorize themselves by submitting a user ID.
- Catalog filtering and cart/checkout validation apply stored dietary and allergen restrictions. The system does not claim to control kitchen cross-contact.
- Budgets enter in INR and monetary calculations use integer paise. Prices and charges come from backend catalog/checkout services, not model arguments.
- Unavailable items are not invented. If a requested named dish is absent in the user's city, the agent explains the no-match and can offer returned alternatives that satisfy profile and quantity-budget filters.
- Preview state is short-lived and tied to user, cart revision, current prices and constraints. Cart/profile changes invalidate stale previews; replay and concurrent duplicate placement are guarded.
- The UI must display the exact preview and receive explicit user approval before simulated placement. Above INR 2,000 a distinct second approval is required.
- Production verification stopped at preview; no real production order or payment was created.

## Evaluation and verified results

- **Organizer deterministic evaluation:** 39/40 (97.5%). Case 5 remains a conflict between a profile budget of INR 400 and an expected high-value approval above INR 2,000.
- **Preserved real-model organizer evaluation:** 37/40 (92.5%). Do not combine targeted retries or later regression cases into this historical score.
- **Remaining original failures:** Case 5 has the budget/expectation conflict; Case 15 asks for chicken biryani for two in Delhi, where the supplied catalog has no chicken biryani (the original attempt also timed out near 30 seconds after four Gemini generations); Case 29 expects a Pune biryani preview for an item absent from the supplied city catalog. The source fixtures/assertions were not changed.
- **Targeted tests after the agent correction:** 8/8 agent integration tests passed. They cover deterministic telemetry, profile-safe unavailable-item alternatives, and a separate available Hyderabad chicken biryani request for two that produced a simulated preview without creating an order. This supplement is not a live-model score.
- **Production browser:** Registration, streamed recommendations, budget follow-up, cart add, quantity increase/decrease, removal, server totals INR 92 → INR 184 → INR 92, and simulated preview INR 92 with estimated 25-minute delivery were verified. No confirmation was submitted.
- **Targeted production verification after `b59e602`:** Delhi alternatives were actual catalog rows under an INR 500 two-item budget. Telemetry showed deterministic, zero Gemini requests and three MCP calls. A separate Hyderabad production preview used catalog dish D1898 at INR 286 × 2 = INR 572 and stopped before approval.
- **Security/build evidence:** Gitleaks scans reported no leaks; lint, sequential workspace TypeScript checks and production builds passed in the recorded finalization. The last targeted agent suite passed 8 tests.

### Limitations

- The authenticated complete official competition rubric is not available in the repository. No claim of complete rubric compliance is made.
- Catalog data has no nutrition fields; high-protein suitability cannot be independently verified.
- Render Free services can cold-start or sleep. Continuous availability through January 31, 2027 is not guaranteed by these checks.
- Production order confirmation and the complete order lifecycle were not verified in the production browser journey. No real payment integration exists.
- The original 37/40 result remains the reported real-model score; the supplemental deterministic tests do not change it.

## Final submission checklist

- [x] Public GitHub repository: <https://github.com/pranshukaushal70-cmd/twiggy-genie>
- [x] Frontend: <https://twiggy-genie-web-ohbm.onrender.com>
- [x] Backend: <https://twiggy-genie-api-f51x.onrender.com>
- [x] Authenticated MCP: <https://twiggy-genie-api-f51x.onrender.com/mcp>
- [x] Production catalog integrity and MCP discovery evidence documented.
- [x] Evaluation score and limitations stated without changing the original results.
- [x] Compare the available official M1-M6 rubric against repository evidence; documented limits remain in the traceability table.
- [ ] Optional: record and review a short walkthrough; the visible official submission form does not require a recorded demo video.
- [ ] Confirm the current portal deadline and final attachment requirements before submission.
- [ ] Submit the entry through the organizer portal. No submission has been made.

## Official rubric traceability

| Requirement | Status and evidence |
| --- | --- |
| M1 — signup/login, address, diet, allergens, default budget and isolation | Signup/login, address, diet, allergen, and per-user isolation behavior are implemented and tested; production registration was browser-verified. New signups default to ₹500 only when the budget field is omitted. A supplied numeric budget or explicit null is preserved. Existing accounts are unchanged. No shared production test login is published; use `/signup` or the fresh evaluation-token flow. |
| M2 — cuisine/veg/price/rating/ETA filters, menus, cart, orders, closed-restaurant rejection and status simulator | Implemented in catalog/cart/orders services. `apps/backend/src/commerce.integration.test.ts`, `mcp.integration.test.ts` and security tests cover filters, closed restaurants, ownership and lifecycle transitions. ETA uses prep time plus distance-based travel; without saved coordinates it uses the documented approximate city-center fallback. |
| M3 — remote Streamable HTTP, bearer auth, typed schemas, exact eight tools, confirmation validation and external client | Public `/mcp`; exact names listed above. Production discovery was verified with the official MCP SDK and a fresh evaluation token. Integration/security tests cover missing, malformed, expired, replayed and scoped confirmations. |
| M4 — natural-language ordering through the same MCP tools, multi-turn quantity/replacement, clarification, preview and approval | Implemented. `chat.integration.test.ts` includes quantity-two preview, explicit approval boundary and a targeted multi-turn replacement test. Production verified streaming, budget follow-up, cart edits and preview; production order confirmation was deliberately not submitted. |
| M5 — code-enforced diet/allergen/budget, prompt-injection defense and second approval above INR 2,000 | Enforced in backend services. `security.integration.test.ts` contains allergen/diet/profile-overrides, adversarial catalog text, budget and approval/replay cases. Catalog metadata cannot establish kitchen cross-contact. |
| M6 — at least 25 original intents, README evaluation metrics | All 40 original intents have an end-to-end live evaluation record. README reports 37/40 success, zero observed constraint violations, 2.95 recorded calls/case, 3,816 ms mean case latency, 16.88 s p95, USD 0.00 confirmed Free-tier charge and a separately labeled paid-list equivalent. Original failures remain visible. |

## Good-to-have and bonus status

- **Streaming and readable tool traces:** implemented and production browser-verified.
- **Preference memory from past orders:** not verified as recommendation personalization. The agent receives order data for relevant tracking/cancellation turns, but this is not presented as a preference-learning feature.
- **Live order tracking pushed into chat:** `track_order` returns status in a chat turn and the order UI has an authenticated updates stream with polling fallback. Unsolicited status events are not pushed into the active chat transcript.
- **Voice input/output:** not implemented.
- **Hinglish:** no explicit, separately evaluated Hinglish feature is claimed.
- **Shared-link group ordering:** not implemented.
- **Time/weather suggestions:** weather-based suggestions are not implemented; no external weather source is configured.

The GitHub API reported repository creation at `2026-12-21T16:28:35Z` (21 December, 21:58:35 IST), after the stated 21 December 00:00 IST threshold. A fresh isolated production browser context completed registration and the documented chat/cart journey. This does not guarantee uptime through 31 January; Render Free can cold-start or sleep, so availability must be monitored until that date.

## Potential judging questions

**How do you prevent an LLM from placing an order by itself?**

The model cannot create approval. A preview is persisted and shown to the user; backend approval is bound to the user and cart snapshot. Placement checks approval, expiry, policy and replay state. High-value orders require a distinct second approval.

**What makes recommendations trustworthy?**

The agent must search through MCP and returns catalog-backed IDs and server values. Backend policies revalidate profile restrictions, availability and current prices before cart or checkout operations.

**Why is the real-model score 37/40?**

Case 5's expected high-value approval conflicts with its INR 400 profile budget. Cases 15 and 29 request biryani in cities where the supplied catalog has no matching item. We preserve the data, budget guardrail and original score rather than fabricating a pass.

**Can you verify high-protein recommendations?**

Not from this dataset. It has no nutrition/protein fields, so the suitability cannot be independently established.

**Are the displayed orders real?**

No payments or restaurant integrations are involved. Order behavior is simulated. The production walkthrough ended at checkout preview and did not confirm an order.

**Does the app guarantee allergy safety in the kitchen?**

No. It excludes dishes using declared catalog metadata and profile constraints. It cannot verify kitchen cross-contact.

**Is every production chat response generated by Gemini?**

No. Gemini tool-calling is integrated and was exercised in live evaluation. Some unambiguous named-order paths are deterministic; telemetry reports zero Gemini requests for those turns.

**Has the complete official rubric been satisfied?**

The available official M1–M6 rubric is mapped above. Production order confirmation/lifecycle were intentionally not exercised; simulated lifecycle is verified locally. No score or test assertion was changed to conceal these limits.
