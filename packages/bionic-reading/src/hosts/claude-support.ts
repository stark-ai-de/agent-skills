import type { WriteFileOperation } from "../install/operation-types.js";
import type { OwnedEffect } from "../install/state-types.js";
import { digest } from "../install/edits.js";
import { parseObject } from "../install/json.js";
import type { JsonValue } from "../install/json.js";
import type { Conflict } from "../install/plan-types.js";
import { z } from "zod/v4";
import { CorruptStateError } from "../install/corrupt-state-error.js";

const priorSetting = z.discriminatedUnion("present", [
  z.object({ present: z.literal(false) }),
  z.object({ present: z.literal(true), value: z.json() }),
]);

const isPriorSetting = (value: unknown): value is z.infer<typeof priorSetting> =>
  priorSetting.safeParse(value).success;

export const parsePriorClaudeValue = (
  effect: Pick<OwnedEffect, "beforeValue">,
): JsonValue | undefined => {
  const value = effect.beforeValue;

  if (!isPriorSetting(value)) {
    throw new CorruptStateError("The recorded Claude setting cannot be safely restored.");
  }

  return value.present ? value.value : undefined;
};

export const valueDigest = (value: JsonValue | undefined): string => {
  const result = digest(Buffer.from(JSON.stringify({ value })));

  if (result === null || result === "") {
    throw new Error("Unable to digest Claude setting value");
  }

  return result;
};

export const conflictingStyle = (
  value: JsonValue | undefined,
  managedStyle: string,
): value is string => typeof value === "string" && !new Set(["default", managedStyle]).has(value);

export const claudeOwnershipConflict = (
  context: {
    settingsPath: string;
    stylePath: string;
    styleBefore: Buffer | null;
    settings: { outputStyle?: JsonValue };
  },
  setting: OwnedEffect | undefined,
  style: OwnedEffect | undefined,
  managedStyle: string,
): Pick<Conflict, "target" | "message"> | undefined => {
  if (digest(context.styleBefore) !== (style?.afterDigest ?? null)) {
    return {
      target: context.stylePath,
      message:
        "The Claude style file differs from the recorded installation. Preserve the current file and reconcile the style before retrying.",
    };
  }

  if (
    (!setting && context.settings.outputStyle === managedStyle) ||
    (setting && context.settings.outputStyle !== setting.afterValue)
  ) {
    return {
      target: context.settingsPath,
      message: "The selected Claude output style differs from the recorded ownership.",
    };
  }

  return undefined;
};

export const claudePreview = (operation: WriteFileOperation, stylePath: string): string => {
  if (operation.path === stylePath) {
    return operation.after?.toString("utf-8") ?? "Remove the owned Claude output style";
  }

  const after = operation.after ? parseObject(operation.after.toString("utf-8"), false) : {};

  return Object.hasOwn(after, "outputStyle")
    ? `Set outputStyle to ${JSON.stringify(after.outputStyle)}`
    : "Remove the owned outputStyle key";
};
