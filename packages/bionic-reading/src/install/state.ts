import { readFile } from "node:fs/promises";
import { CorruptStateError } from "./corrupt-state-error.js";
import { statePath } from "./state-paths.js";
import type { InstallationState } from "./state-types.js";
import type { Target } from "./target-types.js";
import { UnsupportedStateSchemaError } from "./unsupported-state-schema-error.js";

export const RUNTIME_VERSION = "0.1.0";

const parseState = (source: string): InstallationState => {
  let parsed: unknown;

  try {
    parsed = JSON.parse(source);
  } catch {
    throw new CorruptStateError("Bionic Reading ownership state is not valid JSON.");
  }

  if (parsed === null) {
    throw new CorruptStateError("Bionic Reading ownership state is not an object.");
  }

  // SAFETY: Required fields are checked below before returning the domain type.
  const record = parsed as { schemaVersion?: unknown; effects?: unknown };

  if (record.schemaVersion !== 1) {
    throw new UnsupportedStateSchemaError(String(record.schemaVersion));
  }

  if (!Array.isArray(record.effects)) {
    throw new CorruptStateError("Bionic Reading ownership state has no valid effects inventory.");
  }

  // SAFETY: Schema version and required effects inventory were validated above.
  return record as InstallationState;
};

export const readState = async (target: Target): Promise<InstallationState | null> => {
  try {
    return parseState(await readFile(statePath(target), "utf-8"));
  } catch (error) {
    // SAFETY: Node filesystem errors expose `code`; unexpected errors are rethrown.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }

    throw error;
  }
};
