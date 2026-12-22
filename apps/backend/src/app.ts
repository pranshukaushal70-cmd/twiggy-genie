import cors from "cors";
import express from "express";
import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { createAccounts } from "./accounts.ts";
import { createCart } from "./cart.ts";
import { createCatalog, type Clock } from "./catalog.ts";
import { createCheckout } from "./checkout.ts";
import {
  acknowledgeSchema, addItemSchema, catalogQuerySchema, dishIdSchema, emptyBodySchema, evaluationProfileSchema, loginSchema,
  orderListSchema, placeOrderSchema, profilePatchSchema, restaurantIdSchema, signupSchema, updateItemSchema, userIdSchema,
} from "./contracts.ts";
import type { Database } from "./db.ts";
import { ApiError, parse } from "./errors.ts";
import { genieApprovalRouter } from "./genie/approval.ts";
import { conversationRouter } from "./genie/conversations.ts";
import { chatRouter } from "./genie/chat.ts";
import type { createGeminiProvider } from "./genie/provider.ts";
import { validateJsonBody } from "./json-policy.ts";
import { mcpRouter } from "./mcp/http.ts";
import { createOrders } from "./orders.ts";

function limiter(windowMs: number, limit: number, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs, limit, skipSuccessfulRequests, standardHeaders: "draft-8", legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." } },
  });
}

function actor(response: Response) {
  const id: unknown = response.locals.userId;
  if (typeof id !== "string") throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  return id;
}

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.destroyed) return;
  if (response.headersSent) return next(new Error("API response interrupted."));
  if (error instanceof ApiError) {
    if (error.status === 401) response.setHeader("WWW-Authenticate", "Bearer");
    return response.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  const type = typeof error === "object" && error !== null && "type" in error ? error.type : undefined;
  if (type === "entity.parse.failed") {
    return response.status(400).json({ error: { code: "INVALID_JSON", message: "Send a valid JSON request body." } });
  }
  if (error instanceof URIError) {
    return response.status(400).json({ error: { code: "INVALID_INPUT", message: "The request URL is malformed." } });
  }
  if (type === "entity.too.large") {
    return response.status(413).json({ error: { code: "PAYLOAD_TOO_LARGE", message: "The request body is too large." } });
  }
  if (type === "encoding.unsupported" || type === "charset.unsupported") {
    return response.status(415).json({ error: { code: "UNSUPPORTED_ENCODING", message: "Send uncompressed UTF-8 JSON." } });
  }
  console.error("Unexpected API request failure.");
  return response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "The request could not be completed." } });
};

export function createApp(options: {
  db: Database;
  jwtSecret: string;
  frontendOrigin: string;
  mcpAllowedOrigins?: readonly string[];
  genieMcpEndpoint?: () => string;
  genieProvider?: ReturnType<typeof createGeminiProvider>;
  genieLimits?: { iterations: number; maxCalls: number; timeoutMs: number; concurrency: number; contextMessages: number };
  clock?: Clock;
}) {
  const { db, jwtSecret, frontendOrigin, clock = () => new Date() } = options;
  const accounts = createAccounts(db, jwtSecret);
  const catalog = createCatalog(db, clock);
  const cart = createCart(db, clock);
  const checkout = createCheckout(db, clock);
  const orders = createOrders(db, clock);
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use("/mcp", mcpRouter(accounts.authenticateMcp, { catalog, cart, checkout, orders },
    [frontendOrigin, ...(options.mcpAllowedOrigins ?? [])]));
  app.use(cors({ origin: frontendOrigin, allowedHeaders: ["Authorization", "Content-Type"] }));
  app.get("/health", (_request, response) => response.json({ status: "ok" }));
  app.get("/ready", async (_request, response) => {
    response.set("Cache-Control", "no-store");
    try {
      await db.$queryRaw`SELECT 1`;
      response.json({ status: "ready" });
    } catch {
      response.status(503).json({ status: "unavailable" });
    }
  });

  const api = express.Router();
  api.use(limiter(60_000, 240));
  api.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  api.use(express.json({ limit: "16kb", inflate: false }), validateJsonBody);
  api.get("/storefront", async (_request, response) => {
    const [restaurants, dishes] = await Promise.all([
      db.restaurant.findMany({ orderBy: [{ rating: "desc" }, { id: "asc" }], take: 6,
        select: { id: true, name: true, city: true, cuisine: true, rating: true } }),
      db.dish.findMany({ orderBy: [{ rating: "desc" }, { id: "asc" }], take: 6,
        select: { id: true, name: true, rating: true, pricePaise: true, restaurant: { select: { name: true, city: true } } } }),
    ]);
    response.json({ restaurants, dishes });
  });
  api.post("/auth/signup", limiter(15 * 60_000, 8), async (request, response) => {
    response.status(201).json(await accounts.signup(parse(signupSchema, request.body)));
  });
  api.post("/auth/login", limiter(15 * 60_000, 10, true), async (request, response) => {
    response.json(await accounts.login(parse(loginSchema, request.body)));
  });
  api.post("/eval/token", limiter(15 * 60_000, 120), async (request, response) => {
    response.json(await accounts.createEvaluationToken(parse(evaluationProfileSchema, request.body)));
  });

  const authenticate: RequestHandler = (request, response, next) => {
    response.locals.userId = accounts.authenticate(request.get("Authorization"));
    next();
  };
  api.use(authenticate);
  api.use("/genie", conversationRouter(db, actor));
  const approval = genieApprovalRouter({
    actor, accounts, checkout, db, frontendOrigin, endpoint: options.genieMcpEndpoint,
  });
  api.use("/genie", limiter(60_000, 30), chatRouter({
    db, actor, accounts, endpoint: options.genieMcpEndpoint, provider: options.genieProvider,
    preview: approval.previewForUser, listOrders: orders.list, ...options.genieLimits,
  }), approval.router);

  api.get("/profile", async (_request, response) => {
    response.json(await accounts.profile(actor(response)));
  });
  api.patch("/profile", async (request, response) => {
    response.json(await accounts.updateProfile(actor(response), parse(profilePatchSchema, request.body)));
  });
  api.get("/restaurants", async (request, response) => {
    response.json(await catalog.restaurants(actor(response), parse(catalogQuerySchema, request.query)));
  });
  api.get("/restaurants/:id/menu", async (request, response) => {
    const id = parse(restaurantIdSchema, request.params.id);
    response.json(await catalog.menu(actor(response), id, parse(catalogQuerySchema, request.query)));
  });
  api.get("/dishes", async (request, response) => {
    response.json(await catalog.dishes(actor(response), parse(catalogQuerySchema, request.query)));
  });
  api.get("/cart", async (_request, response) => {
    response.json(await cart.view(actor(response)));
  });
  api.post("/cart/items", async (request, response) => {
    const { dishId, quantity } = parse(addItemSchema, request.body);
    response.json(await cart.add(actor(response), dishId, quantity));
  });
  api.patch("/cart/items/:dishId", async (request, response) => {
    const dishId = parse(dishIdSchema, request.params.dishId);
    const { quantity } = parse(updateItemSchema, request.body);
    response.json(await cart.update(actor(response), dishId, quantity));
  });
  api.delete("/cart/items/:dishId", async (request, response) => {
    parse(emptyBodySchema, request.body);
    response.json(await cart.remove(actor(response), parse(dishIdSchema, request.params.dishId)));
  });
  api.post("/cart/preview", async (request, response) => {
    parse(emptyBodySchema, request.body);
    response.json(await checkout.preview(actor(response)));
  });
  api.post("/cart/confirm-high-value", async (request, response) => {
    const { confirmationId } = parse(acknowledgeSchema, request.body);
    const { additionalConfirmationId, expiresAt } = await checkout.acknowledgeHighValue(actor(response), confirmationId);
    response.json({ additionalConfirmationId, expiresAt });
  });
  api.post("/orders", async (request, response) => {
    const { confirmationId, additionalConfirmationId } = parse(placeOrderSchema, request.body);
    response.status(201).json(await checkout.place(actor(response), confirmationId, additionalConfirmationId));
  });
  api.get("/orders", async (request, response) => {
    const { limit, offset } = parse(orderListSchema, request.query);
    response.json(await orders.list(actor(response), limit, offset));
  });
  const trackingUsers = new Set<string>();
  api.get("/orders/updates", async (_request, response) => {
    const userId = actor(response);
    if (trackingUsers.has(userId) || trackingUsers.size >= 32) throw new ApiError(429, "TRACKING_BUSY", "Use periodic order refresh.");
    trackingUsers.add(userId);
    response.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    response.flushHeaders();
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = setTimeout(() => response.end(), 45000);
    response.on("close", () => { closed = true; clearTimeout(timer); clearTimeout(deadline); trackingUsers.delete(userId); });
    let previous = "";
    async function publish() {
      try {
        const payload = JSON.stringify(await orders.list(userId, 50, 0));
        if (closed) return;
        response.write(payload === previous ? ": heartbeat\n\n" : "data: " + payload + "\n\n");
        previous = payload;
        timer = setTimeout(() => void publish(), 5000);
      } catch { response.end(); }
    }
    await publish();
  });
  api.get("/orders/:id", async (request, response) => {
    response.json(await orders.track(actor(response), parse(userIdSchema, request.params.id)));
  });
  api.post("/orders/:id/cancel", async (request, response) => {
    parse(emptyBodySchema, request.body);
    response.json(await orders.cancel(actor(response), parse(userIdSchema, request.params.id)));
  });

  app.use("/api", api);
  app.use((_request, _response, next) => next(new ApiError(404, "NOT_FOUND", "Route not found.")));
  app.use(handleError);
  return { app, orders };
}
