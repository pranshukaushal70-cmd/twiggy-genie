import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

/** The caller owns the connection and must close it when finished. */
export async function connectTwiggyMcp(endpoint: string | URL, token: string, signal?: AbortSignal) {
  const url = new URL(endpoint);
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !local) || url.username || url.password || url.search || url.hash) {
    throw new Error("Use a trusted HTTPS MCP endpoint or a local loopback HTTP endpoint.");
  }
  const client = new Client({ name: "twiggy-mcp-client", version: "0.3.0" });
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: `Bearer ${token}` }, redirect: "error" },
  });
  try {
    await client.connect(transport, { signal, timeout: 10_000 });
    return client;
  } catch (error) {
    await client.close();
    throw error;
  }
}
