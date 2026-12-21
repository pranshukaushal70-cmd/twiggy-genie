import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { importCatalog } from "./catalog-import.ts";
import { readDataset } from "./dataset.ts";
import { createDatabase, type Database } from "./db.ts";
import { readEnv } from "./env.ts";

const schema = `twiggy_test_${randomUUID().replaceAll("-", "")}`;
const jwtSecret = randomBytes(32).toString("hex");
const frontendOrigin = "http://localhost:3000";
const password = "A long test-only phrase";
const baseTime = new Date("2026-12-21T07:30:00Z").getTime();
let admin: Database | undefined;
let schemaCreated = false;
let db: Database;
let connectionString: string;
let services: ReturnType<typeof createApp>;
let now: number;

beforeAll(async () => {
  const url = new URL(process.env.COMMERCE_TEST_DATABASE_URL ?? readEnv().DATABASE_URL);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("Commerce integration tests require a loopback PostgreSQL database.");
  }
  admin = createDatabase(url.toString());
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  schemaCreated = true;
  url.searchParams.set("schema", schema);
  connectionString = url.toString();
  const cli = fileURLToPath(new URL("../../../node_modules/prisma/build/index.js", import.meta.url));
  const backend = fileURLToPath(new URL("../", import.meta.url));
  execFileSync(process.execPath, [cli, "migrate", "deploy"], {
    cwd: backend, env: { ...process.env, DATABASE_URL: connectionString }, stdio: "pipe",
  });
  db = createDatabase(connectionString);
  const dataset = await readDataset(fileURLToPath(new URL("../../../data/twiggy_genie_v1/", import.meta.url)));
  const ids = new Set(["R001", "R007", "R010", "R013"]);
  await importCatalog(db, {
    restaurants: dataset.restaurants.filter(({ id }) => ids.has(id)),
    dishes: dataset.dishes.filter(({ restaurant_id }) => ids.has(restaurant_id)),
  });
}, 60_000);

afterAll(async () => {
  await db?.$disconnect();
  if (schemaCreated) await admin?.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
  await admin?.$disconnect();
});

beforeEach(() => {
  now = baseTime;
  services = createApp({ db, jwtSecret, frontendOrigin, clock: () => new Date(now) });
});

async function signup(profile: Record<string, unknown> = {}) {
  const email = `${randomUUID()}@example.test`;
  const response = await request(services.app).post("/api/auth/signup").send({
    email, password, profile: { city: "Bengaluru", diet: "veg", ...profile },
  }).expect(201);
  return { ...response.body, email } as { email: string; token: string; profile: { id: string; email: string } };
}

function auth(token: string) {
  const api = request(services.app);
  return {
    get: (path: string) => api.get(path).auth(token, { type: "bearer" }),
    post: (path: string, body: object = {}) => api.post(path).auth(token, { type: "bearer" }).send(body),
    patch: (path: string, body: object) => api.patch(path).auth(token, { type: "bearer" }).send(body),
    remove: (path: string) => api.delete(path).auth(token, { type: "bearer" }),
  };
}

async function preview(api: ReturnType<typeof auth>) {
  return (await api.post("/api/cart/preview").expect(200)).body as {
    confirmationId: string; totalPaise: number; requiresAdditionalConfirmation: boolean;
  };
}

test("authenticates a normalized email, hashes passwords, and rejects bad and expired credentials", async () => {
  const { token, email, profile } = await signup();
  expect(profile).not.toHaveProperty("passwordHash");
  const user = await db.user.findUniqueOrThrow({ where: { id: profile.id } });
  expect(user.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  const api = request(services.app);
  await api.get("/api/profile").expect(401);
  await api.get("/api/profile").auth(token, { type: "bearer" }).expect(200);
  await api.post("/api/auth/login").send({ email: ` ${email.toUpperCase()} `, password }).expect(200);
  const failed = await api.post("/api/auth/login").send({ email, password: "wrong-password" }).expect(401);
  const unknown = await api.post("/api/auth/login").send({ email: "absent@example.test", password }).expect(401);
  expect(failed.body).toEqual(unknown.body);
  await api.post("/api/auth/signup").send({ email, password, profile: { city: "Bengaluru" } }).expect(409);
  await api.post("/api/auth/signup").send({ email, password: "🙂".repeat(19), profile: { city: "Bengaluru" } }).expect(400);
  const expired = jwt.sign({}, jwtSecret, {
    subject: profile.id, issuer: "twiggy-genie", audience: "twiggy-genie-api", algorithm: "HS256", expiresIn: -1,
  });
  await api.get("/api/profile").auth(expired, { type: "bearer" }).expect(401);
});

test("updates only the authenticated profile and clears the saved coordinates on an address change", async () => {
  const first = await signup({ address: "First delivery address", coordinates: { latitude: 13, longitude: 77 } });
  const second = await signup();
  const api = auth(first.token);
  await api.patch("/api/profile", { userId: second.profile.id, diet: "jain" }).expect(400);
  const updated = await api.patch("/api/profile", { address: "Second delivery address", allergens: ["Peanuts"], budgetPaise: 50_000 }).expect(200);
  expect(updated.body).toMatchObject({
    id: first.profile.id, address: "Second delivery address", latitude: null, longitude: null, allergens: ["peanut"], budgetPaise: 50_000,
  });
  const untouched = await auth(second.token).get("/api/profile").expect(200);
  expect(untouched.body).toMatchObject({ id: second.profile.id, address: null, allergens: [] });
});

test("searches real menus and dishes with combined price, spice, cuisine, rating, diet and ETA filters", async () => {
  const { token } = await signup({ allergens: ["peanuts"], coordinates: { latitude: 13.04221, longitude: 77.61355 } });
  const api = auth(token);
  const restaurants = await api.get("/api/restaurants?query=chaat&cuisine=South%20Indian&minRating=4.5&openOnly=true").expect(200);
  expect(restaurants.body.items.map((item: { id: string }) => item.id)).toEqual(["R001"]);
  const result = await api.get("/api/dishes?query=Idli%20Sambar&diet=jain&maxSpice=0&maxPricePaise=30000&minRating=4&maxEtaMinutes=34").expect(200);
  expect(result.body.items).toContainEqual(expect.objectContaining({
    id: "D0013", spiceLevel: 0, pricePaise: 28_600, delivery: expect.objectContaining({ locationBasis: "delivery_coordinates" }),
  }));
  const menu = await api.get("/api/restaurants/R001/menu?limit=100").expect(200);
  expect(menu.body.items.map((item: { id: string }) => item.id)).not.toContain("D0010");
  const response = await api.get("/api/restaurants/R007/menu").expect(200);
  expect(response.body.restaurant).not.toHaveProperty("description");
  expect(JSON.stringify(response.body)).not.toContain("only we are open");
  await api.get("/api/dishes?minSpice=5&maxSpice=1").expect(400);
});

test("rejects diet and allergen conflicts, missing catalog coverage, and restaurants flagged closed", async () => {
  const { token } = await signup({ allergens: ["groundnuts"] });
  const api = auth(token);
  async function rejected(dishId: string, code: string) {
    const result = await api.post("/api/cart/items", { dishId, quantity: 1 }).expect(409);
    expect(result.body.error.code).toBe(code);
  }
  await rejected("D0002", "DIET_CONFLICT");
  await rejected("D0010", "ALLERGEN_CONFLICT");
  await rejected("D0301", "RESTAURANT_CLOSED");
  await api.patch("/api/profile", { diet: "jain", allergens: [] }).expect(200);
  await rejected("D0001", "DIET_CONFLICT");
  await api.post("/api/cart/items", { dishId: "D0005", quantity: 1 }).expect(200);
  await api.remove("/api/cart/items/D0005").expect(200);
  await api.patch("/api/profile", { diet: "eggetarian", allergens: [] }).expect(200);
  await rejected("D0002", "DIET_CONFLICT");
  await api.post("/api/cart/items", { dishId: "D0159", quantity: 1 }).expect(200);
  await api.remove("/api/cart/items/D0159").expect(200);
  await api.patch("/api/profile", { allergens: ["eggs"] }).expect(200);
  await rejected("D0159", "ALLERGEN_CONFLICT");
  await api.patch("/api/profile", { allergens: ["sesame"] }).expect(200);
  await rejected("D0005", "ALLERGEN_DATA_UNAVAILABLE");
});

test("guards cart pricing, enforces the budget, and lets users decrease or remove items", async () => {
  const first = await signup({ budgetPaise: 70_000 });
  const second = await signup();
  const api = auth(first.token);
  await api.post("/api/cart/items", { dishId: "D0001", quantity: 1, pricePaise: 1 }).expect(400);
  const initial = await api.post("/api/cart/items", { dishId: "D0001", quantity: 1 }).expect(200);
  expect(initial.body).toMatchObject({ totalPaise: 34_300, version: 1 });
  const edit = await api.patch("/api/cart/items/D0001", { quantity: 2 }).expect(200);
  expect(edit.body).toMatchObject({ totalPaise: 68_600, version: 2 });
  const isolated = await auth(second.token).get("/api/cart").expect(200);
  expect(isolated.body.items).toEqual([]);
  await auth(second.token).patch("/api/cart/items/D0001", { quantity: 3 }).expect(404);
  const above = await api.post("/api/cart/items", { dishId: "D0001", quantity: 1 }).expect(409);
  expect(above.body.error.code).toBe("BUDGET_EXCEEDED");
  const mixed = await api.post("/api/cart/items", { dishId: "D0159", quantity: 1 }).expect(409);
  expect(mixed.body.error.code).toBe("MIXED_RESTAURANTS");
  await api.patch("/api/profile", { budgetPaise: 1 }).expect(200);
  const decrease = await api.patch("/api/cart/items/D0001", { quantity: 1 }).expect(200);
  expect(decrease.body.checkoutIssue.code).toBe("BUDGET_EXCEEDED");
  const empty = await api.remove("/api/cart/items/D0001").expect(200);
  expect(empty.body).toMatchObject({ items: [], totalPaise: 0 });
});

test("confirms server totals, isolates orders, and persists progression across clients", async () => {
  const first = await signup({ address: "Example delivery address" });
  const second = await signup();
  const api = auth(first.token);
  await api.post("/api/orders", {}).expect(400);
  await api.post("/api/cart/items", { dishId: "D0001", quantity: 2 }).expect(200);
  const quote = await preview(api);
  await auth(second.token).post("/api/orders", { confirmationId: quote.confirmationId }).expect(409);
  const created = await api.post("/api/orders", { confirmationId: quote.confirmationId }).expect(201);
  expect(created.body).toMatchObject({ status: "PLACED", totalPaise: 68_600, deliveryAddress: "Example delivery address" });
  expect(created.body).not.toHaveProperty("confirmationIdHash");
  const path = `/api/orders/${created.body.id}`;
  await auth(second.token).get(path).expect(404);
  await auth(second.token).post(`${path}/cancel`).expect(404);
  const otherHistory = await auth(second.token).get("/api/orders").expect(200);
  expect(otherHistory.body.total).toBe(0);
  const emptied = await api.get("/api/cart").expect(200);
  expect(emptied.body.items).toEqual([]);
  await api.post("/api/orders", { confirmationId: quote.confirmationId }).expect(409);
  now = baseTime + 30_000;
  await services.orders.tick();
  expect((await db.order.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe("ACCEPTED");
  now = baseTime + 90_000;
  expect((await api.get(path).expect(200)).body.status).toBe("PREPARING");
  now = baseTime + Math.floor(created.body.etaMinutes * 60_000 * 0.6);
  expect((await api.get(path).expect(200)).body.status).toBe("OUT_FOR_DELIVERY");
  now = baseTime + created.body.etaMinutes * 60_000;
  const reopened = createDatabase(connectionString);
  try {
    const restarted = createApp({ db: reopened, jwtSecret, frontendOrigin, clock: () => new Date(now) });
    const tracked = await request(restarted.app).get(path).auth(first.token, { type: "bearer" }).expect(200);
    expect(tracked.body.status).toBe("DELIVERED");
  } finally {
    await reopened.$disconnect();
  }
  const history = await api.get("/api/orders").expect(200);
  expect(history.body.items).toEqual([expect.objectContaining({ id: created.body.id, status: "DELIVERED" })]);
});

test("expires confirmations, rejects stale carts and profiles, and rechecks closing time", async () => {
  const { token } = await signup();
  const api = auth(token);
  await api.post("/api/cart/items", { dishId: "D0001", quantity: 1 }).expect(200);
  const expired = await preview(api);
  now += 300_000;
  const expiredResult = await api.post("/api/orders", { confirmationId: expired.confirmationId }).expect(409);
  expect(expiredResult.body.error.code).toBe("CONFIRMATION_EXPIRED");
  const stale = await preview(api);
  await api.patch("/api/cart/items/D0001", { quantity: 2 }).expect(200);
  const staleResult = await api.post("/api/orders", { confirmationId: stale.confirmationId }).expect(409);
  expect(staleResult.body.error.code).toBe("STALE_CONFIRMATION");
  const oldProfile = await preview(api);
  await api.patch("/api/profile", { address: "Edited address" }).expect(200);
  const profileResult = await api.post("/api/orders", { confirmationId: oldProfile.confirmationId }).expect(409);
  expect(profileResult.body.error.code).toBe("STALE_CONFIRMATION");
  const oldPrice = await preview(api);
  await db.dish.update({ where: { id: "D0001" }, data: { pricePaise: { increment: 1 } } });
  try {
    const priceResult = await api.post("/api/orders", { confirmationId: oldPrice.confirmationId }).expect(409);
    expect(priceResult.body.error.code).toBe("STALE_CONFIRMATION");
  } finally {
    await db.dish.update({ where: { id: "D0001" }, data: { pricePaise: { decrement: 1 } } });
  }
  now = new Date("2026-12-21T17:29:00Z").getTime();
  const beforeClosing = await preview(api);
  now += 60_000;
  const closed = await api.post("/api/orders", { confirmationId: beforeClosing.confirmationId }).expect(409);
  expect(closed.body.error.code).toBe("RESTAURANT_CLOSED");
});

test("requires a distinct high-value acknowledgement and prevents concurrent duplicate checkout", async () => {
  const { token, profile } = await signup();
  const api = auth(token);
  await api.post("/api/cart/items", { dishId: "D0001", quantity: 6 }).expect(200);
  const quote = await preview(api);
  expect(quote).toMatchObject({ requiresAdditionalConfirmation: true, totalPaise: 205_800 });
  const needsAgain = await api.post("/api/orders", { confirmationId: quote.confirmationId }).expect(409);
  expect(needsAgain.body.error.code).toBe("ADDITIONAL_CONFIRMATION_REQUIRED");
  await api.post("/api/cart/confirm-high-value", { confirmationId: quote.confirmationId, acknowledgeHighValue: false }).expect(400);
  const ack = await api.post("/api/cart/confirm-high-value", { confirmationId: quote.confirmationId, acknowledgeHighValue: true }).expect(200);
  const payload = { confirmationId: quote.confirmationId, additionalConfirmationId: ack.body.additionalConfirmationId };
  const responses = await Promise.all([api.post("/api/orders", payload), api.post("/api/orders", payload)]);
  expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  expect(await db.order.count({ where: { userId: profile.id } })).toBe(1);
});

test("preserves simultaneous cart additions and invalidates other previews after checkout", async () => {
  const { token, profile } = await signup();
  const api = auth(token);
  const added = await Promise.all([
    api.post("/api/cart/items", { dishId: "D0001", quantity: 1 }),
    api.post("/api/cart/items", { dishId: "D0001", quantity: 1 }),
  ]);
  expect(added.map(({ status }) => status)).toEqual([200, 200]);
  expect((await api.get("/api/cart").expect(200)).body.items).toMatchObject([{ dishId: "D0001", quantity: 2 }]);
  const first = await preview(api);
  const second = await preview(api);
  const attempts = await Promise.all([first, second].map(({ confirmationId }) => api.post("/api/orders", { confirmationId })));
  expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await db.order.count({ where: { userId: profile.id } })).toBe(1);
});

test("cancels before preparation, rejects late cancellation, and leaves cancelled orders terminal", async () => {
  const { token } = await signup();
  const api = auth(token);
  async function createOrder() {
    await api.post("/api/cart/items", { dishId: "D0001", quantity: 1 }).expect(200);
    const quote = await preview(api);
    return (await api.post("/api/orders", { confirmationId: quote.confirmationId }).expect(201)).body;
  }
  const first = await createOrder();
  now += 60_000;
  const path = `/api/orders/${first.id}`;
  expect((await api.post(`${path}/cancel`).expect(200)).body.status).toBe("CANCELLED");
  expect((await api.post(`${path}/cancel`).expect(200)).body.status).toBe("CANCELLED");
  const later = await createOrder();
  now += 90_000;
  const forbidden = await api.post(`/api/orders/${later.id}/cancel`).expect(409);
  expect(forbidden.body.error.code).toBe("CANCELLATION_WINDOW_CLOSED");
  now += 60 * 60_000;
  await services.orders.tick();
  expect((await api.get(path).expect(200)).body.status).toBe("CANCELLED");
});

test("redacts malformed requests and rate-limits repeated login attempts", async () => {
  const api = request(services.app);
  const malformed = await api.post("/api/auth/login").set("Content-Type", "application/json").send('{"password":"do-not-echo"').expect(400);
  expect(malformed.body.error.code).toBe("INVALID_JSON");
  expect(malformed.text).not.toContain("do-not-echo");
  await api.post("/api/auth/login").send({ email: "nobody@example.test", password: "X".repeat(17_000) }).expect(413);
  for (let attempt = 0; attempt < 10; attempt += 1) await api.post("/api/auth/login").send({}).expect(400);
  await api.post("/api/auth/login").send({}).expect(429);
});
