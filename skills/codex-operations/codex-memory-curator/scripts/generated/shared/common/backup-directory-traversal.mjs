import fs from "node:fs";
import { writeExclusiveFile } from "./backup-exclusive-file.mjs";

const observeDirectory = function observeDirectory(observations, relativePath, identity) {
  const existing = observations.get(relativePath);

  if (existing && existing !== identity) {
    throw new Error(`backup directory identity changed: ${relativePath}`);
  }

  observations.set(relativePath, identity);
};

const enterTrackedDirectory = function enterTrackedDirectory(
  name,
  relativePath,
  { directoryObservations, directoryStack },
  { enterDirectory, statIdentity },
) {
  const entered = enterDirectory(name, {
    checkpoint: "after-backup-destination-chdir",
    create: true,
    label: "backup destination",
  });

  const identity = statIdentity(entered.stat);

  directoryStack.push({ identity, relativePath });
  observeDirectory(directoryObservations, relativePath, identity);
};

export const ascendToBackupRoot = function ascendToBackupRoot(
  directoryStack,
  backup,
  { sameIdentity, statIdentity },
) {
  while (directoryStack.length > 1) {
    const currentWitness = directoryStack.at(-1);
    const current = fs.statSync(".", { bigint: true });

    if (statIdentity(current) !== currentWitness.identity) {
      throw new Error(`backup traversal identity changed: ${currentWitness.relativePath}`);
    }

    process.chdir("..");
    directoryStack.pop();

    const parentWitness = directoryStack.at(-1);
    const parent = fs.statSync(".", { bigint: true });

    if (statIdentity(parent) !== parentWitness.identity) {
      throw new Error(`backup parent identity changed: ${parentWitness.relativePath || "."}`);
    }
  }

  if (!sameIdentity(fs.statSync(".", { bigint: true }), backup.stat)) {
    throw new Error(`could not return to anchored backup root: ${backup.path}`);
  }
};

export const writeBackupPayload = function writeBackupPayload(entry, backup, observations, checks) {
  const { directoryObservations, directoryStack, taskOwnedFiles } = observations;
  const { enterDirectory, sameIdentity, statIdentity } = checks;
  const parts = entry.destination.split("/");
  const name = parts.pop();
  let relativeDirectory = "";

  try {
    for (const component of parts) {
      relativeDirectory = relativeDirectory ? `${relativeDirectory}/${component}` : component;
      enterTrackedDirectory(
        component,
        relativeDirectory,
        { directoryObservations, directoryStack },
        { enterDirectory, statIdentity },
      );
    }

    writeExclusiveFile(
      {
        name,
        content: entry.content,
        expectedHash: entry.sha256,
        label: "backup payload",
        relativePath: entry.destination,
      },
      taskOwnedFiles,
      checks,
    );
  } finally {
    ascendToBackupRoot(directoryStack, backup, { sameIdentity, statIdentity });
  }
};
