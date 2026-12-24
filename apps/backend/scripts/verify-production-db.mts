import { config } from "dotenv";
import { Client } from "pg";
import { readDataset } from "../src/dataset.ts";
import { assertNeonConnection, fieldDifferences } from "./production-db-check.ts";

config({ path: ".env.production.local", override: true, quiet: true });
const directUrl = assertNeonConnection(process.env.DIRECT_URL);

const client = new Client({ connectionString: directUrl, connectionTimeoutMillis: 12_000, query_timeout: 30_000 });
try {
  await client.connect();
  const identity = await client.query("select current_database() as database, current_schema() as schema");
  const restaurants = await client.query('select count(*)::int as count from "Restaurant"');
  const dishes = await client.query('select count(*)::int as count from "Dish"');
  const orphanDishes = await client.query('select count(*)::int as count from "Dish" d left join "Restaurant" r on r.id = d."restaurantId" where r.id is null');
  const duplicateIds = await client.query('select (select count(*) - count(distinct id) from "Restaurant") + (select count(*) - count(distinct id) from "Dish") as count');
  const migrations = await client.query('select migration_name, finished_at, rolled_back_at from "_prisma_migrations" order by migration_name');
  const source = await readDataset("data/twiggy_genie_v1");
  const dbRestaurants = await client.query('select * from "Restaurant" order by id');
  const dbDishes = await client.query('select * from "Dish" order by id');
  const mismatches: string[] = [];
  for (const s of source.restaurants) {
    const d = dbRestaurants.rows.find((r) => r.id === s.id);
    if (!d) { mismatches.push(`restaurant ${s.id}: missing`); continue; }
    const pairs: Array<[string, unknown, unknown]> = [["name",s.name,d.name],["city",s.city,d.city],["cuisine",s.cuisine,d.cuisine],["description",s.description,d.description],["latitude",s.lat,d.latitude],["longitude",s.lng,d.longitude],["rating",s.rating,d.rating],["openHours",s.open_hours,d.openHours],["isOpen",s.is_open,d.isOpen],["priceBand",s.price_band,d.priceBand]];
    mismatches.push(...fieldDifferences(`restaurant ${s.id}`, pairs));
  }
  for (const s of source.dishes) {
    const d = dbDishes.rows.find((r) => r.id === s.id);
    if (!d) { mismatches.push(`dish ${s.id}: missing`); continue; }
    const pairs: Array<[string, unknown, unknown]> = [["restaurantId",s.restaurant_id,d.restaurantId],["name",s.name,d.name],["vegType",s.veg_type,d.vegType],["jainFriendly",s.jain_friendly,d.jainFriendly],["spiceLevel",s.spice_level,d.spiceLevel],["pricePaise",s.price*100,d.pricePaise],["prepMinutes",s.prep_minutes,d.prepMinutes],["rating",s.rating,d.rating],["allergens",JSON.stringify([...s.allergens].sort()),JSON.stringify([...(d.allergens as string[])].sort())]];
    mismatches.push(...fieldDifferences(`dish ${s.id}`, pairs));
  }
  const result = { target: "Neon", ...identity.rows[0], restaurants: restaurants.rows[0].count, dishes: dishes.rows[0].count, sourceIntents: source.intents.length, orphanDishes: orphanDishes.rows[0].count, duplicateIds: Number(duplicateIds.rows[0].count), fieldMismatches: mismatches.length, mismatchSamples: mismatches.slice(0, 20), migrations: migrations.rows.map((m) => ({ name: m.migration_name, applied: Boolean(m.finished_at) && !m.rolled_back_at })) };
  console.log(JSON.stringify(result, null, 2));
  if (result.restaurants !== 120 || result.dishes !== 3000 || result.sourceIntents !== 40 || result.orphanDishes !== 0 || result.duplicateIds !== 0 || mismatches.length) process.exitCode = 1;
} finally { await client.end().catch(() => undefined); }
