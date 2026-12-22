# Submission checklist

- [x] Public repository with the implementation and reproducible local setup.
- [x] Eight required bearer-authenticated MCP tools and evaluation-token endpoint.
- [x] Explicit human approval, with a separate high-value approval stage.
- [x] Catalog integrity and database migration checks.
- [x] Deterministic and live evaluation evidence with distinct scopes and known gaps.
- [ ] Verify five distinct days of meaningful development. The Phase 7 baseline contained commits on December 21 and 22, 2026. Confirm the final public history without changing commit dates.
- [ ] Check the authenticated portal for any requirements absent from the local brief.
- [ ] Deploy during Phase 8B and verify public HTTPS, MCP and streaming. Monitor accessibility through January 31, 2027.
- [ ] Submit after the remaining requirements are verified. The authenticated portal deadline was reported as December 27, 2026 at 11:59 PM IST. An earlier public rules page gave December 26. Use December 26 as the readiness target.

See [EVALUATION.md](EVALUATION.md) for the fresh run and its remaining failures before presenting the demo.

## Demo walkthrough

1. Follow local setup in [README.md](README.md). Open the storefront and show seeded restaurants.
2. Sign in and set a dietary preference, allergen exclusion and budget. In Genie, ask for a meal within those constraints and inspect the tool trace.
3. Add a grounded recommendation and review the cart. Show its exact simulated total and click approval. For high-value checkout, demonstrate that the first approval alone cannot place the order.
4. Open Orders and show status updates. Cancel a still-eligible simulated order.
5. Connect an official MCP SDK client using the [MCP guide](MCP.md). Show discovery and a read-only tool call. Summarize the evidence from [EVALUATION.md](EVALUATION.md).
