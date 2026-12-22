import { randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../test-database.ts";

let fixture: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>["app"];

beforeAll(async () => {
  fixture = await createTestDatabase(["R001"]);
  app = createApp({ db: fixture.db, jwtSecret: randomBytes(32).toString("hex"), frontendOrigin: "http://localhost:3000" }).app;
}, 60_000);

afterAll(async () => {
  await fixture?.close();
});

test("creates and lists conversations only for their owner", async () => {
  const profile = { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 };
  const one = await request(app).post("/api/eval/token").send(profile).expect(200);
  const two = await request(app).post("/api/eval/token").send(profile).expect(200);
  const first = await request(app).post("/api/genie/conversations").auth(one.body.token, { type: "bearer" }).send({}).expect(201);
  const own = await request(app).get("/api/genie/conversations").auth(one.body.token, { type: "bearer" }).expect(200);
  expect(own.body.items.map((item: { id: string }) => item.id)).toContain(first.body.id);
  const other = await request(app).get("/api/genie/conversations").auth(two.body.token, { type: "bearer" }).expect(200);
  expect(other.body.items).toEqual([]);
  await request(app).get(`/api/genie/conversations/${first.body.id}`).auth(two.body.token, { type: "bearer" }).expect(404);
  const detail = await request(app).get(`/api/genie/conversations/${first.body.id}`).auth(one.body.token, { type: "bearer" }).expect(200);
  expect(detail.body.messages).toEqual([]);
  await request(app).get("/api/genie/conversations").expect(401);
});
