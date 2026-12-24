import { describe, expect, it, vi } from "vitest";
import { importCatalog } from "./catalog-import.ts";
import { readDataset } from "./dataset.ts";
import type { Database } from "./db.ts";

describe("batched catalog import", () => {
  it("preserves every source ID and field mapping in bounded, duplicate-safe parent-first batches", async () => {
    const source = await readDataset("data/twiggy_genie_v1");
    const events: Array<{ kind: string; rows: Array<Record<string, unknown>>; skipDuplicates: boolean }> = [];
    const db = {
      restaurant: { createMany: vi.fn(async (args: { data: Array<Record<string, unknown>>; skipDuplicates: boolean }) => { events.push({ kind: "restaurant", rows: args.data, skipDuplicates: args.skipDuplicates }); }) },
      dish: { createMany: vi.fn(async (args: { data: Array<Record<string, unknown>>; skipDuplicates: boolean }) => { events.push({ kind: "dish", rows: args.data, skipDuplicates: args.skipDuplicates }); }) },
    } as unknown as Database;
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    try { await importCatalog(db, source); } finally { log.mockRestore(); }
    expect(events.map((event) => [event.kind, event.rows.length])).toEqual([
      ["restaurant", 120], ["dish", 500], ["dish", 500], ["dish", 500],
      ["dish", 500], ["dish", 500], ["dish", 500],
    ]);
    expect(events.every((event) => event.skipDuplicates)).toBe(true);
    const restaurants = events.filter((event) => event.kind === "restaurant").flatMap((event) => event.rows);
    const dishes = events.filter((event) => event.kind === "dish").flatMap((event) => event.rows);
    expect(restaurants.map((item) => item.id)).toEqual(source.restaurants.map((item) => item.id));
    expect(dishes.map((item) => item.id)).toEqual(source.dishes.map((item) => item.id));
    expect(restaurants[0]).toMatchObject({ id: source.restaurants[0]?.id, latitude: source.restaurants[0]?.lat, openHours: source.restaurants[0]?.open_hours });
    expect(dishes[0]).toMatchObject({ id: source.dishes[0]?.id, restaurantId: source.dishes[0]?.restaurant_id, pricePaise: source.dishes[0]!.price * 100, allergens: source.dishes[0]?.allergens });
  });
});
