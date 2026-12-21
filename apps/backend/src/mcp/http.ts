import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import cors from "cors";
import express from "express";
import type { ErrorRequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { ApiError } from "../errors.ts";
import type { McpIdentity } from "../genie/scope.ts";
import { validateJsonBody } from "../json-policy.ts";
import { createMcpServer, type McpServices } from "./tools.ts";

function rpcError(response: Response, status: number, code: number, message: string, category: string) {
  return response.status(status).json({ jsonrpc: "2.0", id: null, error: { code, message, data: { code: category } } });
}

const handleMcpError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.destroyed) return;
  if (response.headersSent) return next(new Error("MCP response interrupted."));
  if (error instanceof ApiError) {
    if (error.status === 401) response.setHeader("WWW-Authenticate", "Bearer");
    return rpcError(response, error.status, error.status === 401 ? -32001 : ErrorCode.InvalidRequest, error.message, error.code);
  }
  const type = typeof error === "object" && error !== null && "type" in error ? error.type : undefined;
  if (type === "entity.parse.failed") return rpcError(response, 400, ErrorCode.ParseError, "Send valid JSON.", "INVALID_JSON");
  if (type === "entity.too.large") return rpcError(response, 413, ErrorCode.InvalidRequest, "The request body is too large.", "PAYLOAD_TOO_LARGE");
  if (type === "encoding.unsupported" || type === "charset.unsupported") {
    return rpcError(response, 415, ErrorCode.InvalidRequest, "Send uncompressed UTF-8 JSON.", "UNSUPPORTED_ENCODING");
  }
  console.error("Unexpected MCP transport failure.");
  return rpcError(response, 500, ErrorCode.InternalError, "The MCP request could not be completed.", "INTERNAL_ERROR");
};

export function mcpRouter(
  authenticate: (header: string | undefined) => McpIdentity,
  services: McpServices,
  allowedOrigins: readonly string[],
) {
  const router = express.Router();
  const origins = new Set(allowedOrigins);
  router.use((request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    const origin = request.get("Origin");
    if (origin !== undefined && !origins.has(origin)) {
      return rpcError(response, 403, -32001, "This Origin cannot access the MCP endpoint.", "ORIGIN_NOT_ALLOWED");
    }
    next();
  });
  router.use(cors({
    origin: (origin, done) => done(null, origin !== undefined && origins.has(origin)),
    methods: ["POST", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "MCP-Protocol-Version"],
  }));
  router.use(rateLimit({
    windowMs: 60_000, limit: 240, standardHeaders: "draft-8", legacyHeaders: false,
    handler: (_request, response) => rpcError(response, 429, -32000, "Too many MCP requests.", "RATE_LIMITED"),
  }));
  router.use((request, response, next) => {
    response.locals.mcpIdentity = authenticate(request.get("Authorization"));
    next();
  });
  router.use(rateLimit({
    windowMs: 60_000, limit: 90, standardHeaders: "draft-8", legacyHeaders: false,
    keyGenerator: (_request, response) => (response.locals.mcpIdentity as McpIdentity).userId,
    handler: (_request, response) => rpcError(response, 429, -32000, "Too many MCP requests for this user.", "RATE_LIMITED"),
  }));

  router.post("/", express.json({ limit: "16kb", inflate: false, strict: false }), validateJsonBody, async (request, response) => {
    if (!request.is("application/json")) {
      return rpcError(response, 415, ErrorCode.InvalidRequest, "Send Content-Type: application/json.", "UNSUPPORTED_CONTENT_TYPE");
    }
    if (request.get("Mcp-Session-Id") !== undefined || Array.isArray(request.body)) {
      return rpcError(response, 400, ErrorCode.InvalidRequest, "This endpoint accepts one message per request and does not use session IDs.", "INVALID_REQUEST");
    }
    const server = createMcpServer(response.locals.mcpIdentity as McpIdentity, services);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    // Closing the SDK connection aborts its outstanding handler on disconnect.
    response.once("close", () => void server.close().catch(() => console.error("MCP transport cleanup failed.")));
    await server.connect(transport);
    await transport.handleRequest(request, response, request.body ?? null);
  });
  router.all("/", (_request, response) => {
    response.setHeader("Allow", "POST, OPTIONS");
    return rpcError(response, 405, -32000, "This stateless endpoint uses HTTP POST.", "METHOD_NOT_ALLOWED");
  });
  router.use(handleMcpError);
  return router;
}
