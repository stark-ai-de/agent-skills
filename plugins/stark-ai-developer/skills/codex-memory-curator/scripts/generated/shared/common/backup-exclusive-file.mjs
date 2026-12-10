import fs from "node:fs";
import path from "node:path";
import { testCheckpoint } from "./backup-cli-support.mjs";
import { writeAndVerifyBackup } from "./backup-write-verification.mjs";

const assertSafeFileName = function assertSafeFileName(name, label) {
  if (!name || name === "." || name === ".." || name.includes(path.sep)) {
    throw new Error(`${label} has an unsafe file segment: ${name}`);
  }
};

export const writeExclusiveFile = function writeExclusiveFile(
  { name, content, expectedHash, label, relativePath },
  taskOwnedFiles,
  checks,
) {
  const { openExclusiveBackup, sameIdentity, statIdentity, sha256 } = checks;

  assertSafeFileName(name, label);

  const parentBefore = fs.statSync(".", { bigint: true });
  const destination = path.resolve(name);
  let descriptor;

  try {
    descriptor = openExclusiveBackup(name, label);
    const before = fs.fstatSync(descriptor, { bigint: true });
    const pathBefore = fs.lstatSync(name, { bigint: true });

    if (!before.isFile() || !sameIdentity(before, pathBefore) || before.size !== 0n) {
      throw new Error(`${label} destination identity was not exclusively created: ${name}`);
    }

    const observation = {
      identity: statIdentity(before),
      path: relativePath,
      sha256: sha256(Buffer.alloc(0)),
      size: 0,
    };

    taskOwnedFiles.set(relativePath, observation);
    testCheckpoint(label === "backup payload" ? "before-destination-write" : "");
    writeAndVerifyBackup(
      { descriptor, destination, before, parentBefore },
      { name, content, expectedHash, label },
      checks,
    );
    observation.sha256 = expectedHash;
    observation.size = content.length;

    return observation;
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }
};
