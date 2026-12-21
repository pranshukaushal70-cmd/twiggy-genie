import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { z } from "zod";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  JWT_SECRET: z.string().min(32),
  FRONTEND_ORIGIN: z.url({ protocol: /^https?$/ }).refine((value) => new URL(value).origin === value),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
});

export function readEnv(input: NodeJS.ProcessEnv = process.env) {
  const parsed = schema.safeParse({
    ...input,
    GEMINI_API_KEY: input.GEMINI_API_KEY || undefined,
    GROQ_API_KEY: input.GROQ_API_KEY || undefined,
  });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid backend environment fields: ${fields.join(", ")}`);
  }
  return parsed.data;
}
