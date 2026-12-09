import type { McpServer } from "@modelcontextprotocol/server";

export * from "./contracts.js";

export * from "./tools.js";

// Load the SDK and its worker pool when a server is requested.
export const buildMcpServer = async (): Promise<McpServer> => {
  const { buildMcpServer: createServer } = await import("./mcp.js");

  return createServer();
};
