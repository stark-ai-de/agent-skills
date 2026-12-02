import { readFileSync } from "node:fs";
import path from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown } from "./index.js";
import type { BionicOptions } from "./index.js";
import { areValidOptions } from "./core/validate-options.js";

export const PI_MAX_SYNCHRONOUS_MARKDOWN_BYTES = 2 * 1024;

const readOptions = (): Readonly<BionicOptions> => {
  const parsed = JSON.parse(readFileSync(path.join(getAgentDir(), "bionic-reading.json"), "utf-8"));

  const options = { ...DEFAULT_BIONIC_OPTIONS, ...parsed };

  if (!areValidOptions(options)) {
    throw new Error("Invalid Bionic Reading options.");
  }

  return Object.freeze(options);
};

const registerBionicReading = (
  pi: Pick<ExtensionAPI, "registerMarkdownTransformer" | "registerCommand">,
): void => {
  let enabled = true;
  let options: Readonly<BionicOptions> = DEFAULT_BIONIC_OPTIONS;

  try {
    options = readOptions();
  } catch (error) {
    // SAFETY: Node filesystem errors expose `code`; other thrown values simply disable the feature.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      enabled = false;
    }
  }

  pi.registerMarkdownTransformer(
    (markdown, context) => {
      if (context.messageType !== "assistant" || !enabled) {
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
    handler: (args, context) => {
      const command = args.trim().toLowerCase();

      if (command === "on") {
        enabled = true;
      } else if (command === "off") {
        enabled = false;
      }

      context?.ui.notify(`Bionic Reading is ${enabled ? "on" : "off"} for this session.`, "info");

      return Promise.resolve();
    },
  });
};

export default registerBionicReading;
