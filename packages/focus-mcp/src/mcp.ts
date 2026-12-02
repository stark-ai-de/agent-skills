import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { input, output } from "./schema.js";
import { READER_RESOURCE_URI } from "./limits.js";
import { pooledFormatMarkdown } from "./worker-pool.js";
import { createToolHandler, SERVICE_VERSION } from "./tools.js";

const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const handler = createToolHandler(pooledFormatMarkdown);

const readerDomain = () => {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;

  const uiDomain =
    process.env.FOCUS_UI_DOMAIN ?? (vercelDomain ? `https://${vercelDomain}` : undefined);

  if (process.env.NODE_ENV === "production" && (!uiDomain || !uiDomain.startsWith("https://"))) {
    throw new Error("FOCUS_UI_DOMAIN must be a verified HTTPS origin.");
  }

  return uiDomain;
};

const registerReaderResources = (server: McpServer, uiDomain?: string) => {
  for (const version of ["1.0.0", "1.0.1"]) {
    const uri = `ui://stark-ai-focus/reader/${version}.html`;
    const readerHtmlUrl = new URL(`../dist/reader-${version}.html`, import.meta.url);
    registerAppResource(
      server,
      `stark AI Focus Reader ${version}`,
      uri,
      { description: `Immutable Focus Reader ${version}` },
      async () => ({
        contents: [
          {
            uri,
            mimeType: RESOURCE_MIME_TYPE,
            text: await readFile(fileURLToPath(readerHtmlUrl), "utf-8"),
            _meta: {
              ui: {
                csp: { connectDomains: [], resourceDomains: [], frameDomains: [] },
                ...(uiDomain && { domain: uiDomain }),
              },
            },
          },
        ],
      }),
    );
  }
};

export const buildMcpServer = () => {
  const uiDomain = readerDomain();
  const server = new McpServer({ name: "stark-ai-focus", version: SERVICE_VERSION });
  server.registerTool(
    "format_text",
    {
      title: "Format selected text",
      description: "Apply deterministic Bionic Reading emphasis to explicitly supplied Markdown.",
      inputSchema: input,
      outputSchema: output,
      annotations,
    },
    (args, context) => handler(args, context.mcpReq.signal),
  );
  registerAppTool(
    server,
    "open_reader",
    {
      title: "Open Focus Reader",
      description: "Open an interactive Reader for explicitly supplied selected Markdown.",
      inputSchema: input,
      outputSchema: output,
      annotations,
      _meta: { ui: { resourceUri: READER_RESOURCE_URI } },
    },
    (args, context) => handler(args, context.mcpReq.signal),
  );

  registerReaderResources(server, uiDomain);

  return server;
};
