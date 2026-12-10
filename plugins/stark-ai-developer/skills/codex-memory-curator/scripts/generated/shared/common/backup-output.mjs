import path from "node:path";
import { output } from "./backup-cli-support.mjs";

export const reportBackup = function reportBackup(backup, storage, { exactMode, fileCount }) {
  output(`Backup created at ${backup.backupDir}`);
  output(`Backup ID: ${backup.backupId}`);
  output(`Backup storage root: ${storage.path}`);
  output(`Backup storage locator: ${backup.storageLocator}`);
  output("Backup storage policy: outside-git-worktree");
  output(`Backup mode: ${exactMode ? "exact" : "legacy"}`);
  output(`Files backed up: ${fileCount}`);
  output(`Exact includes backed up: ${exactMode ? fileCount : 0}`);
  output(`Manifest: ${path.join(backup.backupDir, "backup-manifest.json")}`);
};
