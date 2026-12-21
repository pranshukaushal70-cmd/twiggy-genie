# Twiggy Genie architecture

```mermaid
flowchart LR
    External["External MCP client"] -->|"Bearer JWT, Streamable HTTP"| MCP["Express /mcp and MCP SDK"]
    REST["Storefront or evaluation client"] -->|"JSON /api"| Auth["Express account and commerce API"]
    Auth --> Services["Account, catalog, cart, checkout and order services"]
    MCP --> Services
    Services --> DB[("PostgreSQL via Prisma")]
    Import["Validated organizer catalog import"] --> DB
    Worker["Order progression worker"] --> DB
    Browser["Future Genie approval UI"] -.-> Orchestrator["Future server-side orchestrator"]
    Orchestrator -.->|"Same MCP tools"| MCP
```

The API uses the same commerce service instances for REST and MCP. MCP receives a bound user identity from the verified JWT. The transport validates browser Origin where supplied, bounds JSON, limits requests and creates an SDK server for that request. The SDK handles initialization, version negotiation, tool discovery and calls. Zod validates application arguments and results. Closed restaurants, incompatible dishes and over-budget carts are rejected by the commerce services irrespective of caller.

## Data model

- A user has one cart and owns many orders. Evaluation accounts use the same model with a read-only profile and an atomically created empty cart.
- A restaurant owns its catalog dishes and fulfills only its own single-restaurant carts. Cart lines refer to dishes and carry quantities. Restaurant IDs and dish IDs come from the organizer.
- A confirmation belongs to a cart and the same user. It stores a digest, cart revision, item quantities and unit prices, total, expiry and consumption timestamp. High-value previews can have an additional confirmation digest.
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

## Future Genie approval boundary

The planned web-agent orchestrator owns the user's MCP bearer token on the backend and withholds confirmation IDs and tokens from the model. The model may request catalog tools, cart operations and previews through a narrow adapter. It cannot call the approval route or `place_order`.

The orchestrator stores a pending approval record bound to the authenticated user, conversation, cart ID and version, final price, confirmation and expiry. Its browser-only approval endpoint checks the authenticated user and a one-time challenge from the rendered preview. A distinct second browser action is required above ₹2,000. Order submission uses the same MCP tools from trusted server code after the approval record passes ownership, freshness and one-time transition checks. Cart edits, expiry or a changed profile invalidate approval. The browser POST and protected state are authoritative, so chat text, generated instructions and dataset text cannot approve an order. This flow is designed for the later Genie implementation.

## Deployment and trade-offs

The API binds to loopback by default. A later public deployment should expose it through HTTPS and configure its exact frontend origin, trusted proxy, and process-independent limits where needed. PostgreSQL stores carts, confirmations and orders, so stateless MCP requests are independent of a particular API process. Current limits are process-local. The current transport has no resumable SSE session, and the catalog provides simulated ETA and availability estimates. The [MCP guide](MCP.md) describes client and confirmation limitations.
