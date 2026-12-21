import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { importCatalog } from "./catalog-import.ts";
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
    await importCatalog(db, { restaurants, dishes });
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
