import { readOptional } from "./edits.js";
import type { WriteFileOperation } from "./operation-types.js";
import type { InstallationState, OperationReceipt } from "./state-types.js";
import { readState } from "./state.js";
import { statePath } from "./state-paths.js";
import { atomicWrite } from "./file-operations.js";
import type { Target } from "./target-types.js";

export const removalActions = (directory: string, source: string) => [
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

export const diagnosePiRemoval = (
  result: OperationReceipt,
  state: InstallationState | null,
  hasPackage: boolean,
) => {
  const declaration = state?.effects.find((effect) => effect.kind === "pi-package");

  if (!declaration || result.conflicts.length) {
    return result;
  }

  const actions = removalActions(result.target.configRoot, declaration.path);

  if (state?.status === "pending") {
    return {
      ...result,
      status: "partial" as const,
      verification: { ...result.verification, artifact: "not-run" as const },
      nextActions: hasPackage ? actions : actions.slice(1),
    };
  }

  if (!hasPackage) {
    return {
      ...result,
      status: "conflict" as const,
      verification: { ...result.verification, artifact: "fail" as const },
      conflicts: [
        {
          code: "package-declaration-drift",
          target: result.target.configRoot,
          message: "The recorded Pi package declaration is missing.",
        },
      ],
      nextActions: actions.slice(1),
    };
  }

  return result;
};
