import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { READER_RESOURCE_URI } from "./contracts.js";
import { pooledFormatMarkdown } from "./worker-pool.js";
import { createToolHandler, SERVICE_VERSION } from "./tools.js";

const options = z
  .object({
    enabled: z.boolean().optional(),
    prefixRatio: z.number().finite().min(0.1).max(0.9).optional(),
    minWordLength: z.number().int().safe().min(2).optional(),
  })
  .strict();
const input = z.object({ markdown: z.string(), options: options.optional() }).strict();
const resultOptions = z
  .object({ enabled: z.boolean(), prefixRatio: z.number(), minWordLength: z.number().int() })
  .strict();
const output = z.discriminatedUnion("ok", [
  z
    .object({
      schemaVersion: z.literal(1),
      ok: z.literal(true),
      markdown: z.string(),
      options: resultOptions,
      changed: z.boolean(),
      skippedReason: z.enum(["disabled", "unsafe-markdown"]).optional(),
      inputBytes: z.number().int(),
      outputBytes: z.number().int(),
      formatterVersion: z.string(),
      serviceVersion: z.string(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(1),
      ok: z.literal(false),
      error: z
        .object({
          code: z.enum([
            "invalid-input",
            "invalid-options",
            "input-too-large",
            "output-too-large",
            "busy",
            "timeout",
            "unavailable",
          ]),
          message: z.string().max(256),
          retryAfterMs: z.number().int().safe().nonnegative().optional(),
        })
        .strict(),
    })
    .strict(),
]);
const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
const handler = createToolHandler(pooledFormatMarkdown);
const readerHtmlUrl = new URL("../dist/reader-1.0.0.html", import.meta.url);

export async function buildMcpServer() {
  const vercelDomain =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  const uiDomain =
    process.env.FOCUS_UI_DOMAIN ?? (vercelDomain ? `https://${vercelDomain}` : undefined);
  if (process.env.NODE_ENV === "production" && (!uiDomain || !uiDomain.startsWith("https://"))) {
    throw new Error("FOCUS_UI_DOMAIN must be a verified HTTPS origin.");
  }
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
    async (args, context) => handler(args, (context as { signal?: AbortSignal }).signal),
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
    async (args, context) => handler(args, (context as { signal?: AbortSignal }).signal),
  );
  registerAppResource(
    server,
    "stark AI Focus Reader",
    READER_RESOURCE_URI,
    { description: "Immutable Focus Reader 1.0.0" },
    async () => ({
      contents: [
        {
          uri: READER_RESOURCE_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile(fileURLToPath(readerHtmlUrl), "utf8"),
          _meta: {
            ui: {
              csp: { connectDomains: [], resourceDomains: [], frameDomains: [] },
              ...(uiDomain ? { domain: uiDomain } : {}),
            },
          },
        },
      ],
    }),
  );
  return server;
}
