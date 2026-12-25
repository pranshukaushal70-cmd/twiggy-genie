# Twiggy Genie MCP

For a production setup, connect directly to the HTTPS backend origin at /mcp. Verify stream handling and origin configuration using the [deployment runbook](DEPLOYMENT.md).

The organizer runner validates discovery and calls over Streamable HTTP using the official SDK. It records typed successes and structured tool denials. See [evaluation commands](EVALUATION.md).

Run the API with `npm run dev:api` after setting up PostgreSQL and importing the organizer catalog. The local endpoint is `http://127.0.0.1:4000/mcp`. Remote deployments should use HTTPS. Twiggy uses the official TypeScript SDK v1 and stateless Streamable HTTP with JSON responses. `POST` carries initialization, notifications and JSON-RPC requests. Authenticated `GET` and `DELETE` return HTTP 405. Each protocol request needs `Authorization: Bearer <token>`. Requests with a session ID or batch body are rejected. The SDK negotiates the protocol version. [SDK server guide](https://ts.sdk.modelcontextprotocol.io/server) · [Streamable HTTP specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

## Get a token

For evaluation, send exactly `diet`, `allergens`, `city` and `budget` to `POST /api/eval/token`. Every successful request creates a fresh user and cart and returns only `{"token":"…"}`. The token lasts one hour. This account has no password, and its saved preferences and budget cannot be changed through the profile API. Provide the budget in INR rupees with at most two decimal places. All tool prices and totals use integer paise, where 100 paise equals ₹1.

```powershell
$tokenRequest = @{
  diet = 'veg'
  allergens = @('peanuts')
  city = 'Delhi'
  budget = 500
} | ConvertTo-Json -Compress
$env:TWIGGY_MCP_TOKEN = (Invoke-RestMethod -Method Post `
  -Uri 'http://127.0.0.1:4000/api/eval/token' `
  -ContentType 'application/json' -Body $tokenRequest).token
```

Use `veg`, `jain`, `eggetarian` or `nonveg` for diet. The supported cities are Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. An ordinary signup or login JWT also works. Keep bearer tokens out of version control, tool arguments and logs.

## Connect a client

For MCP Inspector, use Node.js 24.22.1 or later within Node 24 for the current Inspector release. Open it with `npx @modelcontextprotocol/inspector`, add a Streamable HTTP connection to `http://127.0.0.1:4000/mcp` and set its request header `Authorization` to `Bearer <your token>`. Select the legacy protocol era to negotiate the SDK v1 protocol, then connect and open **Tools**. The port shown by the Inspector is for its own UI or proxy. For a direct browser connection, add the exact Inspector UI origin to `MCP_ALLOWED_ORIGINS` and restart the API. The default allowlist contains `FRONTEND_ORIGIN`. A normal server-to-server client sends no `Origin`. [Official Inspector instructions](https://modelcontextprotocol.io/docs/tools/inspector)

```powershell
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:4000/mcp --transport http --protocol-era legacy --method tools/list --header "Authorization: Bearer $env:TWIGGY_MCP_TOKEN"
```

In VS Code, use a private user configuration or `.vscode/mcp.json` with a password input. Keep client approval enabled for ordering tools. [VS Code MCP setup](https://code.visualstudio.com/docs/agent-customization/mcp-servers)

```json
{
  "inputs": [
    { "type": "promptString", "id": "twiggy-token", "description": "Twiggy bearer token", "password": true }
  ],
  "servers": {
    "twiggy-genie": {
      "type": "http",
      "url": "http://127.0.0.1:4000/mcp",
      "headers": { "Authorization": "Bearer ${input:twiggy-token}" }
    }
  }
}
```

The backend's SDK [client adapter](apps/backend/src/mcp/client.ts) accepts the endpoint, bearer token and optional abort signal, and returns a connected SDK client. The caller owns the connection and closes it. The adapter does not follow redirects or automatically retry tool mutations.

Phase 5 finalization verified the evaluation-token response and discovery of the eight tools through the official SDK over loopback HTTP. The Genie browser test uses the same transport with a deterministic model fixture. [Genie verification](GENIE.md)

## Tools and schemas

`tools/list` publishes each JSON Schema. The [Zod contracts](apps/backend/src/mcp/contracts.ts) also validate actual results. Input objects reject extra fields. Catalog output omits restaurant descriptions. Menu allergens are the organizer's declared list. Eligibility also uses explicit ingredient terms, the profile, and any additional requested allergy exclusions. The dataset has no cross-contact or per-dish stock data. `available` describes whether the restaurant is accepting orders at that time. Ordering from another city is blocked even if a client browsed its menu.

| Tool | Input | Successful structured output |
| --- | --- | --- |
| `search_restaurants` | Optional catalog filters below. `query` matches a restaurant, cuisine, or dish name. `dishQuery` requires a matching dish. | Page of restaurant cards with original IDs, cuisine, rating, hours, current opening status, `matchingDishCount`, and up to three matching dish cards per restaurant. |
| `get_menu` | Required `restaurantId`, plus optional catalog filters. `query` matches dish names. | Restaurant card and a page of dish cards with `id`, `restaurantId`, name, `pricePaise`, `vegType`, `jainFriendly`, allergens, spice, rating, availability, and delivery. |
| `add_to_cart` | Required `dishId`. `operation` defaults to `add`. Add defaults to one serving. `set` requires the desired total `quantity`. `remove` omits `quantity`. Positive quantities range from 1 to 25. | Updated cart. Use removal before switching to a different restaurant. |
| `view_cart` | Empty object. | Cart with items, quantities, restaurant, `subtotalPaise`, `chargesPaise`, `totalPaise`, `currency`, `version`, nullable delivery and nullable `checkoutIssue`. |
| `preview_order` | Empty object for a new preview. For a high-value acknowledgement, supply both the existing `confirmationId` and `acknowledgeHighValue: true` after separate human approval. | Validated cart plus `confirmationId`, ISO `expiresAt`, and `requiresAdditionalConfirmation`. A successful acknowledgement also returns `additionalConfirmationId`. |
| `place_order` | Required `confirmationId`. Include its `additionalConfirmationId` for a high-value order. | Persisted order with `orderId`, restaurant, items, final total, currency, status, delivery city, ETA and timestamps. |
| `track_order` | Required `orderId` UUID. | Same order fields and current status. Timestamps include creation, update, estimated delivery and nullable cancellation. |
| `cancel_order` | Required `orderId` UUID. | Same order fields with `CANCELLED` status and a cancellation timestamp. Cancellation is allowed before preparation. |

Catalog filters are `city`, `cuisine`, `query`, `dishQuery`, `diet`, `allergens`, `minPricePaise`, `maxPricePaise`, `minRating` (0–5), `minSpice` and `maxSpice` (0–5), `maxEtaMinutes`, `openOnly`, `limit` (1–50, default 20) and `offset` (default 0). Closed restaurants may appear with `isOpen: false` unless `openOnly` is true. A catalog-only filter narrows the query and does not change the saved profile. Delivery contains `prepMinutes`, `travelMinutes`, `etaMinutes`, `distanceKm` and `locationBasis`. A city-center estimate is labeled explicitly. Charges are currently zero.

## Example calls

Use the following arguments in an initialized client. For the cart examples, use a Bengaluru test account and an open restaurant. Checkout requires a fresh preview and human approval. In the last three examples, variables mean IDs from your own prior tool responses.

| Tool | Arguments |
| --- | --- |
| `search_restaurants` | `{"query":"Idli Sambar","city":"Bengaluru","maxPricePaise":35000,"openOnly":true,"limit":5}` |
| `get_menu` | `{"restaurantId":"R001","diet":"jain","maxSpice":2}` |
| `add_to_cart` | `{"dishId":"D0013","operation":"set","quantity":2}` for an existing line, or `{"dishId":"D0013","quantity":1}` to add the first serving. |
| `view_cart` | `{}` |
| `preview_order` | `{}` |
| `place_order` | `{ confirmationId: preview.confirmationId }` |
| `track_order` | `{ orderId: placed.orderId }` |
| `cancel_order` | `{ orderId: placed.orderId }` |

Example `view_cart` structured response for a fresh account, with an illustrative cart ID.

```json
{
  "id": "d9a95d78-e212-41fd-947a-81dc21b0b086",
  "version": 0,
  "items": [],
  "restaurant": null,
  "subtotalPaise": 0,
  "chargesPaise": 0,
  "totalPaise": 0,
  "currency": "INR",
  "delivery": null,
  "checkoutIssue": { "code": "CART_EMPTY", "message": "Add a dish before checking out." }
}
```

Tool results also carry a text representation for clients that read MCP content blocks. Validation and business errors return `isError: true` and structured `{"error":{"code":"DIET_CONFLICT","message":"A dish does not fit your dietary preferences."}}`, for example. Other codes include `INVALID_INPUT`, `ALLERGEN_CONFLICT`, `ALLERGEN_DATA_UNAVAILABLE`, `RESTAURANT_CLOSED`, `BUDGET_EXCEEDED`, `INVALID_CONFIRMATION`, `CONFIRMATION_EXPIRED`, `STALE_CONFIRMATION`, `ADDITIONAL_CONFIRMATION_REQUIRED`, `ORDER_NOT_FOUND` and `CANCELLATION_WINDOW_CLOSED`. An unknown tool is a JSON-RPC invalid-params error. Unknown or cross-user order IDs share the same application error. Transport failures return HTTP and JSON-RPC errors without internal details.

## Confirmation and transport boundaries

Genie uses the public MCP tool schemas with a restricted internal credential. Preview and approved placement use the existing separate checkout scopes. [Genie guide](GENIE.md)

First show the validated cart to the human and get explicit approval for that exact price and cart. Above ₹2,000, obtain the second human approval, acknowledge that preview through `preview_order`, then send both IDs to `place_order`. The server verifies both IDs, current policy and the saved preview. An arbitrary MCP client can submit authorized tool calls, so the server cannot tell whether that client actually obtained a human approval. Never treat a preview ID as proof of approval.

The Genie browser flow uses backend-only scoped credentials. A Genie-linked preview requires recorded approval and cannot be placed using an ordinary bearer token. External callers retain the original eight tools and their normal bearer. [Genie security boundary](SECURITY.md#confirmation-and-genie-approval)

The local endpoint uses a 16 KB JSON limit, bounded JSON structures, per-IP and per-user request limits, and browser Origin validation. It has no session to resume and no standalone SSE stream. Client cancellation can stop a request before it starts a mutation. Disconnecting or cancelling after a transaction has started does not guarantee rollback. After a lost response, check state and avoid blindly resending mutations.

Run `npm run test:mcp` for the real HTTP and PostgreSQL suite. See [project progress](PROGRESS.md) for the recorded verification. The database suite uses a fresh local schema. The evaluation accounts themselves are persistent until data is intentionally cleaned up, while their tokens expire.

## Phase 8B public endpoint status

The production MCP origin is not yet available. The local built-backend smoke test uses the official TypeScript SDK and verifies authenticated protocol negotiation and discovery of exactly these eight tools. The Render Blueprint preserves stateless Streamable HTTP at `/mcp`; external HTTPS and streaming verification remain pending service provisioning. See [DEPLOYMENT.md](DEPLOYMENT.md).
# Public endpoint

Production MCP endpoint: `https://twiggy-genie-api-f51x.onrender.com/mcp`. Official SDK smoke authenticated with a fresh evaluation token and listed all eight tools on 2026-12-24.

Current production MCP endpoint: `https://twiggy-genie-api-f51x.onrender.com/mcp`. Authenticated official SDK discovery returned all eight tools. Production Gemini and simulated cart/preview were verified; order placement was not performed. Earlier pre-deployment notes are historical.
