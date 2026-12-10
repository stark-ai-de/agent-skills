import fs from "node:fs";
import path from "node:path";
import {
  assertPrivateDestinationParentStable,
  assertDestinationAbsent,
  inspectPublishedDestination,
  directoryIdentityMatches,
} from "./smoke-destination-identity.mjs";

const prepareStagingDestination = function prepareStagingDestination(stagingRoot, candidatePath) {
  const components = candidatePath.split("/");
  let parentRoot = stagingRoot;

  for (const component of components.slice(0, -1)) {
    parentRoot = path.join(parentRoot, component);

    try {
      fs.mkdirSync(parentRoot, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== "EEXIST") {
        throw error;
      }
    }

    const stat = fs.lstatSync(parentRoot);

    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(`Clean-copy staging path is not a directory: ${candidatePath}`);
    }

    fs.chmodSync(parentRoot, 0o700);
  }

  return path.join(parentRoot, components.at(-1));
};

export const cleanupCopyArtifacts = function cleanupCopyArtifacts(
  stagingRoot,
  destinationParent,
  publication,
) {
  const { destinationRoot } = destinationParent;
  assertPrivateDestinationParentStable(destinationParent);

  if (publication && directoryIdentityMatches(destinationRoot, publication)) {
    assertDestinationAbsent(stagingRoot);
    assertPrivateDestinationParentStable(destinationParent);
    fs.renameSync(destinationRoot, stagingRoot);
    assertPrivateDestinationParentStable(destinationParent);

    if (!directoryIdentityMatches(stagingRoot, publication)) {
      throw new Error("Clean-copy published destination changed during atomic unpublication.");
    }
  }

  assertPrivateDestinationParentStable(destinationParent);

  if (!publication || directoryIdentityMatches(stagingRoot, publication)) {
    fs.rmSync(stagingRoot, { force: true, recursive: true });
    assertPrivateDestinationParentStable(destinationParent);
  }

  assertPrivateDestinationParentStable(destinationParent);
};

export const writeCandidateSnapshot = function writeCandidateSnapshot(stagingRoot, snapshot) {
  const destination = prepareStagingDestination(stagingRoot, snapshot.candidatePath);

  fs.writeFileSync(destination, snapshot.contents, { flag: "wx", mode: snapshot.mode });
  fs.chmodSync(destination, snapshot.mode);
};

export const publishCandidateTree = function publishCandidateTree(
  stagingRoot,
  destinationParent,
  publication,
  testOnlyOnSnapshotEvent,
) {
  const { destinationRoot } = destinationParent;

  testOnlyOnSnapshotEvent?.({
    candidatePath: null,
    pass: null,
    phase: "publication",
    source: destinationRoot,
    stage: "before-destination-publication",
    stagingRoot,
  });
  assertPrivateDestinationParentStable(destinationParent);
  assertDestinationAbsent(destinationRoot);
  assertPrivateDestinationParentStable(destinationParent);
  publication.identity = inspectPublishedDestination(stagingRoot);
  fs.renameSync(stagingRoot, destinationRoot);
  assertPrivateDestinationParentStable(destinationParent);

  if (!directoryIdentityMatches(destinationRoot, publication.identity)) {
    throw new Error("Clean-copy published destination changed during publication.");
  }

  testOnlyOnSnapshotEvent?.({
    candidatePath: null,
    pass: null,
    phase: "publication",
    source: destinationRoot,
    stage: "after-destination-publication",
    stagingRoot,
  });
  assertPrivateDestinationParentStable(destinationParent);

  if (!directoryIdentityMatches(destinationRoot, publication.identity)) {
    throw new Error("Clean-copy published destination changed after publication.");
  }
};
