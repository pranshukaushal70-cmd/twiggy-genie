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
