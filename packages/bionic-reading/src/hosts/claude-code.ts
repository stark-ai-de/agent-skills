import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import { parseObject, setJsonProperty } from "../install/json.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { InstallationState, OwnedEffect } from "../install/state-types.js";
import { createFallbackPrompt } from "../prompt.js";
import { emptyPrepared, optionsFor } from "./shared.js";
import {
  claudePreview,
  claudeOwnershipConflict,
  conflictingStyle,
  valueDigest,
} from "./claude-support.js";
import type { JsonValue } from "./claude-support.js";

const STYLE = "stark-bionic-reading";

interface ClaudeSettings {
  outputStyle?: JsonValue;
}

const readSettings = (
  prepared: PreparedInstallation,
  settingsPath: string,
  settingsBefore: Buffer | null,
): ClaudeSettings | null => {
  try {
    // SAFETY: parseObject establishes a strict JSON object before this narrower property view.
    return (
      settingsBefore ? parseObject(settingsBefore.toString("utf-8"), false) : {}
    ) as ClaudeSettings;
  } catch (error) {
    const duplicate = error instanceof Error && error.message.startsWith("duplicate-key");
    prepared.publicPlan.conflicts.push({
      code: duplicate ? "duplicate-key" : "invalid-json",
      target: settingsPath,
      message: "Claude settings must be valid strict JSON without duplicate keys.",
    });

    return null;
  }
};

interface ClaudeContext {
  settingsPath: string;
  stylePath: string;
  settingsBefore: Buffer | null;
  styleBefore: Buffer | null;
  settings: ClaudeSettings;
}

const restoreSetting = (
  prepared: PreparedInstallation,
  context: ClaudeContext,
  effect: OwnedEffect,
) => {
  // SAFETY: installation state writes this exact object shape for json-value effects.
  const prior = effect.beforeValue as { present?: boolean; value?: JsonValue } | undefined;

  const after = Buffer.from(
    setJsonProperty(
      context.settingsBefore?.toString("utf-8") ?? "{}",
      "outputStyle",
      prior?.present ? prior.value : undefined,
    ),
  );

  prepared.execution.push({
    kind: "write-file",
    path: context.settingsPath,
    before: context.settingsBefore,
    after,
    owned: false,
    region: {
      kind: "json-value",
      beforeDigest: effect.afterDigest,
      afterDigest: effect.beforeDigest,
      beforeValue: effect.afterValue,
      afterValue: effect.beforeValue,
    },
  });
};

const planUninstall = (
  prepared: PreparedInstallation,
  context: ClaudeContext,
  settingEffect: OwnedEffect | undefined,
  styleEffect: OwnedEffect | undefined,
) => {
  if (settingEffect) {
    restoreSetting(prepared, context, settingEffect);
  }

  if (styleEffect && context.styleBefore) {
    prepared.execution.push({
      kind: "write-file",
      path: context.stylePath,
      before: context.styleBefore,
      after: null,
      owned: true,
    });
  }
};

const planInstall = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  context: ClaudeContext,
) => {
  const styleAfter = Buffer.from(
    `---\nname: ${STYLE}\nkeep-coding-instructions: true\n---\n\n${createFallbackPrompt(optionsFor(request))}\n`,
  );

  if (!context.styleBefore?.equals(styleAfter)) {
    prepared.execution.push({
      kind: "write-file",
      path: context.stylePath,
      before: context.styleBefore,
      after: styleAfter,
      owned: true,
    });
  }

  const settingsAfter = Buffer.from(
    setJsonProperty(context.settingsBefore?.toString("utf-8") ?? "{}", "outputStyle", STYLE),
  );

  if (!context.settingsBefore?.equals(settingsAfter)) {
    prepared.execution.push({
      kind: "write-file",
      path: context.settingsPath,
      before: context.settingsBefore,
      after: settingsAfter,
      owned: context.settingsBefore === null,
      region: {
        kind: "json-value",
        beforeDigest: valueDigest(context.settings.outputStyle),
        afterDigest: valueDigest(STYLE),
        beforeValue: {
          present: Object.hasOwn(context.settings, "outputStyle"),
          value: context.settings.outputStyle,
        },
        afterValue: STYLE,
      },
    });
  }
};

const addPublicChanges = (prepared: PreparedInstallation, stylePath: string) => {
  for (const operation of prepared.execution) {
    if (operation.kind === "write-file") {
      prepared.publicPlan.changes.push({
        kind: operation.path === stylePath ? "owned-file" : "json-value",
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview: claudePreview(operation, stylePath),
      });
    }
  }
};

const ownedEffects = (
  recordedState: InstallationState | null,
  settingsPath: string,
  stylePath: string,
) => {
  const effects = recordedState?.effects ?? [];

  const settingEffect = effects.find(
    (effect) => effect.kind === "json-value" && effect.path === settingsPath,
  );

  const styleEffect = effects.find(
    (effect) => effect.kind === "whole-file" && effect.path === stylePath,
  );

  return { settingEffect, styleEffect };
};

const readClaudeContext = async (request: PlanRequest, prepared: PreparedInstallation) => {
  const settingsPath = path.join(request.target.configRoot, "settings.json");
  const stylePath = path.join(request.target.configRoot, "output-styles", `${STYLE}.md`);
  const settingsBefore = await readOptional(settingsPath);
  const settings = readSettings(prepared, settingsPath, settingsBefore);

  return { settingsPath, stylePath, settingsBefore, settings };
};

export const planClaudeCode = async (
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> => {
  const prepared = emptyPrepared(request, "prompt");

  const { settingsPath, stylePath, settingsBefore, settings } = await readClaudeContext(
    request,
    prepared,
  );

  if (!settings) {
    return prepared;
  }

  if (request.workflow !== "uninstall" && conflictingStyle(settings.outputStyle, STYLE)) {
    prepared.publicPlan.conflicts.push({
      code: "style-conflict",
      target: settingsPath,
      message: `Claude currently selects ${String(settings.outputStyle)}. Replacing it with ${STYLE} requires explicit approval.`,
    });

    return prepared;
  }

  const styleBefore = await readOptional(stylePath);
  const context = { settingsPath, stylePath, settingsBefore, styleBefore, settings };

  const { settingEffect, styleEffect } = ownedEffects(recordedState, settingsPath, stylePath);
  const issue = claudeOwnershipConflict(context, settingEffect, styleEffect, STYLE);

  if (issue) {
    prepared.publicPlan.conflicts.push({ code: "owned-content-drift", ...issue });

    return prepared;
  }

  if (request.workflow === "uninstall") {
    planUninstall(prepared, context, settingEffect, styleEffect);
  } else {
    planInstall(prepared, request, context);
  }

  addPublicChanges(prepared, stylePath);

  return prepared;
};
