import type { Parsed } from "./cli-arguments.js";
import { createFallbackPrompt, DEFAULT_FORMATTING_OPTIONS } from "./prompt.js";

const instructionsFor = (agent: string) => {
  if (agent === "cursor") {
    return "your Cursor user rules";
  }

  if (agent === "chatgpt") {
    return "this ChatGPT conversation";
  }

  return "the instruction surface of the selected host";
};

const manualActions = (parsed: Parsed, agent: string) => {
  const surface = instructionsFor(agent);

  if (parsed.command === "uninstall") {
    return [
      `Disable the Bionic Reading instruction you added in ${surface}. Preserve your other instructions.`,
    ];
  }

  if (parsed.command === "doctor") {
    return [
      `Check whether Bionic Reading is enabled in ${surface}. Request a prose response and an exact quotation to check its effect.`,
    ];
  }

  const prompt = createFallbackPrompt({ ...DEFAULT_FORMATTING_OPTIONS, ...parsed.options });

  return [`Apply the following instruction in ${surface}:`, prompt];
};

interface ManualHandoff {
  schemaVersion: number;
  operation: string | null;
  target: null;
  requestedAgent: string;
  status: string;
  strategy: string;
  changedPaths: never[];
  conflicts: never[];
  nextActions: string[];
}

export const manualHandoff = (parsed: Parsed, agent: string): ManualHandoff => ({
  schemaVersion: 1,
  operation: parsed.command,
  target: null,
  requestedAgent: agent,
  status: "manual-required",
  strategy: "manual",
  changedPaths: [],
  conflicts: [],
  nextActions: manualActions(parsed, agent),
});
