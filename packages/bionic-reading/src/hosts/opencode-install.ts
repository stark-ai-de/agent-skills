import { digest } from "../install/edits.js";
import { editInstructionEntry } from "../install/json-array-entry.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { PlanRequest } from "../install/plan-types.js";
import { createFallbackPrompt } from "../prompt.js";
import { optionsFor } from "./shared.js";
import type { OpenCodeContext } from "./opencode-support.js";
import { stringInstructions } from "./opencode-support.js";

interface OpenCodeDocument {
  instructions?: unknown;
}

const addPrompt = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  context: OpenCodeContext,
) => {
  const promptAfter = Buffer.from(`${createFallbackPrompt(optionsFor(request))}\n`);

  if (context.promptBefore?.equals(promptAfter) !== true) {
    prepared.execution.push({
      kind: "write-file",
      path: context.promptPath,
      before: context.promptBefore,
      after: promptAfter,
      owned: true,
    });
  }
};

const addConfig = (
  prepared: PreparedInstallation,
  context: OpenCodeContext,
  document: OpenCodeDocument,
  source: string,
) => {
  const instructions = stringInstructions(
    Array.isArray(document.instructions) ? document.instructions : undefined,
  );

  const updated = instructions.includes(context.promptPath)
    ? source
    : editInstructionEntry(
        source,
        context.promptPath,
        false,
        context.configPath.endsWith(".jsonc"),
      );

  const after = Buffer.from(updated);

  if (context.before?.equals(after) !== true) {
    prepared.execution.push({
      kind: "write-file",
      path: context.configPath,
      before: context.before,
      after,
      owned: context.before === null,
      region: {
        kind: "json-array-entry",
        beforeDigest: null,
        afterDigest: digest(Buffer.from(JSON.stringify(context.promptPath))),
        afterValue: context.promptPath,
      },
    });
  }
};

export const planOpenCodeInstall = (
  prepared: PreparedInstallation,
  input: {
    request: PlanRequest;
    context: OpenCodeContext;
    document: OpenCodeDocument;
    source: string;
  },
): void => {
  addPrompt(prepared, input.request, input.context);
  addConfig(prepared, input.context, input.document, input.source);
};
