import express from "express";
import type { Response } from "express";
import { emptyBodySchema, userIdSchema } from "../contracts.ts";
import type { Database } from "../db.ts";
import { ApiError, parse } from "../errors.ts";

export function conversationRouter(db: Database, actor: (response: Response) => string) {
  const router = express.Router();
  router.post("/conversations", async (request, response) => {
    parse(emptyBodySchema, request.body);
    const conversation = await db.conversation.create({
      data: { userId: actor(response) },
      select: { id: true, createdAt: true, updatedAt: true },
    });
    response.status(201).json(conversation);
  });
  router.get("/conversations", async (_request, response) => {
    const items = await db.conversation.findMany({
      where: { userId: actor(response) },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, createdAt: true, updatedAt: true },
    });
    response.json({ items });
  });
  router.get("/conversations/:conversationId", async (request, response) => {
    const id = parse(userIdSchema, request.params.conversationId);
    const conversation = await db.conversation.findUnique({
      where: { id, userId: actor(response) },
      select: {
        id: true, createdAt: true, updatedAt: true,
        messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200,
          select: { id: true, role: true, content: true, createdAt: true, metadata: true } },
      },
    });
    if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
    response.json({ ...conversation, messages: conversation.messages.reverse() });
  });
  return router;
}
