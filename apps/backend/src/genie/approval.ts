import { randomUUID } from "node:crypto";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import express from "express";
import type { Response } from "express";
import { z } from "zod";
import type { createAccounts } from "../accounts.ts";
import type { createCheckout } from "../checkout.ts";
import { confirmationIdSchema, emptyBodySchema, paiseSchema, userIdSchema } from "../contracts.ts";
import { ApiError, parse } from "../errors.ts";
import type { Database } from "../db.ts";
import { connectTwiggyMcp } from "../mcp/client.ts";
import { toolContracts, toolErrorSchema } from "../mcp/contracts.ts";
import { bindingSchema, type GenieScope } from "./scope.ts";

const displayedSummary = {
  approvalChallenge: confirmationIdSchema,
  version: z.number().int().nonnegative(),
  totalPaise: paiseSchema,
};
const approvalInput = z.discriminatedUnion("decision", [
  z.strictObject({ ...displayedSummary, decision: z.literal("approve") }),
  z.strictObject({
    ...displayedSummary,
    decision: z.literal("approve_high_value"),
    additionalApprovalChallenge: confirmationIdSchema,
  }),
]);
const placementInput = z.strictObject({ approvalChallenge: confirmationIdSchema });

export function genieApprovalRouter(options: {
  actor: (response: Response) => string;
  frontendOrigin: string;
  endpoint?: () => string;
  accounts: ReturnType<typeof createAccounts>;
  checkout: ReturnType<typeof createCheckout>;
  db: Database;
}) {
  const { actor, frontendOrigin, endpoint, accounts, checkout, db } = options;
  const router = express.Router();
  const path = "/conversations/:conversationId/checkout";

  async function throughMcp<T>(
    userId: string,
    scope: GenieScope,
    run: (client: Awaited<ReturnType<typeof connectTwiggyMcp>>) => Promise<T>,
  ) {
    if (!endpoint) throw new ApiError(503, "GENIE_UNAVAILABLE", "Genie checkout is unavailable.");
    try {
      const client = await connectTwiggyMcp(endpoint(), accounts.issueGenieToken(userId, scope));
      try {
        return await run(client);
      } finally {
        await client.close().catch(() => console.error("Genie MCP connection cleanup failed."));
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(502, "GENIE_MCP_UNAVAILABLE", "The Genie MCP request could not be completed. Check your cart or order history.");
    }
  }

  async function toolCall<T>(
    client: Awaited<ReturnType<typeof connectTwiggyMcp>>,
    name: "preview_order" | "place_order",
    args: Record<string, unknown>,
    output: z.ZodType<T>,
  ): Promise<T> {
    const result = await client.callTool({ name, arguments: args }, CallToolResultSchema, { timeout: 10_000 });
    if (result.isError) {
      const { error } = toolErrorSchema.parse(result.structuredContent);
      throw new ApiError(error.code === "INTERNAL_ERROR" ? 502 : 409, error.code, error.message);
    }
    return output.parse(result.structuredContent);
  }

  router.use((request, _response, next) => {
    if (request.get("Origin") !== frontendOrigin) {
      throw new ApiError(403, "APPROVAL_ORIGIN_REQUIRED", "Use the configured Twiggy browser app for Genie checkout.");
    }
    next();
  });

  async function previewForUser(userId: string, conversationId: string) {
    const approvalId = randomUUID();
    const quote = await throughMcp(userId, { conversationId, approvalId, purpose: "preview" },
      (client) => toolCall(client, "preview_order", {}, toolContracts.preview_order.output));
    if (quote.additionalConfirmationId) throw new ApiError(502, "GENIE_MCP_UNAVAILABLE", "The preview was unavailable.");
    const { confirmationId, ...summary } = quote;
    return { approvalId, conversationId, approvalChallenge: confirmationId, summary };
  }

  router.post(`${path}/preview`, async (request, response) => {
    parse(emptyBodySchema, request.body);
    const conversationId = parse(userIdSchema, request.params.conversationId);
    response.status(201).json(await previewForUser(actor(response), conversationId));
  });

  router.post(`${path}/:approvalId/approve`, async (request, response) => {
    const binding = parse(bindingSchema, request.params);
    const input = parse(approvalInput, request.body);
    const { approvalChallenge, version, totalPaise, decision } = input;
    response.json(await checkout.recordGenieApproval(actor(response), binding, {
      confirmationId: approvalChallenge, version, totalPaise,
      additionalApprovalChallenge: decision === "approve_high_value" ? input.additionalApprovalChallenge : undefined,
    }, decision));
  });

  router.post(`${path}/:approvalId/place`, async (request, response) => {
    const binding = parse(bindingSchema, request.params);
    const { approvalChallenge: confirmationId } = parse(placementInput, request.body);
    const userId = actor(response);
    const { highValue } = await checkout.authorizeGeniePlacement(userId, confirmationId, binding);
    const placed = await throughMcp(userId, { ...binding, purpose: "checkout" }, async (client) => {
      const args: Record<string, string> = { confirmationId };
      if (highValue) {
        const ack = await toolCall(client, "preview_order", { confirmationId, acknowledgeHighValue: true },
          toolContracts.preview_order.output);
        if (!ack.additionalConfirmationId) throw new Error("Missing MCP high-value confirmation");
        args.additionalConfirmationId = ack.additionalConfirmationId;
      }
      return toolCall(client, "place_order", args, toolContracts.place_order.output);
    });
    await db.conversation.update({
      where: { id: binding.conversationId, userId },
      data: { messages: { create: {
        role: "assistant", content: `Order ${placed.orderId} placed.`, metadata: { orderId: placed.orderId },
      } } },
    }).catch(() => {});
    response.status(201).json(placed);
  });
  router.post(`${path}/:approvalId/dismiss`, async (request, response) => {
    parse(emptyBodySchema, request.body);
    const binding = parse(bindingSchema, request.params);
    await db.genieApproval.updateMany({
      where: { id: binding.approvalId, conversationId: binding.conversationId, supersededAt: null,
        confirmation: { userId: actor(response), consumedAt: null } },
      data: { supersededAt: new Date() },
    });
    response.status(204).end();
  });
  return { router, previewForUser };
}
