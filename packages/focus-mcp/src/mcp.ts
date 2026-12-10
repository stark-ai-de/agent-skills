import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import type { ServerContext } from "@modelcontextprotocol/server";
import { input, output } from "./schema.js";
import { READER_RESOURCE_URI } from "./limits.js";
import { reserveFormatting } from "./rate-budget.js";
import { pooledFormatMarkdown } from "./worker-pool.js";
import { createToolHandler } from "./tools.js";
import { SERVICE_VERSION } from "./build-info.generated.js";

// The SDK exposes each Standard Schema issue to callers. Keep that diagnostic bounded.
const toolInput = {
  "~standard": {
    ...input["~standard"],
    validate(value: Parameters<typeof input.safeParse>[0]) {
      const parsed = input.safeParse(value);

      return parsed.success
        ? { value: parsed.data }
        : { issues: [{ message: "Invalid Reader input." }] };
    },
  },
};

const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const anonymousAccess = { securitySchemes: [{ type: "noauth" }] };

const readerDomain = () => {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;

  const uiDomain =
    process.env.FOCUS_UI_DOMAIN ??
    ((vercelDomain ?? "") === "" ? undefined : `https://${vercelDomain}`);

  if (process.env.NODE_ENV === "production" && uiDomain?.startsWith("https://") !== true) {
    throw new Error("FOCUS_UI_DOMAIN must be a verified HTTPS origin.");
  }

  return uiDomain;
};

const registerReaderResources = (server: McpServer, uiDomain?: string) => {
  for (const version of ["1.0.0", "1.0.1", "1.0.2", "1.0.3", "1.0.4", "1.0.5", "1.0.6"]) {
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
                ...((uiDomain ?? "") !== "" && { domain: uiDomain }),
              },
            },
          },
        ],
      }),
    );
  }
};

export const buildMcpServer = (reserve = reserveFormatting): McpServer => {
  const handler = createToolHandler(pooledFormatMarkdown, undefined, reserve);

  const format = async (args: Parameters<typeof handler>[0], context: ServerContext) =>
    await handler(
      args,
      context.http?.req
        ? AbortSignal.any([context.mcpReq.signal, context.http.req.signal])
        : context.mcpReq.signal,
    );

  const uiDomain = readerDomain();
  const server = new McpServer({ name: "stark-ai-focus", version: SERVICE_VERSION });
  server.registerTool(
    "format_text",
    {
      title: "Format selected text",
      description: "Apply deterministic Bionic Reading emphasis to explicitly supplied Markdown.",
      inputSchema: toolInput,
      outputSchema: output,
      annotations,
      _meta: anonymousAccess,
    },
    format,
  );
  registerAppTool(
    server,
    "open_reader",
    {
      title: "Open Focus Reader",
      description: "Open an interactive Reader for explicitly supplied selected Markdown.",
      inputSchema: toolInput,
      outputSchema: output,
      annotations,
      _meta: { ...anonymousAccess, ui: { resourceUri: READER_RESOURCE_URI } },
    },
    format,
  );

  registerReaderResources(server, uiDomain);

  return server;
};
