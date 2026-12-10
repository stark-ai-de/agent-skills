import { writeFile } from "node:fs/promises";
import { prepareRuntimeRoot } from "./private-storage.js";
import { prepareStateDirectory } from "./state-directories.js";
import { atomicWrite } from "./file-operations.js";
import { digest } from "./edits.js";
import { journalPath, recoveryPath } from "./state-paths.js";
import type { PreparedInstallation, PreparedOperation } from "./operation-types.js";

export const recordRecovery = async (prepared: PreparedInstallation): Promise<string> => {
  const { target } = prepared.publicPlan;
  const recovery = recoveryPath(target, prepared.publicPlan.planId);

  const recoveryCopy = {
    schemaVersion: 1,
    planId: prepared.publicPlan.planId,
    files: prepared.execution
      .filter(
        (operation): operation is Extract<PreparedOperation, { kind: "write-file" }> =>
          operation.kind === "write-file",
      )
      .map((operation) => ({
        path: operation.path,
        beforeBase64: operation.before?.toString("base64") ?? null,
      })),
  };

  await prepareRuntimeRoot();
  await writeFile(recovery, `${JSON.stringify(recoveryCopy, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });

  const journal = {
    schemaVersion: 1,
    planId: prepared.publicPlan.planId,
    recovery,
    operations: prepared.execution.map((operation) =>
      operation.kind === "write-file"
        ? {
            kind: operation.kind,
            path: operation.path,
            beforeDigest: digest(operation.before),
            afterDigest: digest(operation.after),
          }
        : {
            kind: operation.kind,
            executable: operation.executable,
            args: operation.args,
            compensateArgs: operation.compensateArgs,
          },
    ),
  };

  try {
    await prepareStateDirectory(target);
    await atomicWrite(journalPath(target), Buffer.from(`${JSON.stringify(journal, null, 2)}\n`));
  } catch (error) {
    await atomicWrite(recovery, null);
    throw error;
  }

  return recovery;
};
