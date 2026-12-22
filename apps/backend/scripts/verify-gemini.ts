import { jsonSchema, tool } from "ai";
import { readEnv } from "../src/env.ts";
import { ApiError } from "../src/errors.ts";
import { createGeminiProvider } from "../src/genie/provider.ts";

if (!process.argv.includes("--confirm-free-tier")) {
  console.error("Confirm that the API key's AI Studio project is on the Free tier before running this check.");
  process.exitCode = 1;
} else {
  const config = readEnv();
  const provider = createGeminiProvider({ ...config, GENIE_MAX_RETRIES: 0 });
  try {
    const result = await provider.generate({ instructions: "Call the probe tool exactly once with no arguments.",
      messages: [{ role: "user", content: "Run the tool-call probe." }],
      tools: { probe: tool({ description: "Validate structured function calling", inputSchema: jsonSchema({
        type: "object", properties: {}, additionalProperties: false,
      }) }) },
    });
    const receivedToolCall = result.toolCalls.length === 1 && result.toolCalls[0]?.toolName === "probe";
    console.log(JSON.stringify({ provider: "gemini", model: provider.model, receivedToolCall,
      inputTokens: result.usage.inputTokens ?? null, outputTokens: result.usage.outputTokens ?? null,
      providerLatencyMs: result.latencyMs, retries: result.retries }));
    if (!receivedToolCall) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof ApiError ? error.code : "PROVIDER_VERIFICATION_FAILED");
    process.exitCode = 1;
  }
}
