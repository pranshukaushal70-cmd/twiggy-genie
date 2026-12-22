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
  GENIE_PROVIDER: z.enum(["gemini"]).default("gemini"),
  GENIE_MODEL: z.string().trim().min(1).max(100).default("gemini-3.5-flash-lite"),
  GENIE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  GENIE_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(2),
  GENIE_MAX_ITERATIONS: z.coerce.number().int().min(1).max(12).default(6),
  GENIE_MAX_TOOL_CALLS: z.coerce.number().int().min(1).max(24).default(12),
  GENIE_MAX_CONCURRENT_TURNS: z.coerce.number().int().min(1).max(16).default(8),
  GENIE_CONTEXT_MESSAGES: z.coerce.number().int().min(2).max(24).default(12),
  GENIE_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(4096).default(1024),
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
