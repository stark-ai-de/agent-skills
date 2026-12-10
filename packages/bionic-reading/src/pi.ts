import { readFileSync } from "node:fs";
import path from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown } from "./index.js";
import type { BionicOptions } from "./index.js";
import { areValidOptions } from "./core/validate-options.js";

export const PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES = 2 * 1024;

const readOptions = (file: string): Readonly<BionicOptions> | undefined => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf-8"));

    return areValidOptions(parsed) ? Object.freeze(parsed) : undefined;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return DEFAULT_BIONIC_OPTIONS;
    }

    return undefined;
  }
};

const registerBionicReading = (
  pi: Pick<ExtensionAPI, "on" | "registerMarkdownTransformer" | "registerCommand">,
): void => {
  const file = path.join(getAgentDir(), "bionic-reading.json");
  let options = readOptions(file);

  if (!options) {
    const unsubscribe = pi.on("session_start", (_event, context) => {
      context.ui.notify(
        `Bionic Reading is off. Check the JSON and option values in ${file}, then run /reload.`,
        "warning",
      );
      unsubscribe();
    });
  }

  pi.registerMarkdownTransformer(
    (markdown, context) => {
      if (context.messageType !== "assistant" || options?.enabled !== true) {
        return markdown;
      }

      if (
        context.isStreaming ||
        Buffer.byteLength(markdown, "utf-8") > PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES
      ) {
        return markdown;
      }

      return transformMarkdown(markdown, options, { isStreaming: context.isStreaming }).markdown;
    },
    { messageTypes: ["assistant"] },
  );
  pi.registerCommand("bionic", {
    description: "Control Bionic Reading for this session",
    handler: async (args, context) => {
      const command = args.trim().toLowerCase();

      if (options && (command === "on" || command === "off")) {
        options = Object.freeze({ ...options, enabled: command === "on" });
      }

      context?.ui.notify(
        options
          ? `Bionic Reading is ${options.enabled ? "on" : "off"} for this session. Pi assistant display; prefix ratio ${options.prefixRatio}, minimum word length ${options.minWordLength}.`
          : "Bionic Reading is off for this session because its saved options could not be loaded.",
        "info",
      );

      await Promise.resolve();
    },
  });
};

export default registerBionicReading;
