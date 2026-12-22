import { expect, test, vi } from "vitest";
import { setTimeout as delay } from "node:timers/promises";
import { createGeminiProvider } from "./provider.ts";

test("reports missing provider credentials without making a model request", async () => {
  const provider = createGeminiProvider({
    GEMINI_API_KEY: undefined,
    GENIE_MODEL: "test-model",
    GENIE_TIMEOUT_MS: 1000,
    GENIE_MAX_RETRIES: 0,
    GENIE_MAX_OUTPUT_TOKENS: 128,
  });
  expect(provider.available).toBe(false);
  await expect(provider.generate({ instructions: "test", messages: [], tools: {} }))
    .rejects.toMatchObject({ status: 503, code: "PROVIDER_NOT_CONFIGURED" });
});

test("classifies a malformed successful Gemini response without exposing the payload", async () => {
  const provider = createGeminiProvider(options, async () => new Response("private malformed content", { status: 200 }));
  await expect(provider.generate(request)).rejects.toMatchObject({ code: "PROVIDER_ERROR", message: expect.not.stringContaining("private") });
});

test("aborts the provider request at its configured deadline", async () => {
  const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
    await delay(4000, undefined, { signal: init?.signal ?? undefined });
    throw new Error("The provider deadline should abort first.");
  });
  await expect(createGeminiProvider(options, fetcher).generate(request)).rejects.toMatchObject({ code: "PROVIDER_TIMEOUT" });
  expect(fetcher).toHaveBeenCalledOnce();
});

const options = { GEMINI_API_KEY: "test-fixture", GENIE_MODEL: "gemini-3.5-flash-lite", GENIE_TIMEOUT_MS: 1000,
  GENIE_MAX_RETRIES: 2, GENIE_MAX_OUTPUT_TOKENS: 128 };
const request = { instructions: "Test fixture", messages: [{ role: "user" as const, content: "Hello" }], tools: {} };

test("does not retry before a Retry-After that exceeds the provider deadline", async () => {
  const fetcher = vi.fn<typeof fetch>(async () => Response.json(
    {error:{code:429,status:"RESOURCE_EXHAUSTED",message:"Quota exceeded"}},
    {status:429,headers:{"Retry-After":"120"}},
  ));
  await expect(createGeminiProvider(options,fetcher).generate(request)).rejects.toMatchObject({code:"PROVIDER_RATE_LIMITED"});
  expect(fetcher).toHaveBeenCalledOnce();
});

test.each([
  [400, "API_KEY_INVALID", "PROVIDER_ACCESS_DENIED", 1],
  [404, "NOT_FOUND", "PROVIDER_MODEL_UNAVAILABLE", 1],
  [429, "RESOURCE_EXHAUSTED", "PROVIDER_RATE_LIMITED", 3],
  [503, "UNAVAILABLE", "PROVIDER_UNAVAILABLE", 3],
])("sanitizes Gemini HTTP %i (%s) after bounded retries", async (status, reason, code, attempts) => {
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ error: { code: status, status: reason,
    details: [{ reason }], message: "Private fixture details" } }, { status }));
  const provider = createGeminiProvider({ ...options, GENIE_TIMEOUT_MS: 5000 }, fetcher);
  await expect(provider.generate(request)).rejects.toMatchObject({ code, message: expect.not.stringContaining("Private fixture details") });
  expect(fetcher).toHaveBeenCalledTimes(attempts);
});
