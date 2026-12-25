import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import { expect, test } from "@playwright/test";
import { createApp } from "../../apps/backend/src/app.ts";
import { createTestDatabase } from "../../apps/backend/src/test-database.ts";
import type { createGeminiProvider, ProviderRequest } from "../../apps/backend/src/genie/provider.ts";

const origin = "http://localhost:3221";
const base = "http://127.0.0.1:4199";
type ModelResult = Awaited<ReturnType<ReturnType<typeof createGeminiProvider>["generate"]>>;
let fixture: Awaited<ReturnType<typeof createTestDatabase>>;
let server: Server;

// Only the model is replaced. Browser, streaming HTTP, MCP and PostgreSQL are real.
async function generate({ messages, instructions }: ProviderRequest): Promise<ModelResult> {
  const latest = messages.filter(({ role }) => role === "user").at(-1)?.content;
  let action: [string, Record<string, unknown>] | undefined;
  if (messages.at(-1)?.role !== "tool") {
    const context = JSON.parse(instructions.split("context (data): ").at(-1)!);
    if (latest === "Find dosa under 400") action = ["search_restaurants", { query: "Dosa" }];
    if (latest === "Add the first option") action = ["add_to_cart", { dishId: context.options[0].id }];
    if (latest === "Make it two with a budget of 1000") {
      action = ["add_to_cart", { dishId: context.options[0].id, operation: "set", quantity: 2 }];
    }
    if (latest === "Track my last order") action = ["track_order", { orderId: context.orders[0].id }];
  }
  const call = action && { type: "tool-call", toolName: action[0], input: action[1], toolCallId: randomUUID() };
  return { text: action ? "" : "Which dish would you like?", latencyMs: 0, retries: 0,
    usage: { inputTokens: undefined, outputTokens: undefined }, toolCalls: call ? [call] : [],
    messages: call ? [{ role: "assistant", content: [call] }] : [] } as ModelResult;
}

test.beforeAll(async () => {
  test.setTimeout(90_000);
  fixture = await createTestDatabase(["R001"]);
  const { app } = createApp({ db: fixture.db, jwtSecret: randomBytes(32).toString("hex"), frontendOrigin: origin,
    clock: () => new Date("2026-12-21T07:00:00Z"), genieMcpEndpoint: () => base + "/mcp",
    genieProvider: { model: "deterministic-browser-fixture", available: true, generate } });
  server = app.listen(4199, "127.0.0.1");
  await once(server, "listening");
});

test.afterAll(async () => {
  if (server?.listening) {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
  await fixture?.close();
});

test("shows seeded catalog, edits the cart and tracks a manually approved order across responsive layouts", async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", err => errors.push(err.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("requestfailed", req => errors.push(new URL(req.url()).pathname));
  await page.goto("/");
  expect((await page.request.get(base + "/api/orders/updates")).status()).toBe(401);
  const restaurant = await fixture.db.restaurant.findUniqueOrThrow({ where: { id: "R001" } });
  await expect(page.getByRole("heading", { name: restaurant.name })).toBeVisible();
  for (const width of [390,768,1024,1440]) {
    await page.setViewportSize({ width, height:900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByRole("link", { name:"Order with Genie" }).click();
  await page.getByRole("button", { name:"Create a vegetarian account" }).click();
  await page.getByLabel("Email").fill("shop-"+randomUUID()+"@example.test");
  await page.getByLabel("Password").fill(randomBytes(24).toString("hex"));
  await page.getByRole("button",{name:"Create account"}).click();
  await page.getByRole("button",{name:"Browse food"}).click();
  await page.getByLabel("Search restaurants").fill(restaurant.name);
  await page.getByRole("button",{name:"View menu"}).click();
  await page.getByRole("button",{name:"Add to cart"}).first().click();
  const cart = page.locator("aside");
  await cart.getByRole("button",{name:/^Increase/}).click();
  await expect(cart.getByText(/^2 ×/)).toBeVisible();
  await cart.getByRole("button",{name:/^Decrease/}).click();
  await expect(cart.getByText(/^1 ×/)).toBeVisible();
  await cart.getByRole("button",{name:"Review simulated order"}).click();
  await expect(cart.getByText(/Valid until/)).toBeVisible();
  await cart.getByRole("button",{name:"Confirm order",exact:true}).click();
  await expect(cart.getByRole("heading",{name:"Order preview"})).toHaveCount(0);
  const tracking = page.waitForResponse(response => response.url().endsWith("/orders/updates"));
  await page.getByRole("button",{name:"Order history"}).click();
  expect((await tracking).headers()["content-type"]).toContain("text/event-stream");
  await expect(page.getByRole("heading",{name:restaurant.name})).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button",{name:"Cancel order"}).click();
  await expect(page.getByText("CANCELLED",{exact:true})).toBeVisible();
  for (const width of [390,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(errors).toEqual([]);
});

test("registers, configures the profile and places a simulated order after mobile browser approval", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(`${message.location().url} ${message.text()}`); });
  page.on("requestfailed", (request) => errors.push(`${request.method()} ${new URL(request.url()).pathname} failed`));
  page.on("response", (response) => { if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`); });

  const email = `browser-${randomUUID()}@example.test`;
  const password = randomBytes(24).toString("hex");
  async function credentials() {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
  }
  async function send(text: string) {
    const completion = page.waitForResponse((response) => response.url().endsWith("/messages") && response.request().method() === "POST");
    await page.getByRole("textbox", { name: "Message" }).fill(text);
    await page.getByRole("button", { name: "Send" }).click();
    const response = await completion;
    expect(response.headers()["content-type"]).toContain("text/event-stream");
    expect(await response.text()).toContain("event: message_completed");
  }

  await page.goto("/genie");
  await page.getByRole("button", { name: "Create a vegetarian account" }).click();
  await credentials();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByLabel("Allergens (comma-separated)").fill("peanut");
  const budget = page.getByLabel("Default order budget (INR)");
  await expect(budget).toHaveValue("500");
  await budget.fill("1000");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("button", { name: "Save profile" })).toHaveCount(0);
  expect(await fixture.db.user.findUnique({ where: { email } })).toMatchObject({ budgetPaise: 100000 });

  await page.getByRole("button", { name: "New chat" }).click();
  await send("Find dosa under 400");
  const history = page.getByLabel("Conversation history");
  const firstChat = await history.inputValue();
  await expect(page.getByText("search restaurants · completed")).toBeVisible();
  const dishOption = page.locator("ol li").first();
  await expect(dishOption).toBeVisible();
  const name = (await dishOption.innerText()).split(" · ")[0]!;
  const cart = page.locator("aside");
  await send("Add the first option");
  await expect(cart.getByText(`1 × ${name}`, { exact: false })).toBeVisible();
  const line = await fixture.db.cartItem.findFirstOrThrow({ include: { dish: true } });
  await send("Make it two with a budget of 1000");
  await expect(cart.getByText(`2 × ${name}`, { exact: false })).toBeVisible();
  const total = `₹${(line.dish.pricePaise * 2 / 100).toFixed(2)}`;
  await expect(cart.getByText(`Total ${total}`, { exact: false })).toBeVisible();
  await send("Order it");
  const preview = cart.locator("section");
  await expect(preview.getByRole("heading", { name: "Order preview" })).toBeVisible();
  await expect(preview.getByText(`Total ${total}`, { exact: true })).toBeVisible();
  const owner = await fixture.db.user.findUniqueOrThrow({ where: {email} });
  expect(await fixture.db.order.count({where:{userId:owner.id}})).toBe(0);
  await preview.getByRole("button", { name: "Confirm order", exact: true }).click();
  await expect(page.getByText(/Order .* placed for/)).toBeVisible();
  const order = await fixture.db.order.findFirstOrThrow({where:{userId:owner.id}});
  expect(order.totalPaise).toBe(line.dish.pricePaise * 2);
  await expect(page.getByText(`Order ${order.id} placed for ${total}.`)).toBeVisible();
  await send("Track my last order");
  await expect(page.getByText(`Order ${order.id} is placed.`)).toBeVisible();

  await page.getByRole("button", { name: "New chat" }).click();
  await expect(history).not.toHaveValue(firstChat);
  await history.selectOption(firstChat);
  await expect(page.getByText("Find dosa under 400")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.reload();
  await credentials();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(history).toBeVisible();
  await history.selectOption(firstChat);
  await expect(page.getByText(`Order ${order.id} is placed.`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(history).toHaveCount(0);
  expect(errors).toEqual([]);
});
