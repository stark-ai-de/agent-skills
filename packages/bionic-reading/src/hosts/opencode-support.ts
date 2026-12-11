import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { InstallationState, OwnedEffect } from "../install/state-types.js";
import type { Workflow } from "../install/target-types.js";

export interface OpenCodeContext {
  configPath: string;
  promptPath: string;
  before: Buffer | null;
  promptBefore: Buffer | null;
}

export const changePreview = (workflow: Workflow, prompt: boolean, promptPath: string): string => {
  if (workflow === "uninstall") {
    return prompt
      ? "Remove unchanged owned OpenCode prompt"
      : `Remove ${promptPath} from instructions`;
  }

  return prompt ? "Install owned prompt" : `Add ${promptPath} to instructions`;
};

const selectConfigPath = (input: {
  workflow: Workflow;
  recorded: string | undefined;
  json: string;
  jsonc: string;
  commented: Buffer | null;
}) => {
  if (input.workflow === "uninstall" && input.recorded !== undefined && input.recorded !== "") {
    return input.recorded;
  }

  return input.commented ? input.jsonc : input.json;
};

const selectConfigBytes = async (input: {
  configPath: string;
  json: string;
  jsonc: string;
  strict: Buffer | null;
  commented: Buffer | null;
}) => {
  if (input.configPath === input.jsonc) {
    return input.commented;
  }

  if (input.configPath === input.json) {
    return input.strict;
  }

  return await readOptional(input.configPath);
};

export const resolveOpenCodeContext = async (input: {
  request: PlanRequest;
  state: InstallationState | null;
  json: string;
  jsonc: string;
  strict: Buffer | null;
  commented: Buffer | null;
}): Promise<OpenCodeContext> => {
  const recordedConfig = input.state?.effects.find(
    (effect) => effect.kind === "json-array-entry",
  )?.path;

  const configPath = selectConfigPath({
    ...input,
    workflow: input.request.workflow,
    recorded: recordedConfig,
  });

  const before = await selectConfigBytes({ ...input, configPath });

  const recordedPrompt = input.state?.effects.find((effect) => effect.kind === "whole-file")?.path;
  const defaultPrompt = path.resolve(input.request.target.configRoot, "stark-bionic-reading.md");

  const promptPath =
    input.request.workflow === "uninstall" && recordedPrompt !== undefined && recordedPrompt !== ""
      ? recordedPrompt
      : defaultPrompt;

  const promptBefore = await readOptional(promptPath);

  return { configPath, promptPath, before, promptBefore };
};

export const stringInstructions = (value: readonly unknown[] | undefined): string[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string => Object.prototype.toString.call(item) === "[object String]",
      )
    : [];

export const installationDrift = (
  context: OpenCodeContext,
  effects: OwnedEffect[],
  instructions: unknown[],
): string | null => {
  const prompt = effects.find(
    (effect) => effect.kind === "whole-file" && effect.path === context.promptPath,
  );

  const declaration = effects.find((effect) => effect.kind === "json-array-entry");
  const matches = instructions.filter((entry) => entry === context.promptPath);

  if (digest(context.promptBefore) !== (prompt?.afterDigest ?? null)) {
    return context.promptPath;
  }

  if (declaration && declaration.path !== context.configPath) {
    return declaration.path;
  }

  return matches.length === (declaration ? 1 : 0) ? null : context.configPath;
};
