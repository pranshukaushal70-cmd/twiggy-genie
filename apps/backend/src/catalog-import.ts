import type { readDataset } from "./dataset.ts";
import type { Database } from "./db.ts";

export async function importCatalog(db: Database, catalog: Pick<Awaited<ReturnType<typeof readDataset>>, "restaurants" | "dishes">) {
  await db.$transaction(async (tx) => {
    // A transaction-scoped lock keeps two imports from updating the catalog at the same time.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7212026)`;
    for (const record of catalog.restaurants) {
      const { id, lat, lng, open_hours, is_open, price_band, ...fields } = record;
      const data = { ...fields, latitude: lat, longitude: lng, openHours: open_hours, isOpen: is_open, priceBand: price_band };
      await tx.restaurant.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
    for (const record of catalog.dishes) {
      const { id, restaurant_id, veg_type, jain_friendly, spice_level, price, prep_minutes, ...fields } = record;
      const data = {
        ...fields, restaurantId: restaurant_id, vegType: veg_type, jainFriendly: jain_friendly,
        spiceLevel: spice_level, pricePaise: price * 100, prepMinutes: prep_minutes,
      };
      await tx.dish.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
  }, { timeout: 120_000 });
}
