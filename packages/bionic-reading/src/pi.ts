import { readFileSync } from "node:fs";
import path from "node:path";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown, type BionicOptions } from "./index.js";

export const PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES = 2 * 1024;

export default function registerBionicReading(pi: ExtensionAPI): void {
  let enabled = true;
  let options: Readonly<BionicOptions> = DEFAULT_BIONIC_OPTIONS;
  try {
    options = Object.freeze({
      ...DEFAULT_BIONIC_OPTIONS,
      ...(JSON.parse(
        readFileSync(path.join(getAgentDir(), "bionic-reading.json"), "utf8"),
      ) as Partial<BionicOptions>),
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") enabled = false;
  }
  pi.registerMarkdownTransformer(
    (markdown, context) => {
      if (context.messageType !== "assistant" || !enabled) return markdown;
      if (
        context.isStreaming ||
        Buffer.byteLength(markdown, "utf8") > PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES
      ) {
        return markdown;
      }
      return transformMarkdown(markdown, options, { isStreaming: context.isStreaming }).markdown;
    },
    { messageTypes: ["assistant"] },
  );
  pi.registerCommand("bionic", {
    description: "Control Bionic Reading for this session",
    async handler(args, context) {
      const command = args.trim().toLowerCase();
      if (command === "on") enabled = true;
      else if (command === "off") enabled = false;
      context?.ui.notify(`Bionic Reading is ${enabled ? "on" : "off"} for this session.`, "info");
    },
  });
}
