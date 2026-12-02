import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { emptyPrepared, optionsFor } from "./shared.js";
import { RUNTIME_VERSION } from "../install/state.js";

const PACKAGE = "@stark-ai/bionic-reading";

const addUninstallOperations = (
  prepared: PreparedInstallation,
  context: {
    request: PlanRequest;
    state: InstallationState | null;
    optionsPath: string;
    before: Buffer | null;
  },
): boolean => {
  const source = context.state?.effects.find((effect) => effect.kind === "pi-package")?.path;

  if (!source) {
    prepared.publicPlan.conflicts.push({
      code: "missing-native-source",
      target: PACKAGE,
      message: "The exact owned Pi package source is missing from installation state.",
    });

    return false;
  }

  if (context.before) {
    prepared.execution.push({
      kind: "write-file",
      path: context.optionsPath,
      before: context.before,
      after: null,
      owned: true,
    });
  }

  prepared.execution.push({
    kind: "process",
    executable: "pi",
    args: ["remove", source],
    cwd: context.request.target.configRoot,
    compensateArgs: ["install", source],
  });

  return true;
};

const addInstallOperations = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  optionsPath: string,
  before: Buffer | null,
) => {
  const source = `npm:${PACKAGE}@${RUNTIME_VERSION}`;

  const after = Buffer.from(
    `${JSON.stringify({ enabled: true, ...optionsFor(request) }, null, 2)}\n`,
  );

  if (!before?.equals(after)) {
    prepared.execution.push({ kind: "write-file", path: optionsPath, before, after, owned: true });
  }

  prepared.execution.push({
    kind: "process",
    executable: "pi",
    args: ["install", source],
    cwd: request.target.configRoot,
    compensateArgs: ["remove", source],
  });
};

const publicChange = (operation: PreparedInstallation["execution"][number]) =>
  operation.kind === "write-file"
    ? {
        kind: "owned-file" as const,
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview: operation.after?.toString("utf-8") ?? "Remove owned options",
      }
    : {
        kind: "pi-package" as const,
        target: PACKAGE,
        beforeDigest: null,
        afterDigest: null,
        preview: [operation.executable, ...operation.args].join(" "),
      };

const optionsDrifted = (state: InstallationState | null, file: string, before: Buffer | null) => {
  const owned = state?.effects.find(
    (effect) => effect.kind === "whole-file" && effect.path === file,
  );

  return before !== null && digest(before) !== owned?.afterDigest;
};

export const planPi = async (
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> => {
  const prepared = emptyPrepared(request, "renderer");
  const optionsPath = path.join(request.target.configRoot, "bionic-reading.json");
  const before = await readOptional(optionsPath);

  if (optionsDrifted(recordedState, optionsPath, before)) {
    prepared.publicPlan.conflicts.push({
      code: "owned-content-drift",
      target: optionsPath,
      message: "The current Pi options do not match an owned installation.",
    });

    return prepared;
  }

  if (request.workflow === "uninstall" && !recordedState) {
    return prepared;
  }

  if (request.workflow === "uninstall") {
    if (!addUninstallOperations(prepared, { request, state: recordedState, optionsPath, before })) {
      return prepared;
    }
  } else {
    addInstallOperations(prepared, request, optionsPath, before);
  }

  prepared.publicPlan.changes.push(...prepared.execution.map(publicChange));

  return prepared;
};
