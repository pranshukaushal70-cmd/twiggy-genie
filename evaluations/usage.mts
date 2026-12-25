export type UsageCase = {
  providerRequests?: number;
  actual: Record<string, unknown>;
};

export type TokenPrices = { inputUsdPerMillion: number; outputUsdPerMillion: number };

function finiteTokenCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

export function summarizeUsage(cases: UsageCase[], prices?: TokenPrices) {
  const modelCases = cases.filter((row) => (row.providerRequests ?? 0) > 0);
  const usage = modelCases.map((row) => {
    const metrics = row.actual.agentMetrics;
    if (typeof metrics !== "object" || metrics === null) return undefined;
    const fields = metrics as Record<string, unknown>;
    const inputTokens = finiteTokenCount(fields.inputTokens);
    const outputTokens = finiteTokenCount(fields.outputTokens);
    return inputTokens === undefined || outputTokens === undefined ? undefined : { inputTokens, outputTokens };
  });
  const complete = modelCases.length > 0 && usage.every((row) => row !== undefined);
  const inputTokens = complete ? usage.reduce((sum, row) => sum + row!.inputTokens, 0) : null;
  const outputTokens = complete ? usage.reduce((sum, row) => sum + row!.outputTokens, 0) : null;
  const paidListEstimateUsd = complete && prices
    ? Number((((inputTokens! * prices.inputUsdPerMillion) + (outputTokens! * prices.outputUsdPerMillion)) / 1_000_000).toFixed(8))
    : null;

  return {
    providerRequests: cases.reduce((sum, row) => sum + (row.providerRequests ?? 0), 0),
    inputTokens,
    outputTokens,
    complete,
    missingUsageCases: usage.filter((row) => row === undefined).length,
    pricePerMillionUsd: prices ?? null,
    paidListEstimateUsd,
    estimateUnavailableReason: paidListEstimateUsd === null
      ? modelCases.length === 0 ? "No Gemini provider calls were recorded."
        : !complete ? "At least one Gemini case did not report both token counts."
          : "Pass both documented token prices to calculate a list-price estimate."
      : null,
  };
}
