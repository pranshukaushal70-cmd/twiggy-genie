import { createApp } from "./app.ts";
import { createDatabase } from "./db.ts";
import { readEnv } from "./env.ts";
import { createGeminiProvider } from "./genie/provider.ts";

const env = readEnv();
const db = createDatabase(env.DATABASE_URL);
const { app, orders } = createApp({
  db, jwtSecret: env.JWT_SECRET, frontendOrigin: env.FRONTEND_ORIGIN, mcpAllowedOrigins: env.MCP_ALLOWED_ORIGINS,
  genieMcpEndpoint: () => `http://${env.HOST.includes(":") ? "[::1]" : "127.0.0.1"}:${env.PORT}/mcp`,
  genieProvider: createGeminiProvider(env),
  genieLimits: { iterations: env.GENIE_MAX_ITERATIONS, maxCalls: env.GENIE_MAX_TOOL_CALLS, timeoutMs: env.GENIE_TIMEOUT_MS,
    concurrency: env.GENIE_MAX_CONCURRENT_TURNS, contextMessages: env.GENIE_CONTEXT_MESSAGES },
});
const server = app.listen(env.PORT, env.HOST, () => console.info(`Twiggy API listening on ${env.HOST}:${env.PORT}`));

let runningTick: Promise<void> | undefined;
// Production order reads advance persisted state on demand, so an idle service
// does not keep a sleeping PostgreSQL compute active.
const timer = env.NODE_ENV === "production" ? undefined : setInterval(() => {
  runningTick ??= orders.tick().catch(() => {
    console.error("Order status simulation failed. It will retry on the next interval.");
  }).finally(() => {
    runningTick = undefined;
  });
}, 5000);
timer?.unref();

function close() {
  clearInterval(timer);
  const deadline = setTimeout(() => server.closeAllConnections(), 10000);
  deadline.unref();
  server.close(async (error) => {
    clearTimeout(deadline);
    try {
      await runningTick;
      await db.$disconnect();
      if (error) process.exitCode = 1;
    } catch {
      process.exitCode = 1;
    }
  });
}

process.once("SIGINT", close);
process.once("SIGTERM", close);
