import path from "node:path";
import {
  backupPlan,
  revalidateBackupPlan,
  openBackupStorage,
  publishBackup,
} from "./backup-runtime.mjs";
import { fail, testCheckpoint } from "./backup-cli-support.mjs";
import { defaultBackupRoot, identityHash } from "./backup-locations.mjs";
import { sanitizeSegment } from "./cli-paths.mjs";
import { reportBackup } from "./backup-output.mjs";

const exactDestination = (file, index) =>
  path.join(
    "exact-includes",
    `${String(index + 1).padStart(3, "0")}-${sanitizeSegment(path.basename(file))}`,
  );

export const planBackup = function planBackup(files, exactMode, destinationFor) {
  const plan = backupPlan(files, exactMode ? exactDestination : destinationFor);
  testCheckpoint("after-source-plan");

  try {
    revalidateBackupPlan(plan);
  } catch (error) {
    fail(`source revalidation failed before backup-root creation: ${error.message}`, 1);
  }

  return plan;
};

export const writeBackup = function writeBackup(plan, options) {
  const { runtime, repo, identity, requestedBackupRoot, backupRootAlias, exactMode } = options;

  const root =
    options.backupRootCandidate ?? requestedBackupRoot ?? defaultBackupRoot(runtime, identity);

  const storage = openBackupStorage(root, repo, options.forbiddenPhysicalRoot);

  const storageLocatorRoot = requestedBackupRoot
    ? path.join("external-root", backupRootAlias)
    : path.join("user-state", "agent-memory-curator-backups", runtime, identityHash(identity));

  const backup = publishBackup(storage, plan, {
    prefix: runtime === "codex" ? "memories.backup" : `.${runtime}-context.backup`,
    storageLocatorRoot,
    mode: exactMode ? "exact" : "legacy",
    repo,
  });

  reportBackup(backup, storage, { exactMode, fileCount: plan.length });
};
