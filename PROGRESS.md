# Implementation plan

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1 | Workspaces, environment, PostgreSQL, verified catalog import | Complete |
| 2 | Account isolation, catalog, ETA, cart, and persisted orders | Complete locally |
| 3 | Eight Streamable HTTP MCP tools and isolated evaluation tokens | Pending |
| 4 | Deterministic policy checks and atomic confirmation consumption | Pending |
| 5 | Streaming Gemini agent using the MCP tools | Pending |
| 6 | Responsive storefront, Genie, checkout, and tracking | Pending |
| 7 | Voice, Hinglish, preference memory, and live updates | Pending |
| 8 | Security and end-to-end tests, real-model evaluation and metrics | Pending |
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
- Phase 3 can reuse the same commerce services. Verify the authenticated Round 2 brief before freezing MCP schemas, and keep saved profile constraints authoritative.
