import { z } from "zod";

export const bindingSchema = z.strictObject({ approvalId: z.uuid(), conversationId: z.uuid() });
export const genieScopeSchema = bindingSchema.extend({ purpose: z.enum(["preview", "checkout"]) });
export type GenieBinding = z.infer<typeof bindingSchema>;
export type GenieScope = z.infer<typeof genieScopeSchema>;
export type McpIdentity = { userId: string; genie?: GenieScope };
