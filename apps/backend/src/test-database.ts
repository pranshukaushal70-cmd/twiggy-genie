import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { importCatalog } from "./catalog-import.ts";
import { readDataset } from "./dataset.ts";
import { createDatabase } from "./db.ts";
import { readEnv } from "./env.ts";

export async function createTestDatabase(restaurantIds: string[]) {
  const url = new URL(process.env.COMMERCE_TEST_DATABASE_URL ?? readEnv().DATABASE_URL);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("Integration tests require a loopback PostgreSQL database.");
  }
  const schema = `twiggy_test_${randomUUID().replaceAll("-", "")}`;
  const admin = createDatabase(url.toString());
  url.searchParams.set("schema", schema);
  const connectionString = url.toString();
  const db = createDatabase(connectionString);
  let created = false;

  async function close() {
    try {
      await db.$disconnect();
      if (created) await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await admin.$disconnect();
    }
  }

  try {
    // Only the fresh schema generated above is created and removed.
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    const cli = fileURLToPath(new URL("../../../node_modules/prisma/build/index.js", import.meta.url));
    const backend = fileURLToPath(new URL("../", import.meta.url));
    execFileSync(process.execPath, [cli, "migrate", "deploy"], {
      cwd: backend, env: { ...process.env, DATABASE_URL: connectionString, DIRECT_URL: connectionString }, stdio: "pipe",
    });
    const dataset = await readDataset(fileURLToPath(new URL("../../../data/twiggy_genie_v1/", import.meta.url)));
    const ids = new Set(restaurantIds);
    await importCatalog(db, {
      restaurants: dataset.restaurants.filter(({ id }) => ids.has(id)),
      dishes: dataset.dishes.filter(({ restaurant_id }) => ids.has(restaurant_id)),
    });
    return { db, connectionString, close };
  } catch (error) {
    await close();
    throw error;
  }
}
