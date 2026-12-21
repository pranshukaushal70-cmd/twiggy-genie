import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readDataset } from "./dataset.ts";
import { createDatabase } from "./db.ts";
import { readEnv } from "./env.ts";

async function main() {
  const args = process.argv.slice(2);
  const validateOnly = args[0] === "--validate";
  const path = args[validateOnly ? 1 : 0];
  const defaultDirectory = fileURLToPath(new URL("../../../data/twiggy_genie_v1/", import.meta.url));
  const { restaurants, dishes, intents } = await readDataset(path ? resolve(path) : defaultDirectory);
  console.info(`Validated ${restaurants.length} restaurants, ${dishes.length} dishes and ${intents.length} intents.`);
  if (validateOnly) return;

  const db = createDatabase(readEnv().DATABASE_URL);
  try {
    await db.$transaction(async (tx) => {
      // A transaction-scoped lock keeps two imports from updating the catalog at the same time.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7212026)`;
      for (const record of restaurants) {
        const { id, lat, lng, open_hours, is_open, price_band, ...fields } = record;
        const data = { ...fields, latitude: lat, longitude: lng, openHours: open_hours, isOpen: is_open, priceBand: price_band };
        await tx.restaurant.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
      for (const record of dishes) {
        const { id, restaurant_id, veg_type, jain_friendly, spice_level, price, prep_minutes, ...fields } = record;
        const data = {
          ...fields,
          restaurantId: restaurant_id,
          vegType: veg_type,
          jainFriendly: jain_friendly,
          spiceLevel: spice_level,
          pricePaise: price * 100,
          prepMinutes: prep_minutes,
        };
        await tx.dish.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
    }, { timeout: 120_000 });
    console.info(`Imported ${restaurants.length} restaurants and ${dishes.length} dishes.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof Error && (error.message.startsWith("Invalid backend environment fields") ||
    /^(restaurants|dishes|intents)\.json:/.test(error.message))) {
    console.error(error.message);
  } else {
    console.error("Dataset operation failed. Check the extracted file locations, PostgreSQL availability and migration status.");
  }
  process.exitCode = 1;
});
