import { readOptional } from "./edits.js";
import type { WriteFileOperation } from "./operation-types.js";
import type { InstallationState, OperationReceipt } from "./state-types.js";
import { readState } from "./state.js";
import { statePath } from "./state-paths.js";
import { atomicWrite } from "./file-operations.js";
import type { Target } from "./target-types.js";

export const removalActions = (directory: string, source: string): string[] => [
  `When Pi is available, set PI_CODING_AGENT_DIR to ${JSON.stringify(directory)} and run pi remove ${source}.`,
  "Run bionic-reading uninstall again with the same --agent pi and --config-root to finish cleanup.",
];

export const retainPiDeclaration = async (
  target: Target,
  source: string,
): Promise<WriteFileOperation> => {
  const state = await readState(target);

  const remaining = state?.effects.filter(
    (effect) => effect.kind === "pi-package" && effect.path === source,
  );

  if (!state || remaining?.length !== 1) {
    throw new Error("Cannot verify ownership of the remaining Pi declaration.");
  }

  const file = statePath(target);
  const before = await readOptional(file);

  const after = Buffer.from(
    `${JSON.stringify({ ...state, status: "pending", effects: remaining }, null, 2)}\n`,
  );

  await atomicWrite(file, after);

  return { kind: "write-file", owned: true, path: file, before, after };
};

const pendingDeclaration = (state: InstallationState | null) =>
  state?.status === "pending"
    ? state.effects.find((effect) => effect.kind === "pi-package")
    : undefined;

export const diagnosePiInstallation = (
  result: OperationReceipt,
  state: InstallationState | null,
  hasPackage: boolean,
): OperationReceipt => {
  if (result.target.agent !== "pi") {
    return result;
  }

  const failedArtifact = result.conflicts.some((conflict) =>
    ["owned-content-drift", "package-declaration-conflict", "package-declaration-drift"].includes(
      conflict.code,
    ),
  );

  if (failedArtifact) {
    return { ...result, verification: { ...result.verification, artifact: "fail" as const } };
  }

  const declaration = pendingDeclaration(state);

  if (!declaration || result.conflicts.length) {
    return result;
  }

  const actions = removalActions(result.target.configRoot, declaration.path);

  return {
    ...result,
    status: "partial" as const,
    verification: { ...result.verification, artifact: "not-run" as const },
    nextActions: hasPackage ? actions : actions.slice(1),
  };
};
