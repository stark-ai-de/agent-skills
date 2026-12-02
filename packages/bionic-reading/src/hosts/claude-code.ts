import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { createFallbackPrompt } from "../prompt.js";
import { parseObject, setJsonValue } from "../install/json.js";
import { emptyPrepared, optionsFor } from "./shared.js";

const STYLE = "stark-bionic-reading";

function valueDigest(value: unknown): string {
  return digest(Buffer.from(JSON.stringify({ value })))!;
}

export async function planClaudeCode(
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "prompt");
  const settingsPath = path.join(request.target.configRoot, "settings.json");
  const stylePath = path.join(request.target.configRoot, "output-styles", `${STYLE}.md`);
  const settingsBefore = await readOptional(settingsPath);
  let settings: Record<string, unknown> = {};

  try {
    settings = settingsBefore ? parseObject(settingsBefore.toString("utf-8"), false) : {};
  } catch (error) {
    prepared.publicPlan.conflicts.push({
      code:
        error instanceof Error && error.message.startsWith("duplicate-key")
          ? "duplicate-key"
          : "invalid-json",
      target: settingsPath,
      message: "Claude settings must be valid strict JSON without duplicate keys.",
    });

    return prepared;
  }

  if (
    request.workflow !== "uninstall" &&
    typeof settings.outputStyle === "string" &&
    settings.outputStyle !== "default" &&
    settings.outputStyle !== STYLE
  ) {
    prepared.publicPlan.conflicts.push({
      code: "style-conflict",
      target: settingsPath,
      message: `The active output style is ${settings.outputStyle}; explicit replacement approval is required.`,
    });

    return prepared;
  }

  const styleBefore = await readOptional(stylePath);

  if (request.workflow === "uninstall") {
    const settingEffect = recordedState?.effects.find(
      (effect) => effect.kind === "json-value" && effect.path === settingsPath,
    );

    const styleEffect = recordedState?.effects.find(
      (effect) => effect.kind === "whole-file" && effect.path === stylePath,
    );

    if (settingEffect && settings.outputStyle !== settingEffect.afterValue) {
      prepared.publicPlan.conflicts.push({
        code: "owned-content-drift",
        target: settingsPath,
        message: "The selected Claude output style changed after installation.",
      });

      return prepared;
    }

    if (styleEffect && digest(styleBefore) !== styleEffect.afterDigest) {
      prepared.publicPlan.conflicts.push({
        code: "owned-content-drift",
        target: stylePath,
        message: "The owned Claude output style file was edited after installation.",
      });

      return prepared;
    }

    if (settingEffect) {
      const prior = settingEffect.beforeValue as { present?: boolean; value?: unknown } | undefined;

      const after = Buffer.from(
        setJsonValue(
          settingsBefore?.toString("utf-8") ?? "{}",
          ["outputStyle"],
          prior?.present ? prior.value : undefined,
        ),
      );

      prepared.execution.push({
        kind: "write-file",
        path: settingsPath,
        before: settingsBefore,
        after,
        owned: false,
        region: {
          kind: "json-value",
          beforeDigest: settingEffect.afterDigest,
          afterDigest: settingEffect.beforeDigest,
          beforeValue: settingEffect.afterValue,
          afterValue: settingEffect.beforeValue,
        },
      });
    }

    if (styleBefore)
      {prepared.execution.push({
        kind: "write-file",
        path: stylePath,
        before: styleBefore,
        after: null,
        owned: true,
      });}
  } else {
    const styleAfter = Buffer.from(
      `---\nname: ${STYLE}\nkeep-coding-instructions: true\n---\n\n${createFallbackPrompt(optionsFor(request))}\n`,
    );

    if (!styleBefore?.equals(styleAfter))
      {prepared.execution.push({
        kind: "write-file",
        path: stylePath,
        before: styleBefore,
        after: styleAfter,
        owned: true,
      });}
    const settingsAfter = Buffer.from(
      setJsonValue(settingsBefore?.toString("utf-8") ?? "{}", ["outputStyle"], STYLE),
    );

    if (!settingsBefore?.equals(settingsAfter))
      {prepared.execution.push({
        kind: "write-file",
        path: settingsPath,
        before: settingsBefore,
        after: settingsAfter,
        owned: settingsBefore === null,
        region: {
          kind: "json-value",
          beforeDigest: valueDigest(settings.outputStyle),
          afterDigest: valueDigest(STYLE),
          beforeValue: {
            present: Object.hasOwn(settings, "outputStyle"),
            value: settings.outputStyle,
          },
          afterValue: STYLE,
        },
      });}
  }

  for (const operation of prepared.execution)
    {if (operation.kind === "write-file")
      prepared.publicPlan.changes.push({
        kind: operation.path === stylePath ? "owned-file" : "json-value",
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview:
          operation.path === stylePath
            ? "Install owned output style"
            : `Set outputStyle to ${STYLE}`,
      });}
  return prepared;
}
