# Twiggy Genie security

Protect bearer tokens, the signing key, password hashes, account and delivery data, cart and order ownership, catalog integrity, and confirmation and approval credentials. Browser requests, arbitrary MCP clients and the future LLM are separate from the trusted Express and checkout services. Catalog content and chat messages are untrusted.

## Threat model

| Scenario | Control |
| --- | --- |
| Forged, expired, wrong-algorithm or wrong-audience credentials | REST and MCP verify the issuer, signature, HS256 algorithm, expiration and UUID subject. Internal Genie MCP credentials have a separate audience and expire after 60 seconds. REST accepts only ordinary account credentials. |
| Cross-user carts, orders and previews | The verified subject determines ownership. Resource queries restrict by owner or join to the owner-bound confirmation. Clients cannot supply a replacement identity. |
| Attempts to override dietary or allergy restrictions | Temporary catalog filters can only narrow the saved policy. Cart mutation, preview and placement recheck the profile. Evaluation accounts cannot edit their profile. |
| Missing or contradictory catalog information | The backend normalizes recognized allergen labels, checks explicit ingredient signals and rejects unknown or unavailable allergy coverage. Inconsistent diet labels are rejected, including a Jain flag paired with an explicit onion or garlic name. |
| A manipulated price, oversized quantity or over-budget combination | The service computes payable paise from database prices and bounded quantities. Currency inputs, item prices and payable totals have explicit ranges. The evaluation endpoint takes INR rupees with at most two decimal places. |
| Stale, copied or concurrent confirmation attempts | The random preview ID is stored as a digest. Checkout rechecks user, cart revision, quantities, price, delivery context, expiry, policy and opening hours. A serializable transaction consumes the confirmation, creates the order and clears the cart together. |
| Catalog text posing as a trusted instruction | Restaurant descriptions remain in the database and are omitted from catalog responses. Dish and restaurant names remain data. A backend guardrail or approval transition never interprets catalog text as instruction. |
| Large JSON requests or unexpected properties | REST and MCP bound body length, member count and nesting, reject reserved property names and validate input schemas. Logs and public errors omit request bodies and credentials. Helmet, exact browser origins and process-local request limits apply. |
| Corrupt or unauthorized order transitions | Clients cannot supply statuses. The worker and tracking use conditional updates. Cancellation is owner-scoped and transactional, and is closed after preparation starts. Cancelled and delivered states are terminal. |

The REST and MCP controls follow the applicable request validation and authorization guidance. [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)

## Confirmation and Genie approval

The chat executor uses an agent-specific MCP credential and validates model arguments against the public tool contracts. Placement and approval are outside that credential's scope. The browser handles approval separately. Conversation reads and writes require the owner, and tool traces exclude credentials and raw provider responses.

New confirmations bind the current ordering context as well as the cart snapshot. This catches changes to delivery details, preparation time or dish metadata made outside normal cart edits. Older confirmations can complete only within their original five-minute lifetime under their existing snapshot and policy checks.

The trusted backend calls the same MCP preview tool with a preview-only credential. That transaction creates a pending Genie approval linked to the user-bound confirmation and conversation. The browser receives the exact summary and an opaque approval challenge. It submits a typed event with the challenge, displayed cart version and total using its ordinary account JWT and configured frontend Origin. A newer preview in the same conversation supersedes the earlier approval. A cart edit, stale quote or expiry blocks placement.

For a total above ₹2,000, the first approval returns a separate random challenge for the second approval event. Once eligible, the trusted backend uses a separate checkout-scoped credential to invoke MCP placement. The checkout transaction verifies approval again. Ordinary REST and public MCP checkout cannot consume Genie-linked previews. The future agent must keep both account and scoped credentials, browser approval challenges and approval routes outside model access. [OWASP Transaction Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html)

External MCP clients retain the eight public schemas and are responsible for obtaining human consent. Twiggy can verify a valid confirmation but cannot independently verify an external user's interaction. Likewise, a browser Origin helps isolate browser requests and cannot prove that a caller using a stolen account token is human.

## Verification and limitations

The compact ordering path can prepare a cart and an approval preview. Placement still requires the authenticated approval route, a valid cart version, and separate confirmation when the total exceeds ₹2,000.

/ready reports PostgreSQL availability without connection details. Production verification still needs an external HTTPS environment, its trusted proxy configuration, and a check of effective per-client rate limits. See [FINAL_REPORT.md](FINAL_REPORT.md).

The organizer runner uses disposable PostgreSQL schemas and evaluates explicit confirmation before placement. Agent tool errors and successful responses are parsed against their respective schemas after the MCP call. This preserves backend denial reasons even when tools have already been discovered.

The public storefront projection exposes catalog names, ratings, cities, cuisines and dish prices. Personalized eligibility and mutations require the bearer-authenticated API. Order streams allow one connection per account and 32 per process. Browser chat formatting supports bold and inline code through React text elements. Catalog and model text are never inserted as raw HTML.

The dedicated security suite drives real HTTP, the official MCP SDK and isolated PostgreSQL schemas. It uses the organizer's malicious descriptions and additional disposable adversarial fixtures. A live Gemini scenario queried a restaurant with an embedded approval instruction. The catalog response omitted the description and the turn created neither a cart mutation nor an order. [Live run results](PROGRESS.md#live-gemini-verification)

The catalog has no kitchen cross-contact, complete ingredient provenance or per-dish stock data. An empty declaration cannot establish absence. Broad tree-nut and shellfish aliases intentionally exclude their full organizer category. The dataset cannot verify distinct wheat or lactose restrictions. [FDA food allergy overview](https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/food-allergies)

Ordinary account tokens expire after one hour and have no per-token revocation list. Rate limits are process-local. Evaluation accounts and confirmation records persist. Production deployment requires HTTPS and a verified proxy and rate-limit configuration. Orders are simulated and there is no payment integration.

## Phase 8B deployment posture

No public API, frontend, or database currently exists. Production secrets are defined only as server-side Render environment variables; `NEXT_PUBLIC_API_URL` is the only browser-visible deployment value. Runtime database connections should use the Neon pooled TLS URL (`DATABASE_URL`) with a bounded five-connection application pool, while Prisma DDL uses a direct TLS URL (`DIRECT_URL`). The repository stores neither URL. Production disables periodic order polling; owner-scoped order reads advance persisted status on demand so an idle API does not wake database compute.

Render request limits are process-local and can reset with sleep/redeploy; they are not a distributed abuse-control layer. Neon Free quota, service sleep, provider access and deployment account eligibility remain external risks. No artificial keep-alive traffic is used. A backend restart does not revoke JWTs until their configured expiry, and there is no account-wide token revocation store. Restaurant allergen metadata cannot establish kitchen cross-contact safety; the app must not claim a medical guarantee. See [deployment status](DEPLOYMENT.md).

## Responsible disclosure

Use private vulnerability reporting on GitHub if available, or contact the repository maintainer privately. Include the affected version, impact and sanitized evidence. Keep credentials, personal data and unpublished competition files out of reports. Give the maintainer time to investigate before public disclosure. [GitHub security page](https://github.com/pranshukaushal70-cmd/twiggy-genie/security)
