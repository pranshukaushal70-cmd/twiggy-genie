import { expect, test } from "vitest";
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
