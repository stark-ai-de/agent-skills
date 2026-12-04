import { readFile } from "node:fs/promises";
import path from "node:path";
import { CorruptStateError } from "./corrupt-state-error.js";
import { statePath } from "./state-paths.js";
import { stateHeader, stateSchema } from "./state-schema.js";
import type { InstallationState, OwnedEffect } from "./state-types.js";
import type { Target } from "./target-types.js";
import { UnsupportedStateSchemaError } from "./unsupported-state-schema-error.js";

export const RUNTIME_VERSION = "0.1.0";

const owned = (effect: OwnedEffect, state: InstallationState) => {
  if (effect.kind === "pi-package") {
    return (
      state.target.agent === "pi" &&
      [
        `npm:@stark-ai-de/bionic-reading@${state.installerVersion}`,
        `npm:@stark-ai/bionic-reading@${state.installerVersion}`,
      ].includes(effect.path)
    );
  }

  const relative = path.relative(state.target.configRoot, effect.path);

  return (
    path.isAbsolute(effect.path) &&
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
};

const decode = (source: string) => {
  try {
    return JSON.parse(source);
  } catch {
    throw new CorruptStateError("Bionic Reading ownership state is not valid JSON.");
  }
};

const parseState = (source: string, expected: Target): InstallationState => {
  const document = decode(source);
  const header = stateHeader.safeParse(document);

  if (!header.success) {
    throw new CorruptStateError("Invalid ownership state header.");
  }

  if (header.data.schemaVersion !== 1) {
    throw new UnsupportedStateSchemaError(String(header.data.schemaVersion));
  }

  const parsed = stateSchema.safeParse(document);

  if (!parsed.success) {
    throw new CorruptStateError("Invalid installation ownership data.");
  }

  const state = parsed.data;

  if (
    state.target.agent !== expected.agent ||
    path.resolve(state.target.configRoot) !== path.resolve(expected.configRoot)
  ) {
    throw new CorruptStateError("Ownership state belongs to another profile.");
  }

  if (!state.effects.every((effect) => owned(effect, state))) {
    throw new CorruptStateError("Invalid installation effect target.");
  }

  return state;
};

export const readState = async (target: Target): Promise<InstallationState | null> => {
  try {
    return parseState(await readFile(statePath(target), "utf-8"), target);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
};
