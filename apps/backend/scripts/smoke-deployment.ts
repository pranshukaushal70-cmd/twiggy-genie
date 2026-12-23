import assert from "node:assert/strict";
import { connectTwiggyMcp } from "../src/mcp/client.ts";
import { toolContracts } from "../src/mcp/contracts.ts";

function origin(value: string | undefined) {
  const url = new URL(value ?? "");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  assert.ok(url.origin === value && (url.protocol === "https:" || (loopback && url.protocol === "http:")),
    "Supply bare HTTPS origins or local HTTP origins.");
  return url.origin;
}

async function main() {
  const api = origin(process.argv[2]);
  const frontend = origin(process.argv[3]);
  async function get(path: string, headers?: HeadersInit) {
    return fetch(api + path, { headers, redirect: "error", signal: AbortSignal.timeout(90000) });
  }
  const start = performance.now();
  assert.equal((await get("/health")).status, 200);
  const initialHealthMs = Math.round(performance.now() - start);
  assert.equal((await get("/ready")).status, 200);
  const page = await fetch(frontend, { redirect: "error", signal: AbortSignal.timeout(90000) });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Twiggy Genie/i);
  const storefront = await get("/api/storefront", { Origin: frontend });
  assert.equal(storefront.headers.get("access-control-allow-origin"), frontend);
  assert.equal(storefront.status, 200);
  const catalog = await storefront.json();
  assert.ok(catalog.restaurants.length && catalog.dishes.length);
  assert.equal((await get("/mcp")).status, 401);

  const issued = await fetch(api + "/api/eval/token", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", Origin: frontend },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 400 }),
  });
  assert.equal(issued.status, 200);
  const data = await issued.json();
  assert.deepEqual(Object.keys(data), ["token"]);
  assert.equal(typeof data.token, "string");
  const updates = await get("/api/orders/updates", { Authorization: `Bearer ${data.token}`, Origin: frontend });
  assert.equal(updates.status, 200);
  assert.match(updates.headers.get("content-type") ?? "", /^text\/event-stream/);
  const reader = updates.body?.getReader();
  assert.ok(reader, "Order updates should return a readable SSE stream.");
  try {
    const firstEvent = await reader.read();
    assert.equal(firstEvent.done, false);
    assert.match(new TextDecoder().decode(firstEvent.value), /data: \{"items":\[\]/);
  } finally {
    await reader.cancel();
  }
  const client = await connectTwiggyMcp(api + "/mcp", data.token);
  try {
    const { tools } = await client.listTools({}, { timeout: 10000 });
    assert.deepEqual(tools.map(tool => tool.name).sort(), Object.keys(toolContracts).sort());
    const cart = await client.callTool({ name: "view_cart", arguments: {} }, undefined, { timeout: 10000 });
    assert.deepEqual(toolContracts.view_cart.output.parse(cart.structuredContent).items, []);
    const search = await client.callTool({ name: "search_restaurants", arguments: { limit: 3 } }, undefined, { timeout: 10000 });
    assert.ok(toolContracts.search_restaurants.output.parse(search.structuredContent).items.length);
    console.log(JSON.stringify({ initialHealthMs, publicStorefront: true, readiness: true, mcpTools: tools.length, isolatedCart: true }));
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error("Deployment smoke failed. Check hosting, CORS, catalog import, and MCP connectivity.");
  process.exitCode = 1;
});
