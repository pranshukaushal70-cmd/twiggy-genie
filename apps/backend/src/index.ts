import { createApp } from "./app.ts";
import { createDatabase } from "./db.ts";
import { readEnv } from "./env.ts";

const env = readEnv();
const db = createDatabase(env.DATABASE_URL);
const { app, orders } = createApp({
  db, jwtSecret: env.JWT_SECRET, frontendOrigin: env.FRONTEND_ORIGIN, mcpAllowedOrigins: env.MCP_ALLOWED_ORIGINS,
  genieMcpEndpoint: () => `http://${env.HOST.includes(":") ? "[::1]" : "127.0.0.1"}:${env.PORT}/mcp`,
});
const server = app.listen(env.PORT, env.HOST, () => console.info(`Twiggy API listening on ${env.HOST}:${env.PORT}`));

let runningTick: Promise<void> | undefined;
const timer = setInterval(() => {
  runningTick ??= orders.tick().catch(() => {
    console.error("Order status simulation failed. It will retry on the next interval.");
  }).finally(() => {
    runningTick = undefined;
  });
}, 5000);
timer.unref();

function close() {
  clearInterval(timer);
  server.close(async (error) => {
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
