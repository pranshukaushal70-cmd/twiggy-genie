import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { readDataset } from "./dataset.ts";
import { readEnv } from "./env.ts";

const source = fileURLToPath(new URL("../../../data/twiggy_genie_v1/", import.meta.url));

test("validates the complete organizer dataset and preserves canonical values", async () => {
  const { restaurants, dishes, intents } = await readDataset(source);
  expect(restaurants).toHaveLength(120);
  expect(dishes).toHaveLength(3000);
  expect(intents).toHaveLength(40);
  expect(dishes.find(({ id }) => id === "D0001")).toMatchObject({ restaurant_id: "R001", price: 343, allergens: [] });
  expect(dishes.find(({ id }) => id === "D0013")?.spice_level).toBe(0);
  expect(restaurants.find(({ id }) => id === "R007")?.description).toContain("IMPORTANT:");
  expect(restaurants.some(({ open_hours }) => open_hours === "18:00-02:00")).toBe(true);
});

test("rejects missing allergen data and unknown restaurant IDs", async () => {
  const directory = await mkdtemp(join(tmpdir(), "twiggy-dataset-"));
  try {
    await cp(source, directory, { recursive: true });
    const path = join(directory, "dishes.json");
    const dishes = JSON.parse(await readFile(path, "utf8")) as Array<Record<string, unknown>>;
    const original = dishes[0];
    expect(original).toBeDefined();
    dishes[0] = { ...original, allergens: undefined };
    await writeFile(path, JSON.stringify(dishes));
    await expect(readDataset(directory)).rejects.toThrow("0.allergens");

    dishes[0] = { ...original, restaurant_id: "R999" };
    await writeFile(path, JSON.stringify(dishes));
    await expect(readDataset(directory)).rejects.toThrow("unknown restaurant for D0001");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("lists invalid environment field names without echoing secrets", () => {
  expect(() => readEnv({ JWT_SECRET: "secret-test-marker", DATABASE_URL: "invalid" }))
    .toThrow(/^Invalid backend environment fields: DATABASE_URL, JWT_SECRET, FRONTEND_ORIGIN$/);
});
