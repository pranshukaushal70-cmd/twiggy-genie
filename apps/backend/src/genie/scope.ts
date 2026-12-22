import { z } from "zod";

export const bindingSchema = z.strictObject({ approvalId: z.uuid(), conversationId: z.uuid() });
export const agentTools = ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "track_order", "cancel_order"] as const;
export const genieScopeSchema = z.union([
  bindingSchema.extend({ purpose: z.enum(["preview", "checkout"]) }),
  z.strictObject({ purpose: z.literal("agent"), conversationId: z.uuid() }),
]);
export type GenieBinding = z.infer<typeof bindingSchema>;
export type GenieScope = z.infer<typeof genieScopeSchema>;
export type McpIdentity = { userId: string; genie?: GenieScope };
