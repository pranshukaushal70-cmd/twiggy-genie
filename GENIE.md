# Genie chat

Compact requests that name a dish and quantity, or delegate a meal within a stated diet, can prepare a preview directly through MCP. Short ambiguous requests get a question. A quantity reference requires an unambiguous cart item. If the name of a requested dish signals a saved allergen, Genie can decline before consulting Gemini.

When a checkout request has an empty cart, Genie asks the user to choose a dish or adjust optional preferences. It shows a checkout approval only after the backend has prepared a valid preview.

Order history uses live updates on the newest page, with older pages available through the authenticated order list. During a cart addition, Genie reuses the just-validated restaurant menu for the rest of that cart check. Provider retries honor Retry-After within the existing turn deadline.

The signed-in workspace includes catalog browsing, order history and a collapsible cart. Browse menus by cuisine or search term. Review the exact total before approving a simulated order. A changed cart needs a new preview. Saved conversations are accessible from the history selector and desktop sidebar. Suggested prompts fill the composer. After an error, edit and send the previous request explicitly to avoid repeating an unintended action.

Run the API and web workspaces with `npm run dev:api` and `npm run dev:web`, then open `http://localhost:3000/genie`. Sign in with an existing account or use the local signup form. Configure `GEMINI_API_KEY` in the backend environment using an AI Studio project on the Free tier. Set `GENIE_MODEL=gemini-3.5-flash-lite` in an existing `.env` to replace the deprecated `gemini-2.5-flash` setting. New configurations use Gemini 3.5 Flash-Lite by default. Availability depends on the project and region. The runtime uses the configured model for each request. [Google's model migration notice](https://aistudio.google.com/docs/models/gemini-2.5-flash) · [Gemini 3.5 Flash-Lite pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)

After confirming the project's Free tier in AI Studio, run `npm run verify:gemini -- --confirm-free-tier`. This sends one structured function-call probe with zero retries and prints sanitized model, timing and token metrics. The browser suite runs with `npm run test:browser` and uses an explicitly labeled deterministic model fixture with real HTTP, MCP and PostgreSQL.

Run `node apps/backend/scripts/verify-genie-live.ts --confirm-free-tier` for isolated live scenarios. Use `--only=budget,injection` to select checks by name. Each run permits up to 24 real generation attempts and stops sending requests after a provider 429. It uses the organizer catalog in a disposable PostgreSQL schema and reports per-turn usage, tool counts and timing. Scenario references and confirmations stay in the local test process.

The server bounds model retries, output tokens, tool calls, iterations, recent conversation size, total turn duration and concurrent turns through the settings in `.env.example`. The provider retries 429 and 503 responses with exponential backoff and jitter. Missing credentials, quota exhaustion and interrupted turns are surfaced to the caller.

The signed-in page provides profile editing for city, diet, comma-separated allergens and budget. Sign out clears the in-memory browser session. To reopen conversation history after reloading the page, sign in again and select the saved conversation.

## Chat API

Authenticate using the existing account bearer. Create and list conversations with `POST` and `GET /api/genie/conversations`, then read one with `GET /api/genie/conversations/:conversationId`. Send a turn using `POST /api/genie/conversations/:conversationId/messages` with a unique UUID `messageId` and `text`. Duplicate IDs return 409. The stream starts with `message_start` and ends with `message_completed`. It can include `assistant_delta`, `tool_started`, `tool_completed`, `tool_failed`, `recommendations`, `cart_updated`, `clarification_required`, `order_preview`, `approval_required`, `order_status` and `error`. A response can contain structured cards before the final prose. When checkout needs additional approval, the browser uses the checkout API response to render that step. Order placement is returned by the checkout API.

Genie keeps recent messages and structured constraints and recommendations in PostgreSQL. It intersects temporary filters with saved restrictions and checks cart items before preview. When a tool lacks a grounded dish or order reference, Genie asks for clarification. A clear cart edit can proceed through the scoped tools. A recommendation request does not authorize a cart edit. Dish cards reflect catalog prices and delivery estimates at the time of the lookup.

## Checkout

The agent credential permits catalog, cart, tracking and cancellation tools. For checkout the backend creates a separate scoped preview and sends its summary to the authenticated browser. The browser recognizes an explicit “yes” for its displayed preview or accepts the confirmation button. The approval endpoint records one event per challenge, with a separate challenge above ₹2,000. Placement goes through the existing checkout scope and MCP. Dismissing a preview supersedes it. A new chat turn supersedes earlier previews for that conversation. Confirmation credentials stay out of the model context and durable chat history.

## Measurements and limitations

Server-sent events stream actions and the final assistant text. Gemini generation runs as bounded tool-call steps, with final text emitted after validation. The completion event reports returned token usage, model and turn latency, retry count, tool calls and success. Cost is unavailable. Approval and placement responses use the existing authenticated checkout API.

Google returned HTTP 200 for model metadata and advertised `generateContent`. The project owner independently confirmed the configured key's Free tier and authorized real generation. The probe received a structured tool call from `gemini-3.5-flash-lite` in 8,648 ms with 41 input and 8 output tokens. Deterministic provider and browser fixtures remain separate from live results. The full intent evaluation belongs to Phase 8. [Live run results](PROGRESS.md#live-gemini-verification)

The headless Edge browser regression passed against the production Next.js build at a 390-pixel viewport. It verified that checkout had created zero orders before the user clicked Confirm and that the order ID displayed after confirmation matched PostgreSQL. [Full verification record](PROGRESS.md#phase-5-finalization)

## Phase 8B cloud status

The local production build starts successfully and the deployed configuration keeps Gemini credentials server-side. No production Gemini endpoint is available yet because the new cloud services and database have not been provisioned. Preserve the Free-tier key and configure it only in the backend's server-side secret environment after the provider review confirms a $0 plan. [Deployment runbook](DEPLOYMENT.md)
