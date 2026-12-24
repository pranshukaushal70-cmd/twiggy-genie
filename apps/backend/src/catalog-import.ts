import type { readDataset } from "./dataset.ts";
import type { Database } from "./db.ts";

export const RESTAURANT_BATCH_SIZE = 250;
export const DISH_BATCH_SIZE = 500;

export async function importCatalog(db: Database, catalog: Pick<Awaited<ReturnType<typeof readDataset>>, "restaurants" | "dishes">) {
  const restaurants = catalog.restaurants.map(({ id, lat, lng, open_hours, is_open, price_band, ...fields }) => ({
    id, ...fields, latitude: lat, longitude: lng, openHours: open_hours, isOpen: is_open, priceBand: price_band,
  }));
  const dishes = catalog.dishes.map(({ id, restaurant_id, veg_type, jain_friendly, spice_level, price, prep_minutes, ...fields }) => ({
    id, ...fields, restaurantId: restaurant_id, vegType: veg_type, jainFriendly: jain_friendly,
    spiceLevel: spice_level, pricePaise: price * 100, prepMinutes: prep_minutes,
  }));
  // Parents must exist before dishes. Bounded idempotent batches avoid thousands of
  // sequential network round trips and let a rerun safely finish a partial import.
  // Existing IDs are intentionally preserved; the verification step must compare
  // every imported field so a conflicting existing row cannot be mistaken for success.
  for (let offset = 0; offset < restaurants.length; offset += RESTAURANT_BATCH_SIZE) {
    await db.restaurant.createMany({ data: restaurants.slice(offset, offset + RESTAURANT_BATCH_SIZE), skipDuplicates: true });
    console.info(`Imported restaurant batch ${Math.min(offset + RESTAURANT_BATCH_SIZE, restaurants.length)}/${restaurants.length}`);
  }
  for (let offset = 0; offset < dishes.length; offset += DISH_BATCH_SIZE) {
    await db.dish.createMany({ data: dishes.slice(offset, offset + DISH_BATCH_SIZE), skipDuplicates: true });
    console.info(`Imported dish batch ${Math.min(offset + DISH_BATCH_SIZE, dishes.length)}/${dishes.length}`);
  }
}
