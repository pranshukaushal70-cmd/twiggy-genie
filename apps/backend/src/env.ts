import { fileURLToPath } from "node:url";
import { isIP } from "node:net";
import { config } from "dotenv";
import { z } from "zod";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const origin = z.url({ protocol: /^https?$/ }).refine((value) => URL.parse(value)?.origin === value);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().refine((value) => isIP(value) !== 0).default("127.0.0.1"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  JWT_SECRET: z.string().min(32),
  FRONTEND_ORIGIN: origin,
  MCP_ALLOWED_ORIGINS: z.string().max(2048).optional()
    .transform((value) => value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [])
    .pipe(z.array(origin).max(20)),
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
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid backend environment fields: ${fields.join(", ")}`);
  }
  return parsed.data;
}
