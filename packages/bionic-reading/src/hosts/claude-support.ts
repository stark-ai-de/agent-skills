import type { Conflict } from "../install/plan-types.js";
import type { WriteFileOperation } from "../install/operation-types.js";
import type { OwnedEffect } from "../install/state-types.js";
import { digest } from "../install/edits.js";

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export const valueDigest = (value: JsonValue | undefined): string => {
  const result = digest(Buffer.from(JSON.stringify({ value })));

  if (!result) {
    throw new Error("Unable to digest Claude setting value");
  }

  return result;
};

export const conflictingStyle = (value: JsonValue | undefined, managedStyle: string): boolean => {
  const selected =
    Object.prototype.toString.call(value) === "[object String]" ? String(value) : null;

  return selected !== null && !new Set(["default", managedStyle]).has(selected);
};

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
};

export const claudePreview = (operation: WriteFileOperation, stylePath: string): string => {
  if (operation.path === stylePath) {
    return operation.after?.toString("utf-8") ?? "Remove the owned Claude output style";
  }

  const after = operation.after && JSON.parse(operation.after.toString("utf-8"));

  return Object.hasOwn(after ?? {}, "outputStyle")
    ? `Set outputStyle to ${JSON.stringify(after.outputStyle)}`
    : "Remove the owned outputStyle key";
};
