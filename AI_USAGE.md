# AI usage disclosure

Codex analyzed Phase 8A+ failures and implemented the compact intent path, clarification rules and lower-call catalog discovery. Regression tests use a fixture alongside the actual MCP server and PostgreSQL. Live-enabled results include cases handled entirely by application logic and record their zero provider requests.

Codex extended the Phase 8A live evaluation harness, reviewed observed failures, added readiness and shutdown checks, and prepared the competition handoff. Automated fixture results and live provider results have separate evidence.

Codex implemented the Phase 7 organizer runner, MCP error handling, request reduction, retry timing and order-history pagination. The prior Gemini smoke evidence is kept separate from tests that supply model decisions.

Codex assisted with the TypeScript workspaces, Prisma catalog import and commerce services, the official MCP SDK integration, test cases and project documentation. Phase 3 reused the existing JWT, catalog, cart, confirmation and order services. The supplied organizer brief establishes the endpoint, authentication and required tools. The repository's typed tool arguments and results are implementation decisions documented in the [MCP guide](MCP.md).

The local organizer dataset supplied the restaurant and dish records and all 40 sample intents. They were inspected and kept outside Git. Integration tests use a subset of those records in temporary PostgreSQL schemas. No LLM was used during the MCP tests and no LLM evaluation scores are reported. The actual verification record appears in [project progress](PROGRESS.md).

Phase 4 used Codex to audit deterministic policy, implement the persisted approval and scoped MCP flow, and write adversarial tests. These tests drive real API and MCP endpoints with production guardrails and synthetic identities. Approval state is written by the backend from typed authenticated browser actions. The tests verify this boundary without a model supplying approval.

Phase 5 used Codex for provider integration, restricted MCP orchestration, conversation storage, chat streaming, UI and deterministic test fixtures. The fixtures exercise the real database and MCP transport. A Gemini key was unavailable, so live model calls were not measured.

The operator should independently review the security boundaries and be ready to explain the account-scoped bearer checks, stateless SDK transport, catalog filtering, and atomic checkout during the walkthrough. No human code review is recorded here.
# Phase 5 finalization

Codex subsequently implemented the Phase 6 storefront and authenticated ordering workspace, including local browser automation with a deterministic provider. No live model results were inferred from browser tests.

Codex added profile and sign-out controls, provider error regression tests, an opt-in Gemini probe and a Playwright browser fixture backed by real MCP and PostgreSQL. The fixture supplies deterministic model responses. Google model metadata and generative model responses are recorded separately.

The project owner confirmed Free-tier billing in Google AI Studio before Codex ran real Gemini generation. Live verification used synthetic accounts, a disposable PostgreSQL schema, and catalog records from the local organizer files. [Live run results](PROGRESS.md#live-gemini-verification)

## Phase 8B

Codex prepared the Render Blueprint and production smoke script, then assisted with deploying the frontend and backend to Render Free and importing the verified catalog into Neon Free. Production smoke and browser journeys verified authenticated MCP discovery, Gemini streaming, cart changes and preview. No credentials were committed. See `DEPLOYMENT.md` and `PROGRESS.md` for evidence and limitations.

Current status supersedes earlier checkpoint statements: Render frontend/backend and Neon are deployed; real production Gemini was confirmed. Browser verification covered registration, streamed recommendations, budget follow-up, cart add/quantity change/removal and simulated preview. No order was placed. Evaluation is 37/40. Nutrition suitability is unverifiable without nutrition fields; Render Free can cold-start.
