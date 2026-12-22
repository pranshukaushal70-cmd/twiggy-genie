# Genie chat

Run the API and web workspaces with `npm run dev:api` and `npm run dev:web`, then open `http://localhost:3000/genie`. Sign in with an existing account or use the local signup form. Configure `GEMINI_API_KEY` in the backend environment using a Google project with free-tier access and no paid billing. The default model is `gemini-2.5-flash` and `GENIE_MODEL` selects the model. Availability depends on the project and region. The runtime does not switch providers or models. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling)

The server bounds model retries, output tokens, tool calls, iterations, recent conversation size, total turn duration and concurrent turns through the settings in `.env.example`. The provider retries 429 and 503 responses with exponential backoff and jitter. Missing credentials, quota exhaustion and interrupted turns are surfaced to the caller.

## Chat API

Authenticate using the existing account bearer. Create and list conversations with `POST` and `GET /api/genie/conversations`, then read one with `GET /api/genie/conversations/:conversationId`. Send a turn using `POST /api/genie/conversations/:conversationId/messages` with a unique UUID `messageId` and `text`. Duplicate IDs return 409. The stream starts with `message_start` and ends with `message_completed`. It can include `assistant_delta`, `tool_started`, `tool_completed`, `tool_failed`, `recommendations`, `cart_updated`, `clarification_required`, `order_preview`, `approval_required`, `order_status` and `error`. A response can contain structured cards before the final prose. When checkout needs additional approval, the browser uses the checkout API response to render that step. Order placement is returned by the checkout API.

Genie keeps recent messages and structured constraints and recommendations in PostgreSQL. It intersects temporary filters with saved restrictions and checks cart items before preview. When a tool lacks a grounded dish or order reference, Genie asks for clarification. A clear cart edit can proceed through the scoped tools. A recommendation request does not authorize a cart edit. Dish cards reflect catalog prices and delivery estimates at the time of the lookup.

## Checkout

The agent credential permits catalog, cart, tracking and cancellation tools. For checkout the backend creates a separate scoped preview and sends its summary to the authenticated browser. The browser recognizes an explicit “yes” for its displayed preview or accepts the confirmation button. The approval endpoint records one event per challenge, with a separate challenge above ₹2,000. Placement goes through the existing checkout scope and MCP. Dismissing a preview supersedes it. A new chat turn supersedes earlier previews for that conversation. Confirmation credentials stay out of the model context and durable chat history.

## Measurements and limitations

Server-sent events stream actions and the final assistant text. Gemini generation runs as bounded tool-call steps, with final text emitted after validation. The completion event reports returned token usage, model and turn latency, retry count, tool calls and success. Cost is unavailable. Approval and placement responses use the existing authenticated checkout API.

Local deterministic model fixtures verify the integration against real PostgreSQL and the official MCP client. They do not establish how Gemini interprets the complete set of user phrasing or malicious catalog examples. Live verification requires a free-tier `GEMINI_API_KEY`. The full intent evaluation belongs to Phase 8.
