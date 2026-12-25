import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { APICallError, generateText, type ModelMessage, type ToolSet } from "ai";
import { setTimeout as delay } from "node:timers/promises";
import { ApiError } from "../errors.ts";
import type { readEnv } from "../env.ts";

export type ProviderOptions = Pick<ReturnType<typeof readEnv>,
  "GEMINI_API_KEY" | "GENIE_MODEL" | "GENIE_TIMEOUT_MS" | "GENIE_MAX_RETRIES" | "GENIE_MAX_OUTPUT_TOKENS">;

export type ProviderRequest = {
  instructions: string;
  messages: ModelMessage[];
  tools: ToolSet;
  signal?: AbortSignal;
};

export function createGeminiProvider(options: ProviderOptions, fetcher?: typeof globalThis.fetch) {
  return {
    kind: "gemini" as const,
    available: Boolean(options.GEMINI_API_KEY),
    model: options.GENIE_MODEL,
    async generate(request: ProviderRequest) {
      if (!options.GEMINI_API_KEY) {
        throw new ApiError(503, "PROVIDER_NOT_CONFIGURED", "Genie is unavailable because the model provider is not configured.");
      }
      const google = createGoogleGenerativeAI({ apiKey: options.GEMINI_API_KEY, fetch: fetcher });
      const timeout = AbortSignal.timeout(options.GENIE_TIMEOUT_MS);
      const abortSignal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
      const started = performance.now();
      const deadline = Date.now() + options.GENIE_TIMEOUT_MS;
      let retries = 0;
      try {
        const invoke = () => generateText({
          model: google(options.GENIE_MODEL),
          system: request.instructions,
          messages: request.messages,
          tools: request.tools,
          maxOutputTokens: options.GENIE_MAX_OUTPUT_TOKENS,
          maxRetries: 0,
          abortSignal,
        });
        let result;
        for (;;) {
          try {
            result = await invoke();
            break;
          } catch (error) {
            const status = APICallError.isInstance(error) ? error.statusCode : undefined;
            if (retries >= options.GENIE_MAX_RETRIES || (status !== 429 && status !== 503)) throw error;
            const retryAfter = APICallError.isInstance(error) ? error.responseHeaders?.["retry-after"] : undefined;
            const seconds = retryAfter?.trim() && Number(retryAfter);
            const serverDelay = typeof seconds === "number" && Number.isFinite(seconds)
              ? Math.max(0, seconds * 1000) : Math.max(0, Date.parse(retryAfter ?? "") - Date.now()) || 0;
            const wait = Math.max(serverDelay, 250 * 2 ** retries + Math.floor(Math.random() * 150));
            if (Date.now() + wait >= deadline) throw error;
            await delay(wait, undefined, { signal: abortSignal });
            retries++;
          }
        }
        if (!result.text && !result.toolCalls.length) {
          throw new ApiError(502, "EMPTY_MODEL_RESPONSE", "Genie could not produce a response. Please try again.");
        }
        return {
          text: result.text,
          toolCalls: result.toolCalls,
          messages: result.response.messages,
          usage: result.usage,
          latencyMs: Math.round(performance.now() - started),
          retries,
        };
      } catch (error) {
        if (error instanceof ApiError) throw error;
        if (request.signal?.aborted) throw new ApiError(499, "REQUEST_CANCELLED", "The request was cancelled.");
        if (timeout.aborted) throw new ApiError(504, "PROVIDER_TIMEOUT", "Genie took too long to respond. Please try again.");
        if (APICallError.isInstance(error)) {
          if (error.statusCode === 429) throw new ApiError(429, "PROVIDER_RATE_LIMITED", "The model quota was reached. Try again later.");
          if (error.statusCode === 401 || error.statusCode === 403) throw new ApiError(503, "PROVIDER_ACCESS_DENIED", "The Gemini key or project could not access this model.");
          if (error.statusCode === 404) throw new ApiError(503, "PROVIDER_MODEL_UNAVAILABLE", "The configured Gemini model is unavailable to this project.");
          if (error.statusCode === 400 && /API_KEY_INVALID|API_KEY_EXPIRED/.test(error.responseBody ?? "")) {
            throw new ApiError(503, "PROVIDER_ACCESS_DENIED", "The Gemini key or project could not access this model.");
          }
          if (error.statusCode === 503) throw new ApiError(503, "PROVIDER_UNAVAILABLE", "Gemini is temporarily unavailable.");
        }
        throw new ApiError(502, "PROVIDER_ERROR", "Genie could not reach the model provider. Please try again.");
      }
    },
  };
}

export type GenieProvider = Omit<ReturnType<typeof createGeminiProvider>, "kind"> & {
  kind: "gemini" | "deterministic";
};
