import cors from "cors";
import express from "express";
import helmet from "helmet";
import { readEnv } from "./env.ts";

const env = readEnv();
const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.FRONTEND_ORIGIN }));
app.get("/health", (_request, response) => response.json({ status: "ok" }));
app.listen(env.PORT, () => console.info(`Twiggy API listening on port ${env.PORT}`));
