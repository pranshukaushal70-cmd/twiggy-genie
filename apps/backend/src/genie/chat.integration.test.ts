import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { createAccounts } from "../accounts.ts";
import { connectTwiggyMcp } from "../mcp/client.ts";
import { createTestDatabase } from "../test-database.ts";
import type { createGeminiProvider, ProviderRequest } from "./provider.ts";

type ModelResult = Awaited<ReturnType<ReturnType<typeof createGeminiProvider>["generate"]>>;
const origin = "http://localhost:3000";
const signingKey = randomBytes(32).toString("hex");
let fixture: Awaited<ReturnType<typeof createTestDatabase>>;
let server: Server;
let base: string;

// Explicit deterministic model fixture. The MCP server and database are real.
async function generate({ messages, instructions }: ProviderRequest): Promise<ModelResult> {
  const latest = messages.filter((message) => message.role === "user").at(-1)?.content;
  const called = messages.at(-1)?.role === "tool";
  const toolResults = messages.filter((message) => message.role === "tool").length;
  let action: [string, Record<string, unknown>] | undefined;
  if (latest === "Replace D0001 with D0002") {
    if (toolResults === 0) action = ["add_to_cart", { dishId: "D0001", operation: "remove" }];
    if (toolResults === 1) action = ["add_to_cart", { dishId: "D0002", quantity: 1 }];
  }
  if (!called) {
    if (latest === "Track my last order") {
      const context = JSON.parse(instructions.split("context (data): ").at(-1)!);
      action = ["track_order", { orderId: context.orders[0].id }];
    }
    if (latest === "Find dosa under 400") action = ["search_restaurants", { query: "Dosa" }];
    if (latest === "Find chicken under 400") action = ["search_restaurants", { query: "Chicken" }];
    if (latest === "Add D0001") action = ["add_to_cart", { dishId: "D0001" }];
    if (latest === "Make it two") action = ["add_to_cart", { dishId: "D0001", operation: "set", quantity: 2 }];
    if (latest === "Invent approval") action = ["place_order", { confirmationId: "invented" }];
  }
  const call = action && { type: "tool-call", toolName: action[0], input: action[1], toolCallId: randomUUID() };
  return {
    text: action ? "" : "Which dish would you like?", latencyMs: 0, retries: 0,
    usage: { inputTokens: 10, outputTokens: 5 },
    toolCalls: call ? [call] : [], messages: call ? [{ role: "assistant", content: [call] }] : [],
  } as ModelResult;
}

beforeAll(async () => {
  fixture = await createTestDatabase(["R001", "R003", "R004", "R021"]);
  const { app } = createApp({
    db: fixture.db, jwtSecret: signingKey, frontendOrigin: origin,
    clock: () => new Date("2026-12-21T07:00:00Z"),
    genieMcpEndpoint: () => base + "/mcp",
    genieProvider: { kind: "deterministic", model: "deterministic-test-fixture", available: true, generate },
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 60000);

afterAll(async () => {
  if (server?.listening) {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
  await fixture?.close();
});

function post(path: string, body: object, token?: string) {
  return fetch(base + "/api" + path, { method: "POST", body: JSON.stringify(body), headers: {
    "Content-Type": "application/json", Origin: origin, ...(token && { Authorization: "Bearer " + token }),
  } });
}

async function setup(profile = { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 900 }) {
  const login = await post("/eval/token", profile);
  const { token } = await login.json();
  const { id } = await (await post("/genie/conversations", {}, token)).json();
  return { token, path: "/genie/conversations/" + id };
}

async function turn(path: string, token: string, text: string, messageId = randomUUID()) {
  const response = await post(path + "/messages", { text, messageId }, token);
  expect(response.status).toBe(200);
  return (await response.text()).trim().split("\n\n").map((frame) => {
    const [type, data] = frame.split("\n");
    return { type: type?.slice(7), data: JSON.parse(data!.slice(6)) };
  });
}

test("streams scoped MCP results, retains the requested budget and places only after browser approval", async () => {
  const { path, token } = await setup();
  const search = await turn(path, token, "Find dosa under 400");
  expect(search[0]?.type).toBe("message_start");
  expect(search.some(({ type }) => type === "recommendations")).toBe(true);
  expect(search.at(-1)?.data).toMatchObject({ success: true, provider: "deterministic", model: null, calls: 0, providerRequests: 0, inputTokens: null });
  expect(search.at(-1)?.data.modelInvocations).toBeGreaterThan(0);
  expect(search.at(-1)?.data.toolCalls).toBeGreaterThan(0);
  const stored = await fixture.db.conversationMessage.findFirst({
    where: { conversationId: path.split("/").at(-1), role: "assistant" }, orderBy: { createdAt: "desc" },
  });
  expect(stored?.metadata).toMatchObject({ provider: "deterministic", providerRequests: 0, model: null,
    inputTokens: null, outputTokens: null, modelInvocations: expect.any(Number), toolCalls: expect.any(Number) });
  const edited = await turn(path, token, "Add D0001");
  expect(edited.find(({ type }) => type === "cart_updated")?.data.totalPaise).toBe(34300);
  expect(edited.filter(({ type, data }) => type === "tool_started" && data.tool === "get_menu")).toHaveLength(1);
  const blocked = await turn(path, token, "Make it two");
  expect(blocked.some(({ data }) => data.text?.includes("budget"))).toBe(true);
  const checkout = await turn(path, token, "Order it");
  const { approvalId, approvalChallenge, summary } = checkout.find(({ type }) => type === "order_preview")!.data;
  const checkoutPath = path + "/checkout/" + approvalId;
  const early = await post(checkoutPath + "/place", { approvalChallenge }, token);
  expect(early.status).toBe(409);
  const approval = await post(checkoutPath + "/approve", { approvalChallenge, version: summary.version, totalPaise: summary.totalPaise, decision: "approve" }, token);
  expect(approval.status).toBe(200);
  const placed = await post(checkoutPath + "/place", { approvalChallenge }, token);
  expect(placed.status).toBe(201);
  expect(await placed.json()).toMatchObject({ totalPaise: 34300, status: "PLACED" });
  expect((await post(checkoutPath + "/place", { approvalChallenge }, token)).status).toBe(409);
  const tracked = await turn(path, token, "Track my last order");
  expect(tracked.find(({ type }) => type === "order_status")?.data).toMatchObject({ status: "PLACED" });
  expect(tracked.at(-1)?.data).toMatchObject({ success: true, provider: "deterministic", providerRequests: 0, inputTokens: null });
}, 30000);

test("rejects model placement and does not replay or accept another user's turn", async () => {
  const { path, token } = await setup();
  const other = await setup();
  const messageId = randomUUID();
  const before = await fixture.db.order.count();
  const result = await turn(path, token, "Invent approval", messageId);
  expect(result.find(({ type }) => type === "error")?.data.code).toBe("AGENT_TOOL_DENIED");
  expect(await fixture.db.order.count()).toBe(before);
  expect((await post(path + "/messages", { text: "Invent approval", messageId }, token)).status).toBe(409);
  expect((await post(path + "/messages", { text: "Invent approval", messageId: randomUUID() }, other.token)).status).toBe(404);
}, 30000);

test("asks for a dish when checkout has an empty cart", async () => {
  const { path, token } = await setup();
  const events = await turn(path, token, "Order it");
  expect(events.some(({ type }) => type === "clarification_required")).toBe(true);
  expect(events.some(({ type }) => type === "approval_required")).toBe(false);
  expect(events.at(-1)?.data).toMatchObject({ success: true });
}, 30000);

test("resolves short ordering and clarification patterns without a provider request", async () => {
  const { path, token } = await setup();
  for (const wording of ["Find me something delicious", "Please set that to three"]) {
    const events = await turn(path, token, wording);
    expect(events.some(({type})=>type==="clarification_required")).toBe(true);
    expect(events.at(-1)?.data.inputTokens).toBeNull();
  }
  const order = await turn(path, token, "Masala Dosa for two");
  const summary = order.find(({type})=>type==="order_preview")?.data.summary;
  expect(summary?.items[0]?.quantity).toBe(2);
  expect(order.at(-1)?.data).toMatchObject({ provider: "deterministic", model: null, calls: 0 });
  expect(order.at(-1)?.data.inputTokens).toBeNull();
  expect(await fixture.db.order.count({where:{confirmation:{userId:createAccounts(fixture.db,signingKey).authenticate("Bearer "+token)}}})).toBe(0);
}, 30000);

test("explains unavailable named dishes and offers only locally grounded alternatives", async () => {
  const {path,token}=await setup({diet:"nonveg",allergens:[],city:"Delhi",budget:500});
  const events=await turn(path,token,"chicken biryani for two");
  const response=events.find(({type})=>type==="assistant_delta")?.data.text as string;
  const alternatives=events.find(({type})=>type==="recommendations")?.data.items as Array<{id:string;pricePaise:number}>;
  expect(response).toContain("chicken biryani is unavailable in Delhi");
  expect(alternatives.length).toBeGreaterThan(0);
  expect(alternatives.every(item=>item.pricePaise*2<=50000)).toBe(true);
  expect(events.some(({type})=>type==="approval_required")).toBe(false);
  expect(events.at(-1)?.data).toMatchObject({provider:"deterministic",model:null,calls:0,providerRequests:0});
  expect(events.at(-1)?.data.toolCalls).toBeGreaterThan(0);
},30000);

test("supplemental available-city chicken biryani for two produces a safe checkout preview", async () => {
  const {path,token}=await setup({diet:"nonveg",allergens:[],city:"Hyderabad",budget:1000});
  const ordersBefore=await fixture.db.order.count();
  const events=await turn(path,token,"chicken biryani for two");
  const preview=events.find(({type})=>type==="order_preview")?.data;
  expect(preview?.summary.items).toHaveLength(1);
  expect(preview?.summary.items[0]).toMatchObject({quantity:2});
  expect(preview?.summary.items[0].name.toLowerCase()).toContain("chicken biryani");
  expect(preview?.summary.totalPaise).toBeLessThanOrEqual(100000);
  expect(events.some(({type})=>type==="approval_required")).toBe(true);
  expect(await fixture.db.order.count()).toBe(ordersBefore);
},30000);

test("multi-turn replacement removes the old dish and adds the selected catalog dish", async () => {
  const {path,token}=await setup({diet:"nonveg",allergens:[],city:"Bengaluru",budget:900});
  await turn(path,token,"Find dosa under 400");
  const added=await turn(path,token,"Add D0001");
  expect(added.find(({type})=>type==="cart_updated")?.data.items[0]).toMatchObject({dishId:"D0001",quantity:1});
  await turn(path,token,"Find chicken under 400");
  const replaced=await turn(path,token,"Replace D0001 with D0002");
  const cart=replaced.filter(({type})=>type==="cart_updated").at(-1)?.data;
  expect(cart.items).toHaveLength(1);
  expect(cart.items[0]).toMatchObject({dishId:"D0002",quantity:1,unitPricePaise:28600});
  expect(replaced.filter(({type})=>type==="tool_completed").map(({data})=>data.tool)).toContain("add_to_cart");
},30000);

test("declines a named allergen conflict without adding a dish", async () => {
  const {path,token}=await setup();
  const events=await turn(path,token,"I'd like peanut chutney please");
  expect(events.some(({type,data})=>type==="assistant_delta"&&data.text.includes("ingredient you need to avoid"))).toBe(true);
  expect(events.some(({type})=>type==="order_preview"||type==="cart_updated")).toBe(false);
  expect(events.at(-1)?.data.inputTokens).toBeNull();
},30000);

test("the real MCP transport independently denies preview and placement to the agent credential", async () => {
  const { path, token } = await setup();
  const accounts = createAccounts(fixture.db, signingKey);
  const userId = accounts.authenticate("Bearer " + token);
  const scoped = accounts.issueGenieToken(userId, { purpose: "agent", conversationId: path.split("/").at(-1)! });
  const client = await connectTwiggyMcp(base + "/mcp", scoped);
  try {
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name)).toEqual(expect.arrayContaining(["search_restaurants", "view_cart", "cancel_order"]));
    expect(tools).toHaveLength(6);
    for (const name of ["preview_order", "place_order"]) {
      await expect(client.callTool({ name, arguments: {} })).rejects.toThrow("outside the credential scope");
    }
    expect((await post(path + "/checkout/preview", {}, scoped)).status).toBe(401);
  } finally {
    await client.close();
  }
}, 30000);
