import { readFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown, type BionicOptions } from "./index.js";

interface PiContext {
  messageType: string;
  isStreaming: boolean;
}
interface PiApi {
  registerMarkdownTransformer(
    callback: (markdown: string, context: PiContext) => string,
    options?: { messageTypes: string[] },
  ): void;
  registerCommand(
    name: string,
    command: {
      description?: string;
      handler(args: string, context?: { notify?(message: string): void }): unknown;
    },
  ): void;
  getAgentDir?(): string;
}

export default function registerBionicReading(pi: PiApi): void {
  let enabled = true;
  let options: Readonly<BionicOptions> = DEFAULT_BIONIC_OPTIONS;
  try {
    const root = pi.getAgentDir?.() ?? process.env.PI_CODING_AGENT_DIR;
    if (root)
      options = Object.freeze({
        ...DEFAULT_BIONIC_OPTIONS,
        ...(JSON.parse(
          readFileSync(path.join(root, "bionic-reading.json"), "utf8"),
        ) as Partial<BionicOptions>),
      });
  } catch {
    enabled = false;
  }
  pi.registerMarkdownTransformer(
    (markdown, context) => {
      if (context.messageType !== "assistant" || !enabled) return markdown;
      return transformMarkdown(markdown, options, { isStreaming: context.isStreaming }).markdown;
    },
    { messageTypes: ["assistant"] },
  );
  pi.registerCommand("bionic", {
    description: "Control Bionic Reading for this session",
    handler(args, context) {
      const command = args.trim().toLowerCase();
      if (command === "on") enabled = true;
      else if (command === "off") enabled = false;
      context?.notify?.(`Bionic Reading is ${enabled ? "on" : "off"} for this session.`);
      return { enabled, strategy: "renderer", scope: "session", options };
    },
  });
}
