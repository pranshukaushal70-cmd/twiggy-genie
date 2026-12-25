import { expect, test } from "vitest";
import { summarizeUsage } from "./usage.mts";

test("summarizes complete Gemini tokens and applies explicit per-million prices", () => {
  const summary = summarizeUsage([
    { providerRequests: 2, actual: { agentMetrics: { inputTokens: 10_000, outputTokens: 200 } } },
    { providerRequests: 1, actual: { agentMetrics: { inputTokens: 5_000, outputTokens: 100 } } },
  ], { inputUsdPerMillion: 0.30, outputUsdPerMillion: 2.50 });
  expect(summary).toMatchObject({
    providerRequests: 3, inputTokens: 15_000, outputTokens: 300, complete: true,
    paidListEstimateUsd: 0.00525, estimateUnavailableReason: null,
  });
});

test("does not report missing token usage as zero or estimate an incomplete run", () => {
  const summary = summarizeUsage([
    { providerRequests: 1, actual: { agentMetrics: { inputTokens: null, outputTokens: 2 } } },
  ], { inputUsdPerMillion: 0.30, outputUsdPerMillion: 2.50 });
  expect(summary).toMatchObject({
    inputTokens: null, outputTokens: null, complete: false, missingUsageCases: 1,
    paidListEstimateUsd: null,
  });
});
