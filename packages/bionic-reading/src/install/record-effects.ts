import { digest, readOptional } from "./edits.js";
import { statePath } from "./state-paths.js";
import { RUNTIME_VERSION } from "./state.js";
import type { InstallationState } from "./state-types.js";
import type { PreparedInstallation, PreparedOperation } from "./operation-types.js";

const ownedEffect = (operation: PreparedOperation) => {
  if (operation.kind === "process") {
    return {
      kind: "pi-package" as const,
      path: operation.args.at(-1) ?? "",
      beforeDigest: null,
      afterDigest: null,
    };
  }

  if (operation.region) {
    return { ...operation.region, path: operation.path };
  }

  return {
    kind: "whole-file" as const,
    path: operation.path,
    beforeDigest: digest(operation.before),
    afterDigest: digest(operation.after),
  };
};

export const recordEffects = async (
  prepared: PreparedInstallation,
  existing: InstallationState | null,
): Promise<void> => {
  const effects = prepared.execution.map(ownedEffect);

  const replacesPackage = effects.some((effect) => effect.kind === "pi-package");

  const retained = (existing?.effects ?? []).filter(
    (effect) => effect.kind !== "pi-package" || !replacesPackage,
  );

  const mergedEffects = new Map(
    retained.map((effect) => [`${effect.kind}:${effect.path}`, effect]),
  );

  for (const effect of effects) {
    mergedEffects.set(`${effect.kind}:${effect.path}`, effect);
  }

  const state: InstallationState = {
    schemaVersion: 1,
    installerVersion: RUNTIME_VERSION,
    target: prepared.request.target,
    strategy: prepared.publicPlan.strategy,
    options: prepared.publicPlan.effectiveOptions,
    effects: [...mergedEffects.values()],
    status: "installed",
  };

  const file = statePath(prepared.request.target);
  const before = await readOptional(file);

  const after =
    prepared.request.workflow === "uninstall"
      ? null
      : Buffer.from(`${JSON.stringify(state, null, 2)}\n`);

  prepared.execution.push({ kind: "write-file", path: file, before, after, owned: true });
  prepared.publicPlan.changes.push({
    kind: "owned-file",
    target: file,
    beforeDigest: digest(before),
    afterDigest: digest(after),
    preview:
      prepared.request.workflow === "uninstall"
        ? "Remove ownership state"
        : "Record Bionic Reading ownership metadata",
  });
};
