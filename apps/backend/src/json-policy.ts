import type { RequestHandler } from "express";
import { ApiError } from "./errors.ts";

const reservedKeys = new Set(["__proto__", "constructor", "prototype"]);

export const validateJsonBody: RequestHandler = (request, _response, next) => {
  const pending: Array<{ value: unknown; depth: number }> = [{ value: request.body, depth: 0 }];
  let visited = 0;
  for (const { value, depth } of pending) {
    if (++visited > 2048 || depth > 24) throw new ApiError(400, "INVALID_INPUT", "The JSON body exceeds structural limits.");
    if (typeof value !== "object" || value === null) continue;
    for (const [key, child] of Object.entries(value)) {
      if (reservedKeys.has(key)) throw new ApiError(400, "INVALID_INPUT", "The JSON body contains a reserved property.");
      pending.push({ value: child, depth: depth + 1 });
    }
  }
  next();
};
