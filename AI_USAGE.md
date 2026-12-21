# AI usage disclosure

Codex assisted with the TypeScript workspaces, Prisma catalog import and commerce services, the official MCP SDK integration, test cases and project documentation. Phase 3 reused the existing JWT, catalog, cart, confirmation and order services. The supplied organizer brief establishes the endpoint, authentication and required tools. The repository's typed tool arguments and results are implementation decisions documented in the [MCP guide](MCP.md).

The local organizer dataset supplied the restaurant and dish records and all 40 sample intents. They were inspected and kept outside Git. Integration tests use a subset of those records in temporary PostgreSQL schemas. No LLM was used during the MCP tests and no LLM evaluation scores are reported. The actual verification record appears in [project progress](PROGRESS.md).

The operator should independently review the security boundaries and be ready to explain the account-scoped bearer checks, stateless SDK transport, catalog filtering, and atomic checkout during the walkthrough. No human code review is recorded here.
