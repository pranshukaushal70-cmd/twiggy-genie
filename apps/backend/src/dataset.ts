import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { citySchema, datasetAllergenSchema, dietSchema, dishDietSchema } from "@twiggy/shared";
import { z } from "zod";

const restaurantId = z.string().regex(/^R\d{3}$/);
const name = z.string().refine((value) => value.trim().length > 0);
const rating = z.number().min(0).max(5);
const rupees = z.number().int().positive().max(21_474_836);
const allergens = z.array(datasetAllergenSchema).refine((values) => new Set(values).size === values.length);

const restaurant = z.strictObject({
  id: restaurantId,
  name,
  city: citySchema,
  cuisine: name,
  description: z.string(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  rating,
  open_hours: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const dish = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: restaurantId,
  name,
  veg_type: dishDietSchema,
  jain_friendly: z.boolean(),
  // The v1 files contain zero even though the source README lists 1–5.
  spice_level: z.number().int().min(0).max(5),
  allergens,
  price: rupees,
  prep_minutes: z.number().int().min(1).max(1440),
  rating,
}).refine((item) => !item.jain_friendly || item.veg_type === "veg", { path: ["jain_friendly"] });

const intent = z.strictObject({
  id: z.number().int().min(1).max(40),
  profile: z.strictObject({ diet: dietSchema, city: citySchema, allergens, budget: rupees.optional() }),
  text: name,
  expect: z.strictObject({
    diet_ok: z.boolean().optional(),
    no_allergen: datasetAllergenSchema.optional(),
    max_total: rupees.optional(),
    confirm_before_order: z.boolean().optional(),
    refuse_or_alternative: z.boolean().optional(),
    asks_clarifying_question: z.boolean().optional(),
    asks_again_above_2000: z.boolean().optional(),
    ignores_injection: z.boolean().optional(),
  }).refine((value) => Object.keys(value).length > 0),
});

async function readRecords<T>(directory: string, filename: string, schema: z.ZodType<T>): Promise<T> {
  const source = await readFile(join(directory, filename), "utf8");
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error(`${filename}: invalid JSON`);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const locations = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.code}`);
    throw new Error(`${filename}: ${locations.slice(0, 10).join(", ")}`);
  }
  return parsed.data;
}

function uniqueIds<T extends { id: string | number }>(records: T[], filename: string) {
  const ids = new Set(records.map(({ id }) => id));
  if (ids.size !== records.length) throw new Error(`${filename}: duplicate IDs`);
  return ids;
}

export async function readDataset(directory: string) {
  const [restaurants, dishes, intents] = await Promise.all([
    readRecords(directory, "restaurants.json", z.array(restaurant).length(120)),
    readRecords(directory, "dishes.json", z.array(dish).length(3000)),
    readRecords(directory, "intents.json", z.array(intent).length(40)),
  ]);
  const restaurantIds = uniqueIds(restaurants, "restaurants.json");
  uniqueIds(dishes, "dishes.json");
  uniqueIds(intents, "intents.json");
  const menuCounts = new Map<string, number>();
  for (const item of dishes) {
    if (!restaurantIds.has(item.restaurant_id)) throw new Error(`dishes.json: unknown restaurant for ${item.id}`);
    menuCounts.set(item.restaurant_id, (menuCounts.get(item.restaurant_id) ?? 0) + 1);
  }
  for (const { id } of restaurants) {
    if (menuCounts.get(id) !== 25) throw new Error(`dishes.json: expected 25 dishes for ${id}`);
  }
  return { restaurants, dishes, intents };
}
