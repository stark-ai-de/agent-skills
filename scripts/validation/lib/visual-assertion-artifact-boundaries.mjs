import fs from "node:fs";
import path from "node:path";
import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts, walkFiles } from "./visual-artifact-walk.mjs";

const checkWalkLimits = (temp, expectFailure) => {
  const limitsRoot = path.join(temp, "walk-limits");
  const nested = path.join(limitsRoot, "one", "two");

  fs.mkdirSync(nested, { recursive: true });
  fs.writeFileSync(path.join(limitsRoot, "a.txt"), "a");
  fs.writeFileSync(path.join(limitsRoot, "b.txt"), "b");
  fs.writeFileSync(path.join(nested, "c.txt"), "c");

  for (const [option, label] of [
    ["maxFiles", "file-count"],
    ["maxEntries", "entry-count"],
    ["maxDepth", "directory-depth"],
  ]) {
    expectFailure(
      () => walkFiles(limitsRoot, () => true, { [option]: 1 }),
      `artifact ${label} limit was not enforced`,
    );
  }

  expectFailure(
    () => listArtifacts(limitsRoot, { maxTotalBytes: 1 }),
    "artifact aggregate-size limit was not enforced",
  );
};

export const checkArtifactDirectory = (temp, outside, expectFailure) => {
  const missingArtifacts = listArtifacts(path.join(temp, "missing-artifacts"));

  if (missingArtifacts.length !== 0) {
    throw new Error("missing artifacts directory produced artifact entries");
  }

  expectFailure(
    () => evaluateAssertion(parseAssertion("artifact_exists: *.svg"), missingArtifacts),
    "missing artifacts directory passed artifact_exists",
  );

  const baseLink = path.join(temp, "artifact-base-link");

  fs.symlinkSync(outside, baseLink, "dir");
  expectFailure(() => listArtifacts(baseLink), "symlinked artifacts base directory was accepted");
  checkWalkLimits(temp, expectFailure);
};

export const checkArtifactFileSymlink = (temp, expectFailure) => {
  const listedArtifacts = listArtifacts(temp);

  if (listedArtifacts.some(({ rel }) => rel === "leak.svg")) {
    throw new Error("artifact listing followed a file symlink");
  }

  expectFailure(
    () => evaluateAssertion(parseAssertion("svg_contains: leak.svg Secret"), listedArtifacts),
    "symlinked SVG passed visual assertions",
  );
};
