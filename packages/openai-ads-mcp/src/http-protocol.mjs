import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import metadata from "../package.json" with { type: "json" };

import { createToolExecutor } from "./http-tool-executor.mjs";
import { registerTools } from "./tools.mjs";
import { MCP_REQUEST_BYTES } from "./http-limits.mjs";

export const createProtocolHandler = ({
  requests,
  store,
  fetchImpl,
  operationTimeoutMs,
  activeOperations,
  config,
  credentials,
}) =>
  createMcpHandler(
    () => {
      const context = requests.getStore();
      const principal = context?.principal;

      if (!principal) {
        throw new Error("Authenticated request context is required.");
      }

      const server = new McpServer(
        { name: "stark-ai-ads", version: metadata.version },
        {
          instructions:
            "Use only the connected account. Inspect before applying authorized changes. A successful submission may still be pending; check operation status. Generated credentials are delivered through an authenticated browser download, never in tool output.",
        },
      );

      const adsClient = createToolExecutor({
        context,
        store,
        principal,
        fetchImpl,
        operationTimeoutMs,
        activeOperations,
      });

      registerTools(server, {
        principal,
        adsClient,
        resourceMetadataUrl: `${config.publicOrigin}/.well-known/oauth-protected-resource/mcp`,
        credentialSink: ({ operation, value }) =>
          credentials.createHandoff({ principal, operation, value }),
      });

      return server;
    },
    {
      legacy: "stateless",
      responseMode: "auto",
      maxRequestBodySize: MCP_REQUEST_BYTES,
      maxSubscriptions: 0,
      keepAliveMs: 0,
    },
  );
