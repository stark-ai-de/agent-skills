export * from "./contracts.js";

export * from "./tools.js";

// Load the SDK and its worker pool when a server is requested.
export const buildMcpServer = async () => {
  const { buildMcpServer: createServer } = await import("./mcp.js");

  return createServer();
};
