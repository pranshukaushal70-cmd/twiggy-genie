import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "./generated/prisma/client.ts";
import { ApiError } from "./errors.ts";

export function createDatabase(connectionString: string) {
  const schema = new URL(connectionString).searchParams.get("schema") ?? "public";
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5000, max: 5 }, { schema }) });
}

export type Database = ReturnType<typeof createDatabase>;

export async function inTransaction<T>(db: Database, operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await db.$transaction(operation, { isolationLevel: "Serializable" });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2034") throw error;
    }
  }
  throw new ApiError(409, "CONCURRENT_UPDATE", "The account changed at the same time. Try again.");
}
