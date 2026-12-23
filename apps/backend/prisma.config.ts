import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: "../../.env", quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Neon transaction-pool connections serve the running API. Schema changes
  // use the direct TLS endpoint because migration locks need session semantics.
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL },
});
