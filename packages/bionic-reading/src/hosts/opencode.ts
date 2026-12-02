import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import { editInstructionEntry } from "../install/json-array-entry.js";
import { parseObject } from "../install/json.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { InstallationState, OwnedEffect } from "../install/state-types.js";
import { emptyPrepared } from "./shared.js";
import { installationDrift, changePreview, resolveOpenCodeContext } from "./opencode-support.js";
import type { OpenCodeContext } from "./opencode-support.js";
import { planOpenCodeInstall } from "./opencode-install.js";

interface OpenCodeDocument {
  instructions?: unknown;
}

const conflict = (
  prepared: PreparedInstallation,
  code: string,
  target: string,
  message: string,
) => {
  prepared.publicPlan.conflicts.push({ code, target, message });
};

const parseConfig = (
  prepared: PreparedInstallation,
  source: string,
  configPath: string,
  commented: boolean,
): OpenCodeDocument | null => {
  try {
    // SAFETY: parseObject establishes an object before this property-only view.
    return parseObject(source, commented) as OpenCodeDocument;
  } catch (error) {
    const duplicate = error instanceof Error && error.message.startsWith("duplicate-key");
    conflict(
      prepared,
      duplicate ? "duplicate-key" : "invalid-jsonc",
      configPath,
      "OpenCode configuration must be valid JSON/JSONC without duplicate keys.",
    );

    return null;
  }
};

const ownedEffects = (
  prepared: PreparedInstallation,
  context: OpenCodeContext,
  state: InstallationState | null,
) => {
  const config = state?.effects.find(
    (effect) => effect.kind === "json-array-entry" && effect.path === context.configPath,
  );

  const prompt = state?.effects.find(
    (effect) => effect.kind === "whole-file" && effect.path === context.promptPath,
  );

  if (!config || !prompt) {
    return null;
  }

  if (digest(context.promptBefore) !== prompt.afterDigest) {
    conflict(
      prepared,
      "owned-content-drift",
      context.promptPath,
      "The owned OpenCode prompt file was edited after installation.",
    );

    return null;
  }

  return { config, prompt };
};

const pushUninstallOperations = (
  prepared: PreparedInstallation,
  input: {
    context: OpenCodeContext;
    configEffect: OwnedEffect;
    source: string;
  },
) => {
  const { context, configEffect, source } = input;

  const after = Buffer.from(
    editInstructionEntry(source, context.promptPath, true, context.configPath.endsWith(".jsonc")),
  );

  prepared.execution.push(
    {
      kind: "write-file",
      path: context.configPath,
      before: context.before,
      after,
      owned: false,
      region: {
        kind: "json-array-entry",
        beforeDigest: configEffect.afterDigest,
        afterDigest: null,
        beforeValue: context.promptPath,
      },
    },
    {
      kind: "write-file",
      path: context.promptPath,
      before: context.promptBefore,
      after: null,
      owned: true,
    },
  );
};

const planUninstall = (
  prepared: PreparedInstallation,
  context: OpenCodeContext,
  state: InstallationState | null,
) => {
  const effects = ownedEffects(prepared, context, state);

  if (!effects) {
    return;
  }

  const source = context.before?.toString("utf-8") ?? "{}";

  const document = parseConfig(
    prepared,
    source,
    context.configPath,
    context.configPath.endsWith(".jsonc"),
  );

  if (!document) {
    return;
  }

  const instructions = Array.isArray(document.instructions) ? document.instructions : [];

  if (instructions.filter((entry) => entry === context.promptPath).length !== 1) {
    conflict(
      prepared,
      "owned-content-drift",
      context.configPath,
      "The owned OpenCode instruction entry is missing or duplicated.",
    );

    return;
  }

  pushUninstallOperations(prepared, {
    context,
    configEffect: effects.config,
    source,
  });
};

const planInstall = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  context: OpenCodeContext,
  effects: OwnedEffect[],
) => {
  const source = context.before?.toString("utf-8") ?? '{\n  "instructions": []\n}\n';

  const document = parseConfig(
    prepared,
    source,
    context.configPath,
    context.configPath.endsWith(".jsonc"),
  );

  if (!document) {
    prepared.execution.length = 0;

    return;
  }

  if (document.instructions !== undefined && !Array.isArray(document.instructions)) {
    conflict(
      prepared,
      "instructions-not-array",
      context.configPath,
      "OpenCode instructions must be an array.",
    );
    prepared.execution.length = 0;

    return;
  }

  const drift = installationDrift(context, effects, document.instructions ?? []);

  if (drift) {
    conflict(
      prepared,
      "owned-content-drift",
      drift,
      "The current OpenCode prompt or instruction entry differs from the recorded personal installation.",
    );

    return;
  }

  planOpenCodeInstall(prepared, { request, context, document, source });
};

const addPublicChanges = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  promptPath: string,
) => {
  for (const operation of prepared.execution) {
    if (operation.kind === "write-file") {
      const prompt = operation.path === promptPath;
      prepared.publicPlan.changes.push({
        kind: prompt ? "owned-file" : "json-array-entry",
        target: operation.path,
        beforeDigest: operation.region?.beforeDigest ?? digest(operation.before),
        afterDigest: operation.region?.afterDigest ?? digest(operation.after),
        preview: changePreview(request.workflow, prompt, promptPath),
      });
    }
  }
};

export const planOpenCode = async (
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> => {
  const prepared = emptyPrepared(request, "prompt");
  const json = path.join(request.target.configRoot, "opencode.json");
  const jsonc = path.join(request.target.configRoot, "opencode.jsonc");
  const strict = await readOptional(json);
  const commented = await readOptional(jsonc);

  if (request.workflow !== "uninstall" && strict && commented) {
    conflict(
      prepared,
      "config-precedence-ambiguous",
      request.target.configRoot,
      "Both OpenCode config variants exist; select the effective one explicitly.",
    );

    return prepared;
  }

  const context = await resolveOpenCodeContext({
    request,
    state: recordedState,
    json,
    jsonc,
    strict,
    commented,
  });

  if (request.workflow === "uninstall") {
    planUninstall(prepared, context, recordedState);
  } else {
    planInstall(prepared, request, context, recordedState ? recordedState.effects : []);
  }

  addPublicChanges(prepared, request, context.promptPath);

  return prepared;
};
