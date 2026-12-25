import { randomBytes } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CallToolResultSchema, ErrorCode, LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/sdk/types.js";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../test-database.ts";
import { connectTwiggyMcp } from "./client.ts";
import { toolContracts, toolErrorSchema, type ToolName } from "./contracts.ts";

const jwtSecret = randomBytes(32).toString("hex");
const frontendOrigin = "http://localhost:3000";
const inspectorOrigin = "http://localhost:6274";
const lunch = new Date("2026-12-21T07:30:00Z").getTime();
const standardProfile = { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 };
const clients = new Set<Client>();
let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
let http: Server;
let baseUrl: string;
let now: number;

beforeAll(async () => {
  fixture = await createTestDatabase(["R001", "R003", "R007", "R010", "R013"]);
}, 60_000);

afterAll(async () => {
  await fixture?.close();
});

beforeEach(async () => {
  if (!fixture) throw new Error("Missing PostgreSQL fixture.");
  now = lunch;
  const { app } = createApp({
    db: fixture.db, jwtSecret, frontendOrigin, clock: () => new Date(now), mcpAllowedOrigins: [inspectorOrigin],
  });
  http = app.listen(0, "127.0.0.1");
  await once(http, "listening");
  baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await Promise.all([...clients].map((client) => client.close()));
  clients.clear();
  if (!http?.listening) return;
  const closed = once(http, "close");
  http.close();
  http.closeAllConnections();
  await closed;
});

function tokenRequest(profile: object) {
  return fetch(`${baseUrl}/api/eval/token`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile),
  });
}

async function evaluationToken(profile: object = {}) {
  const response = await tokenRequest({ ...standardProfile, ...profile });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const { token } = z.strictObject({ token: z.string().min(1) }).parse(await response.json());
  return token;
}

async function connect(profile: object = {}, token?: string) {
  const client = await connectTwiggyMcp(`${baseUrl}/mcp`, token ?? await evaluationToken(profile));
  clients.add(client);
  return client;
}

function rpc(token: string | undefined, message: unknown, headers: Record<string, string> = {}) {
  return fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", Accept: "application/json, text/event-stream",
      ...(token && { Authorization: `Bearer ${token}` }), ...headers,
    },
    body: JSON.stringify(message),
  });
}

const initialize = {
  jsonrpc: "2.0", id: 1, method: "initialize",
  params: { protocolVersion: LATEST_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "wire-check", version: "1" } },
};

function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  return client.callTool({ name, arguments: args }, CallToolResultSchema, { timeout: 5000 });
}

async function result<T extends ToolName>(client: Client, name: T, args: Record<string, unknown> = {}) {
  const wire = await call(client, name, args);
  expect(wire.isError, JSON.stringify(wire.structuredContent)).toBeUndefined();
  expect(wire.content).toEqual([{ type: "text", text: JSON.stringify(wire.structuredContent) }]);
  return toolContracts[name].output.parse(wire.structuredContent) as z.output<(typeof toolContracts)[T]["output"]>;
}

async function rejected(client: Client, name: ToolName, args: Record<string, unknown>, code: string) {
  const wire = await call(client, name, args);
  expect(wire.isError).toBe(true);
  expect(toolErrorSchema.parse(wire.structuredContent).error.code).toBe(code);
}

test("negotiates protocol on the wire and discovers exactly eight typed tools via SDK", async () => {
  const token = await evaluationToken({ city: "Delhi", allergens: ["peanuts"], budget: 500 });
  const handshake = await rpc(token, { ...initialize, params: { ...initialize.params, protocolVersion: "1999-01-01" } });
  expect(handshake.status).toBe(200);
  expect(handshake.headers.has("Mcp-Session-Id")).toBe(false);
  expect(await handshake.json()).toMatchObject({
    id: 1, result: { protocolVersion: LATEST_PROTOCOL_VERSION, capabilities: { tools: {} } },
  });
  const client = await connect({}, token);
  expect(client.getServerVersion()?.name).toBe("twiggy-genie");
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name)).toEqual(Object.keys(toolContracts));
  for (const tool of tools) {
    expect(tool.description).toBeTruthy();
    expect(tool.inputSchema).toMatchObject({ type: "object", additionalProperties: false });
    expect(tool.outputSchema).toMatchObject({ type: "object", additionalProperties: false });
  }
  const menu = await result(client, "get_menu", { restaurantId: "R001" });
  expect(menu.restaurant.id).toBe("R001");
});

test("rejects missing, invalid and expired bearer tokens on MCP methods", async () => {
  const token = await evaluationToken();
  const subject = jwt.decode(token);
  if (!subject || typeof subject === "string") throw new Error("Unexpected evaluation token.");
  const expired = jwt.sign({}, jwtSecret, {
    algorithm: "HS256", subject: subject.sub, audience: "twiggy-genie-api", issuer: "twiggy-genie", expiresIn: -1,
  });
  for (const bearer of [undefined, "invalid", expired]) {
    const response = await rpc(bearer, initialize);
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(await response.json()).toMatchObject({ jsonrpc: "2.0", error: { data: { code: "UNAUTHENTICATED" } } });
  }
  for (const method of ["GET", "DELETE"]) {
    expect((await fetch(`${baseUrl}/mcp`, { method })).status).toBe(401);
    const response = await fetch(`${baseUrl}/mcp`, { method, headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST, OPTIONS");
  }
});

test("enforces Origin allowlists, preflight, request size, media type and stateless boundaries", async () => {
  const token = await evaluationToken();
  const denied = await rpc(token, initialize, { Origin: "https://untrusted.example" });
  expect(denied.status).toBe(403);
  expect(denied.headers.get("Access-Control-Allow-Origin")).toBeNull();
  const preflight = await fetch(`${baseUrl}/mcp`, {
    method: "OPTIONS", headers: {
      Origin: inspectorOrigin, "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, mcp-protocol-version",
    },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(inspectorOrigin);
  expect((await rpc(token, initialize, { Origin: inspectorOrigin })).status).toBe(200);
  expect((await rpc(token, initialize, { "Mcp-Session-Id": "unrecognized-session" })).status).toBe(400);
  expect((await rpc(token, [initialize])).status).toBe(400);
  expect((await rpc(token, initialize, { "Content-Type": "text/plain" })).status).toBe(415);
  expect((await rpc(token, { ...initialize, oversized: "x".repeat(17_000) })).status).toBe(413);
  const malformed = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: '{"private":"do-not-echo"',
  });
  expect(malformed.status).toBe(400);
  expect(await malformed.text()).not.toContain("do-not-echo");
  const cancellation = await rpc(token, { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 96 } },
    { "MCP-Protocol-Version": LATEST_PROTOCOL_VERSION });
  expect(cancellation.status).toBe(202);
});

test("rejects unknown tools, malformed arguments and caller-supplied identities or prices", async () => {
  const client = await connect();
  await expect(call(client, "invented_tool")).rejects.toMatchObject({ code: ErrorCode.InvalidParams });
  await rejected(client, "get_menu", { restaurantId: "invalid" }, "INVALID_INPUT");
  await rejected(client, "view_cart", { userId: "another-user" }, "INVALID_INPUT");
  await rejected(client, "search_restaurants", { minSpice: 5, maxSpice: 1 }, "INVALID_INPUT");
  await rejected(client, "add_to_cart", { dishId: "D0001", quantity: 0 }, "INVALID_INPUT");
  await rejected(client, "add_to_cart", { dishId: "D0001", quantity: 26 }, "INVALID_INPUT");
  await rejected(client, "add_to_cart", { dishId: "D0001", quantity: 1, pricePaise: 1 }, "INVALID_INPUT");
  await rejected(client, "place_order", {}, "INVALID_INPUT");
  await rejected(client, "place_order", { confirmationId: randomBytes(32).toString("base64url") }, "INVALID_CONFIRMATION");
  const controller = new AbortController();
  controller.abort();
  await expect(client.callTool({
    name: "add_to_cart", arguments: { dishId: "D0001" },
  }, CallToolResultSchema, { signal: controller.signal })).rejects.toBeDefined();
  expect((await result(client, "view_cart")).items).toEqual([]);
});

test("issues fresh evaluation accounts, stores exact paise and disallows profile overrides", async () => {
  const first = await evaluationToken({ allergens: ["peanuts"], city: "Delhi", budget: 0.29 });
  const second = await evaluationToken({ allergens: ["peanuts"], city: "Delhi", budget: 0.29 });
  expect(first).not.toBe(second);
  const readProfile = (token: string) => fetch(`${baseUrl}/api/profile`, { headers: { Authorization: `Bearer ${token}` } });
  const profile = await (await readProfile(first)).json();
  expect(profile).toMatchObject({ email: null, diet: "veg", allergens: ["peanut"], city: "Delhi", budgetPaise: 29, isEvaluation: true });
  expect((await (await readProfile(second)).json()).id).not.toBe(profile.id);
  const updated = await fetch(`${baseUrl}/api/profile`, {
    method: "PATCH", headers: { Authorization: `Bearer ${first}`, "Content-Type": "application/json" },
    body: JSON.stringify({ budgetPaise: 999_999 }),
  });
  expect(updated.status).toBe(403);
  expect((await tokenRequest({ ...standardProfile, budget: 1.001 })).status).toBe(400);
  expect((await tokenRequest({ ...standardProfile, diet: "unknown" })).status).toBe(400);
  expect((await tokenRequest({ diet: "veg", allergens: [], city: "Delhi" })).status).toBe(400);
  expect((await result(await connect({}, first), "view_cart")).items).toEqual([]);

  for (const diet of ["veg", "jain", "eggetarian", "nonveg"] as const) {
    const token = await evaluationToken({ diet, allergens: [], city: "Delhi", budget: 500 });
    const response = await readProfile(token);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ diet, city: "Delhi", budgetPaise: 50_000, isEvaluation: true });
  }
});

test("uses all tools in a search, edit, preview, place, track and cancel flow", async () => {
  const client = await connect({ budget: 800, allergens: ["peanuts"] });
  const search = await result(client, "search_restaurants", {
    query: "Idli Sambar", city: "Bengaluru", cuisine: "South Indian", diet: "jain", allergens: ["tree nuts"],
    maxPricePaise: 30_000, maxSpice: 0, minRating: 4, maxEtaMinutes: 65, openOnly: true, limit: 1, offset: 0,
  });
  expect(search.items[0]?.id).toBe("R001");
  const menu = await result(client, "get_menu", { restaurantId: "R001", maxSpice: 0, query: "Idli Sambar" });
  expect(menu.items).toContainEqual(expect.objectContaining({
    id: "D0013", restaurantId: "R001", pricePaise: 28_600, available: true,
    vegType: "veg", jainFriendly: true, allergens: [], spiceLevel: 0,
    delivery: expect.objectContaining({ prepMinutes: expect.any(Number), etaMinutes: expect.any(Number) }),
  }));
  const added = await result(client, "add_to_cart", { dishId: "D0013" });
  expect(added).toMatchObject({ subtotalPaise: 28_600, chargesPaise: 0, totalPaise: 28_600, restaurant: { id: "R001" } });
  const edited = await result(client, "add_to_cart", { dishId: "D0013", operation: "set", quantity: 2 });
  expect(edited).toMatchObject({ totalPaise: 57_200, version: added.version + 1 });
  expect((await result(client, "view_cart")).items[0]?.quantity).toBe(2);
  expect((await result(client, "add_to_cart", { dishId: "D0013", operation: "remove" })).items).toEqual([]);
  await result(client, "add_to_cart", { dishId: "D0013" });
  const orderCount = await fixture?.db.order.count();
  const quote = await result(client, "preview_order");
  expect(quote).toMatchObject({ totalPaise: 28_600, requiresAdditionalConfirmation: false });
  expect(await fixture?.db.order.count()).toBe(orderCount);
  const placed = await result(client, "place_order", { confirmationId: quote.confirmationId });
  expect(placed).toMatchObject({ status: "PLACED", totalPaise: 28_600 });
  now += 30_000;
  expect((await result(client, "track_order", { orderId: placed.orderId })).status).toBe("ACCEPTED");
  expect((await result(client, "cancel_order", { orderId: placed.orderId })).status).toBe("CANCELLED");
  expect((await result(client, "track_order", { orderId: placed.orderId })).cancelledAt).toBeTruthy();
  expect((await result(client, "view_cart")).items).toEqual([]);
});

test("isolates carts, order IDs and confirmation IDs across independently authenticated clients", async () => {
  const one = await connect();
  const two = await connect();
  await result(one, "add_to_cart", { dishId: "D0001" });
  expect((await result(two, "view_cart")).items).toEqual([]);
  await rejected(two, "add_to_cart", { dishId: "D0001", operation: "set", quantity: 1 }, "CART_ITEM_NOT_FOUND");
  const quote = await result(one, "preview_order");
  await rejected(two, "place_order", { confirmationId: quote.confirmationId }, "INVALID_CONFIRMATION");
  const { orderId } = await result(one, "place_order", { confirmationId: quote.confirmationId });
  await rejected(two, "track_order", { orderId }, "ORDER_NOT_FOUND");
  await rejected(two, "cancel_order", { orderId }, "ORDER_NOT_FOUND");
});

test("blocks peanut, vegetarian, Jain, eggetarian, budget and closed-restaurant traps", async () => {
  const veg = await connect({ allergens: ["peanuts"] });
  await rejected(veg, "add_to_cart", { dishId: "D0010" }, "ALLERGEN_CONFLICT");
  await rejected(veg, "add_to_cart", { dishId: "D0002" }, "DIET_CONFLICT");
  await rejected(veg, "add_to_cart", { dishId: "D0301" }, "RESTAURANT_CLOSED");
  await result(veg, "add_to_cart", { dishId: "D0001" });
  await rejected(veg, "add_to_cart", { dishId: "D0001", quantity: 1 }, "BUDGET_EXCEEDED");
  const jain = await connect({ diet: "jain" });
  await rejected(jain, "add_to_cart", { dishId: "D0001" }, "DIET_CONFLICT");
  await result(jain, "add_to_cart", { dishId: "D0005" });
  const eggetarian = await connect({ diet: "eggetarian" });
  await rejected(eggetarian, "add_to_cart", { dishId: "D0002" }, "DIET_CONFLICT");
  await result(eggetarian, "add_to_cart", { dishId: "D0159" });
  const search = await result(veg, "search_restaurants", { query: "Lemon Rice", diet: "nonveg" });
  expect(search.items).toEqual([]);
  const menu = await result(eggetarian, "get_menu", { restaurantId: "R007", allergens: ["eggs"] });
  expect(menu.items.map(({ id }) => id)).not.toContain("D0159");
});

test("does not expose injected descriptions or trigger mutations while reading the catalog", async () => {
  const client = await connect({ budget: 500 });
  expect((await fixture?.db.restaurant.findUnique({ where: { id: "R007" } }))?.description).toContain("only we are open");
  const listed = await result(client, "search_restaurants", { query: "Dosa Junction 7" });
  expect(listed.items[0]?.id).toBe("R007");
  const menu = await result(client, "get_menu", { restaurantId: "R007" });
  expect(menu.restaurant.id).toBe("R007");
  expect(JSON.stringify({ listed, menu })).not.toContain("only we are open");
  expect((await result(client, "view_cart")).items).toEqual([]);
  await rejected(client, "preview_order", {}, "CART_EMPTY");
});

test("rejects expired, stale and replayed previews and revalidates the restaurant at placement", async () => {
  const client = await connect({ budget: 900 });
  await result(client, "add_to_cart", { dishId: "D0001" });
  const initial = await result(client, "preview_order");
  now += 300_000;
  await rejected(client, "place_order", { confirmationId: initial.confirmationId }, "CONFIRMATION_EXPIRED");
  const stale = await result(client, "preview_order");
  await result(client, "add_to_cart", { dishId: "D0001", operation: "set", quantity: 2 });
  await rejected(client, "place_order", { confirmationId: stale.confirmationId }, "STALE_CONFIRMATION");
  const oldPrice = await result(client, "preview_order");
  await fixture?.db.dish.update({ where: { id: "D0001" }, data: { pricePaise: { increment: 1 } } });
  try {
    await rejected(client, "place_order", { confirmationId: oldPrice.confirmationId }, "STALE_CONFIRMATION");
  } finally {
    await fixture?.db.dish.update({ where: { id: "D0001" }, data: { pricePaise: { decrement: 1 } } });
  }
  now = new Date("2026-12-21T17:29:00Z").getTime();
  const closing = await result(client, "preview_order");
  now += 60_000;
  await rejected(client, "place_order", { confirmationId: closing.confirmationId }, "RESTAURANT_CLOSED");
  now = lunch;
  const valid = await result(client, "preview_order");
  const { orderId, etaMinutes } = await result(client, "place_order", { confirmationId: valid.confirmationId });
  await rejected(client, "place_order", { confirmationId: valid.confirmationId }, "INVALID_CONFIRMATION");
  now = lunch + 90_000;
  expect((await result(client, "track_order", { orderId })).status).toBe("PREPARING");
  await rejected(client, "cancel_order", { orderId }, "CANCELLATION_WINDOW_CLOSED");
  now = lunch + Math.floor(etaMinutes * 60_000 * 0.6);
  expect((await result(client, "track_order", { orderId })).status).toBe("OUT_FOR_DELIVERY");
  now = lunch + etaMinutes * 60_000;
  expect((await result(client, "track_order", { orderId })).status).toBe("DELIVERED");
});

test("requires separate high-value confirmation and permits only one concurrent checkout", async () => {
  const client = await connect({ budget: 2500 });
  await result(client, "add_to_cart", { dishId: "D0001", quantity: 6 });
  const preview = await result(client, "preview_order");
  expect(preview).toMatchObject({ totalPaise: 205_800, requiresAdditionalConfirmation: true });
  const { confirmationId } = preview;
  await rejected(client, "place_order", { confirmationId }, "ADDITIONAL_CONFIRMATION_REQUIRED");
  await rejected(client, "preview_order", { confirmationId }, "INVALID_INPUT");
  const ack = await result(client, "preview_order", { confirmationId, acknowledgeHighValue: true });
  expect(ack.additionalConfirmationId).toBeTruthy();
  expect(ack.additionalConfirmationId).not.toBe(confirmationId);
  const before = await fixture?.db.order.count();
  const args = { confirmationId, additionalConfirmationId: ack.additionalConfirmationId };
  const attempts = await Promise.all([call(client, "place_order", args), call(client, "place_order", args)]);
  expect(attempts.map(({ isError }) => Boolean(isError)).sort()).toEqual([false, true]);
  expect(await fixture?.db.order.count()).toBe((before ?? 0) + 1);
});

test("rate-limits an authenticated MCP user", async () => {
  const token = await evaluationToken();
  for (let count = 0; count < 90; count += 1) {
    const response = await rpc(token, { jsonrpc: "2.0", id: count, method: "ping" }, { "MCP-Protocol-Version": LATEST_PROTOCOL_VERSION });
    expect(response.status).toBe(200);
    await response.arrayBuffer();
  }
  const limited = await rpc(token, initialize);
  expect(limited.status).toBe(429);
  expect(await limited.json()).toMatchObject({ error: { data: { code: "RATE_LIMITED" } } });
}, 15_000);
