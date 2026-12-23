# Twiggy Genie architecture

Genie routes narrowly recognized ordering and clarification patterns through deterministic orchestration. The regular model loop remains available for other language. Read-only catalog queries stop after grounded recommendations or two catalog rounds. Both paths use the same MCP credentials and policy checks.

Production probes can use /health for process liveness and /ready for PostgreSQL connectivity. The API drains open HTTP connections on shutdown, then closes remaining connections after ten seconds.

The organizer evaluator starts the actual Express application on loopback, imports the catalog into an isolated schema and acquires a fresh evaluation token for each original intent. The fixture and optional Gemini mode use the same agent and MCP transport. See [evaluation design and limits](EVALUATION.md).

```mermaid
flowchart LR
    External["External MCP client"] -->|"Bearer JWT, Streamable HTTP"| MCP["Express /mcp and MCP SDK"]
    REST["Storefront or evaluation client"] -->|"JSON /api"| Auth["Express account and commerce API"]
    Auth --> Services["Account, catalog, cart, checkout and order services"]
    MCP --> Services
    Services --> DB[("PostgreSQL via Prisma")]
    Import["Validated organizer catalog import"] --> DB
    Worker["Order progression worker"] --> DB
    Browser["Genie browser approval endpoints"] --> Orchestrator["Trusted checkout orchestrator"]
    Orchestrator -->|"Scoped JWT and existing MCP tools"| MCP
```

The API uses the same commerce service instances for REST and MCP. MCP receives a bound user identity from the verified JWT. The transport validates browser Origin where supplied, bounds JSON, limits requests and creates an SDK server for that request. The SDK handles initialization, version negotiation, tool discovery and calls. Zod validates application arguments and results. Closed restaurants, incompatible dishes and over-budget carts are rejected by the commerce services irrespective of caller.

## Data model

- A user has one cart and owns many orders. Evaluation accounts use the same model with a read-only profile and an atomically created empty cart.
- A restaurant owns its catalog dishes and fulfills only its own single-restaurant carts. Cart lines refer to dishes and carry quantities. Restaurant IDs and dish IDs come from the organizer.
- A confirmation belongs to a cart and the same user. It stores a digest, cart revision, item quantities and unit prices, total, expiry and consumption timestamp. High-value previews can have an additional confirmation digest.
- A new confirmation includes a digest of the current profile and delivery context. A Genie confirmation has a linked approval with a conversation ID, approval timestamps, supersession state and, for high-value orders, a separate browser challenge digest. Ownership, cart revision, amount and expiry come from the linked confirmation.
- An order refers to its unique consumed confirmation and contains immutable item and price snapshots. Status and the next transition time are persisted. Tracking and the worker can catch up from those persisted fields.

## Confirmation lifecycle

```mermaid
flowchart TD
    Cart["Current cart and profile"] --> Validate["Validate opening hours, diet, allergens, quantities, current prices and budget"]
    Validate --> Preview["Store short-lived preview and return confirmation ID"]
    Preview --> Approval["Client shows exact cart and requests explicit human approval"]
    Approval --> High{"Above INR 2,000?"}
    High -->|Yes| Secondary["Separate human approval and second confirmation ID"]
    High -->|No| Recheck["Revalidate caller, snapshot, policy and expiry"]
    Secondary --> Recheck
    Recheck --> Transaction["Consume confirmation, create order and clear cart in one transaction"]
```

Updating the cart or account advances the revision. Checkout also compares a current server-side item and price snapshot. A failed transaction does not consume the confirmation. Serializable write conflicts are retried within the bounded transaction helper. Repeated or concurrent placements cannot create multiple orders for the same cart revision.

## Genie approval boundary

Genie chat stores private conversation history and structured context in PostgreSQL. The authenticated SSE route calls Gemini through a bounded provider loop. A short-lived MCP credential permits catalog, cart and order-management calls. An authoritative tracking or cancellation result completes the turn without another Gemini request. A distinct preview credential and the browser approval boundary control order placement. [Genie guide](GENIE.md)

Authenticated browser requests reach `/api/genie/conversations/:conversationId/checkout`. The backend invokes `preview_order` over loopback with a 60-second preview-only MCP credential. The transaction creates the confirmation and pending Genie approval together. The browser receives the summary and its challenge. Genie keeps the challenge and credentials out of model inputs and traces.

The browser submits a typed approval event with the displayed total, cart revision and challenge. A high-value order requires a second event with the separate challenge returned after first approval. Trusted code then requests any needed high-value checkout confirmation and invokes `place_order` over MCP with a checkout-scoped credential for that approval. The transaction independently rechecks the approval, caller, conversation, cart revision, payable amount, current policy and expiry. A replacement preview supersedes earlier approvals in that conversation.

Ordinary REST and MCP checkout cannot consume Genie-linked confirmations. External MCP clients keep the original checkout flow with their ordinary bearer and are responsible for human consent. See the [security threat model](SECURITY.md) for browser and credential boundaries.

The Playwright suite builds the production Next.js bundle with a loopback test API URL. Express, stateless MCP and PostgreSQL run with a disposable schema. Only the provider is replaced, so the suite exercises browser-to-database behavior independently of model interpretation. [Genie guide](GENIE.md)

## Deployment and trade-offs

The Next.js landing page reads bounded, public catalog projections from Express. The signed-in workspace uses the existing authenticated catalog, cart, profile and approval services. Order history opens a bearer-authenticated fetch stream to `/api/orders/updates`. The stream reads only the owner's orders, sends changes or heartbeats, and releases its slot after 45 seconds or on disconnect. The UI falls back to polling while visible.

The API binds to loopback by default. A public deployment must expose it through HTTPS and configure its exact frontend origin. PostgreSQL stores carts, confirmations, conversations and orders, so stateless MCP requests are independent of a particular API process. Runtime PostgreSQL uses a bounded pool; schema migrations use a separate direct connection when configured. Request limits remain process-local. The current transport has no resumable SSE session, and the catalog provides simulated ETA and availability estimates. The [MCP guide](MCP.md) describes client and confirmation limitations.

The Phase 8B Blueprint proposes separate free Node web services for Next.js and Express/MCP, plus Neon PostgreSQL. Services have not been created. See the [deployment runbook](DEPLOYMENT.md) for the local production rehearsal, provider limits, and current external approval boundary.
