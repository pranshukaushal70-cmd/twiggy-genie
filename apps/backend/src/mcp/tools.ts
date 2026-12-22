import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { createCart } from "../cart.ts";
import type { createCatalog } from "../catalog.ts";
import type { createCheckout } from "../checkout.ts";
import { ApiError, parse } from "../errors.ts";
import { agentTools, type McpIdentity } from "../genie/scope.ts";
import type { createOrders, orderView } from "../orders.ts";
import { toolContracts, toolErrorSchema, type ToolName } from "./contracts.ts";

export type McpServices = {
  catalog: ReturnType<typeof createCatalog>;
  cart: ReturnType<typeof createCart>;
  checkout: ReturnType<typeof createCheckout>;
  orders: ReturnType<typeof createOrders>;
};

function jsonSchema(schema: z.ZodObject) {
  return { ...z.toJSONSchema(schema, { io: "input" }), type: "object" as const };
}

function textResult(data: Record<string, unknown>) {
  return { structuredContent: data, content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

function tool<I extends z.ZodObject, O extends z.ZodObject>(
  contract: { input: I; output: O },
  description: string,
  annotations: ToolAnnotations,
  run: (input: z.output<I>) => unknown | Promise<unknown>,
) {
  return {
    description,
    annotations,
    inputSchema: jsonSchema(contract.input),
    outputSchema: jsonSchema(contract.output),
    async call(raw: unknown, signal: AbortSignal): Promise<CallToolResult> {
      try {
        signal.throwIfAborted();
        const result = await run(parse(contract.input, raw));
        return textResult(contract.output.parse(result));
      } catch (error) {
        if (signal.aborted) throw new McpError(ErrorCode.RequestTimeout, "The request was cancelled.");
        if (!(error instanceof ApiError)) console.error("Unexpected MCP tool failure.");
        const payload = toolErrorSchema.parse({
          error: error instanceof ApiError
            ? { code: error.code, message: error.message }
            : { code: "INTERNAL_ERROR", message: "The tool could not complete the request." },
        });
        return { ...textResult(payload), isError: true };
      }
    },
  };
}

function orderResult(record: ReturnType<typeof orderView>) {
  const { id, restaurant, status, totalPaise, currency, etaMinutes, deliveryCity, items } = record;
  return {
    orderId: id, restaurant, status, totalPaise, currency, etaMinutes, deliveryCity, items,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    estimatedDeliveryAt: record.estimatedDeliveryAt.toISOString(),
    cancelledAt: record.cancelledAt?.toISOString() ?? null,
  };
}

const readOnly = { readOnlyHint: true, openWorldHint: false };
const mutation = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

export function createMcpServer({ userId, genie }: McpIdentity, { catalog, cart, checkout, orders }: McpServices) {
  const tools = {
    search_restaurants: tool(toolContracts.search_restaurants,
      "Find restaurants and matching dishes using the saved profile and any narrower filters. Prices are in INR paise.",
      readOnly, (input) => catalog.restaurants(userId, input, true)),
    get_menu: tool(toolContracts.get_menu,
      "Read dishes for an organizer restaurant ID. Applies diet, allergy, budget and menu filters.",
      readOnly, ({ restaurantId, ...filters }) => catalog.menu(userId, restaurantId, filters, true)),
    add_to_cart: tool(toolContracts.add_to_cart,
      "Add servings, set an item's total quantity, or remove it. Changes invalidate earlier checkout previews.",
      mutation, ({ dishId, operation, quantity }) => {
        if (operation === "remove") return cart.remove(userId, dishId);
        if (operation === "set" && quantity !== undefined) return cart.update(userId, dishId, quantity);
        return cart.add(userId, dishId, quantity ?? 1);
      }),
    view_cart: tool(toolContracts.view_cart,
      "Read your current cart, item prices, estimated delivery and any checkout issue.",
      readOnly, () => cart.view(userId)),
    preview_order: tool(toolContracts.preview_order,
      "Validate the cart and return a short-lived confirmation. For a high-value order, repeat with its confirmationId and acknowledgeHighValue only after separate human approval.",
      { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async ({ confirmationId, acknowledgeHighValue }) => {
        if (genie?.purpose === "agent" || genie && (genie.purpose === "checkout") !== Boolean(acknowledgeHighValue)) {
          throw new ApiError(403, "MCP_SCOPE_DENIED", "This credential cannot perform that preview action.");
        }
        const quote = confirmationId && acknowledgeHighValue
          ? await checkout.acknowledgeHighValue(userId, confirmationId, genie)
          : await checkout.preview(userId, genie);
        return { ...quote, expiresAt: quote.expiresAt.toISOString() };
      }),
    place_order: tool(toolContracts.place_order,
      "Place the exact previewed cart only after the human has approved it. A high-value order also needs its additional confirmation ID.",
      mutation, async ({ confirmationId, additionalConfirmationId }) =>
        orderResult(await checkout.place(userId, confirmationId, additionalConfirmationId, genie?.purpose === "checkout" ? genie : undefined))),
    track_order: tool(toolContracts.track_order,
      "Read the current status, timestamps and delivery estimate for one of your orders.",
      { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async ({ orderId }) => orderResult(await orders.track(userId, orderId))),
    cancel_order: tool(toolContracts.cancel_order,
      "Cancel your order before food preparation starts. Repeating a successful cancellation returns the cancelled order.",
      { ...mutation, idempotentHint: true }, async ({ orderId }) => orderResult(await orders.cancel(userId, orderId))),
  };

  const allowed = (name: string) => {
    if (!genie) return true;
    if (genie.purpose === "agent") return agentTools.some((toolName) => toolName === name);
    return name === "preview_order" || genie.purpose === "checkout" && name === "place_order";
  };
  const server = new Server({ name: "twiggy-genie", version: "0.4.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: Object.entries(tools).filter(([name]) => allowed(name)).map(([name, { description, annotations, inputSchema, outputSchema }]) =>
      ({ name, description, annotations, inputSchema, outputSchema })),
  }));
  server.setRequestHandler(CallToolRequestSchema, ({ params }, { signal }) => {
    if (!Object.hasOwn(tools, params.name)) throw new McpError(ErrorCode.InvalidParams, "Unknown tool.");
    if (!allowed(params.name)) throw new McpError(ErrorCode.InvalidParams, "This tool is outside the credential scope.", { code: "MCP_SCOPE_DENIED" });
    return tools[params.name as ToolName].call(params.arguments ?? {}, signal);
  });
  return server;
}
