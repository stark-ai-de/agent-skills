import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { emptyPrepared, optionsFor } from "./shared.js";
import { planPiPackage } from "./pi-operation.js";
import { PI_PACKAGE } from "./pi-packages.js";

const planOptions = (
  prepared: PreparedInstallation,
  optionsPath: string,
  before: Buffer | null,
) => {
  const { request } = prepared;

  const after =
    request.workflow === "uninstall"
      ? null
      : Buffer.from(`${JSON.stringify({ enabled: true, ...optionsFor(request) }, null, 2)}\n`);

  if (digest(after) !== digest(before)) {
    prepared.execution.push({ kind: "write-file", path: optionsPath, before, after, owned: true });
  }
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
        target: PI_PACKAGE,
        beforeDigest: null,
        afterDigest: null,
        preview: [operation.executable, ...operation.args].join(" "),
      };

const optionsDrifted = (
  state: InstallationState | null,
  file: string,
  before: Buffer | null,
  removing: boolean,
) => {
  const owned = state?.effects.find(
    (effect) => effect.kind === "whole-file" && effect.path === file,
  );

  return !(removing && before === null) && digest(before) !== (owned?.afterDigest ?? null);
};

export const planPi = async (
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> => {
  const prepared = emptyPrepared(request, "renderer");
  const optionsPath = path.join(request.target.configRoot, "bionic-reading.json");
  const before = await readOptional(optionsPath);

  if (optionsDrifted(recordedState, optionsPath, before, request.workflow === "uninstall")) {
    prepared.publicPlan.conflicts.push({
      code: "owned-content-drift",
      target: optionsPath,
      message: "The current Pi options do not match an owned installation.",
    });

    return prepared;
  }

  const { conflict, operation } = await planPiPackage(request, recordedState);

  if (conflict) {
    prepared.publicPlan.conflicts.push(conflict);

    return prepared;
  }

  planOptions(prepared, optionsPath, before);

  if (operation) {
    prepared.execution.push(operation);
  }

  prepared.publicPlan.changes.push(...prepared.execution.map(publicChange));

  return prepared;
};
