import type { McpServer } from "@modelcontextprotocol/server";

export * from "./limits.js";

export * from "./reader-options.js";

export * from "./reader-errors.js";

export * from "./input-contract.js";

export * from "./tools.js";

export * from "./build-info.generated.js";

// Load the SDK and its worker pool when a server is requested.
export const buildMcpServer = async (): Promise<McpServer> => {
  const { buildMcpServer: createServer } = await import("./mcp.js");

  return createServer();
};

export const shutdownFormatterPool = async (): Promise<void> => {
  const { shutdownFormatterPool: shutdown } = await import("./worker-pool.js");

  await shutdown();
};
