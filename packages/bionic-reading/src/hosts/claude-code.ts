import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import { parseObject, setJsonValue } from "../install/json.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { InstallationState, OwnedEffect } from "../install/state-types.js";
import { createFallbackPrompt } from "../prompt.js";
import { emptyPrepared, optionsFor } from "./shared.js";
import { conflictingStyle, valueDigest } from "./claude-support.js";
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

const addDrift = (prepared: PreparedInstallation, target: string, message: string) => {
  prepared.publicPlan.conflicts.push({ code: "owned-content-drift", target, message });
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
    setJsonValue(
      context.settingsBefore?.toString("utf-8") ?? "{}",
      ["outputStyle"],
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

const uninstallDrift = (
  prepared: PreparedInstallation,
  context: ClaudeContext,
  settingEffect: OwnedEffect | undefined,
  styleEffect: OwnedEffect | undefined,
) => {
  if (settingEffect && context.settings.outputStyle !== settingEffect.afterValue) {
    addDrift(
      prepared,
      context.settingsPath,
      "The selected Claude output style changed after installation.",
    );

    return true;
  }

  if (styleEffect && digest(context.styleBefore) !== styleEffect.afterDigest) {
    addDrift(
      prepared,
      context.stylePath,

      "The owned Claude output style file was edited after installation.",
    );

    return true;
  }

  return false;
};

const planUninstall = (
  prepared: PreparedInstallation,
  context: ClaudeContext & { state: InstallationState | null },
) => {
  const settingEffect = context.state?.effects.find(
    (effect) => effect.kind === "json-value" && effect.path === context.settingsPath,
  );

  const styleEffect = context.state?.effects.find(
    (effect) => effect.kind === "whole-file" && effect.path === context.stylePath,
  );

  if (uninstallDrift(prepared, context, settingEffect, styleEffect)) {
    return;
  }

  if (settingEffect) {
    restoreSetting(prepared, context, settingEffect);
  }

  if (context.styleBefore) {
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
    setJsonValue(context.settingsBefore?.toString("utf-8") ?? "{}", ["outputStyle"], STYLE),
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
        preview:
          operation.path === stylePath
            ? "Install owned output style"
            : `Set outputStyle to ${STYLE}`,
      });
    }
  }
};

export const planClaudeCode = async (
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> => {
  const prepared = emptyPrepared(request, "prompt");
  const settingsPath = path.join(request.target.configRoot, "settings.json");
  const stylePath = path.join(request.target.configRoot, "output-styles", `${STYLE}.md`);
  const settingsBefore = await readOptional(settingsPath);
  const settings = readSettings(prepared, settingsPath, settingsBefore);

  if (!settings) {
    return prepared;
  }

  if (request.workflow !== "uninstall" && conflictingStyle(settings.outputStyle, STYLE)) {
    prepared.publicPlan.conflicts.push({
      code: "style-conflict",
      target: settingsPath,
      message: `The active output style is ${String(settings.outputStyle)}; explicit replacement approval is required.`,
    });

    return prepared;
  }

  const styleBefore = await readOptional(stylePath);
  const context = { settingsPath, stylePath, settingsBefore, styleBefore, settings };

  if (request.workflow === "uninstall") {
    planUninstall(prepared, { ...context, state: recordedState });
  } else {
    planInstall(prepared, request, context);
  }

  addPublicChanges(prepared, stylePath);

  return prepared;
};
