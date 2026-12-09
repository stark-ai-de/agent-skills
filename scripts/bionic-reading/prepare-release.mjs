import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { extractChangelogReleaseNotes } from "../lib/release-changelog.mjs";
import {
  git,
  planRuntimeRelease,
  readAt,
  readReleaseSource,
  runtimeVersion,
} from "./release-plan.mjs";
import { verifyQualification } from "./release-qualification.mjs";

const packageName = "@stark-ai-de/bionic-reading";
const repositoryUrl = "git+https://github.com/stark-ai-de/agent-skills.git";

const checkAdmission = (pkg, version) => {
  assert.equal(pkg.name, packageName, "Unexpected runtime package name");
  assert.equal(pkg.version, version, "Unexpected runtime package version");
  assert.equal(pkg.private, false, "Runtime requires explicit public admission (private: false)");
  assert.equal(
    pkg.repository?.url,
    repositoryUrl,
    "Runtime must identify its npm trusted publisher repository",
  );
};

const packedFile = (bytes, file) =>
  execFileSync("tar", ["-xOzf", "-", "--", `package/${file}`], {
    input: bytes,
    encoding: "utf-8",
  });

const verifiedMatrix = ({ root, commit, version, artifact, expectedDigest }) => {
  const bytes = fs.readFileSync(artifact);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  assert.equal(sha256, expectedDigest, "Packed runtime digest differs from approved artifact");
  checkAdmission(JSON.parse(packedFile(bytes, "package.json")), version);
  assert.equal(
    runtimeVersion(packedFile(bytes, "dist/install/state.js")),
    version,
    "Packed runtime version differs from manifest",
  );
  const matrix = JSON.parse(readAt(root, commit, "packages/bionic-reading/compatibility.json"));
  assert.deepEqual(
    JSON.parse(packedFile(bytes, "compatibility.json")),
    matrix,
    "Packed compatibility differs from tagged source",
  );

  return matrix;
};

export const prepareRuntimeRelease = ({
  root,
  commit,
  version,
  tag,
  artifact,
  expectedDigest,
  evidenceCommit,
}) => {
  const source = readReleaseSource({ root, commit, version });
  assert.equal(tag, `bionic-reading-v${version}`, "Expected the exact component tag");
  assert.equal(
    git(root, "rev-parse", `refs/tags/${tag}^{commit}`).trim(),
    commit,
    "Tag differs from source commit",
  );
  checkAdmission(JSON.parse(source.manifest), version);
  assert.ok(
    extractChangelogReleaseNotes(source.changelog, version),
    "Component release notes required",
  );
  const matrix = verifiedMatrix({ root, commit, version, artifact, expectedDigest });

  const identity = {
    schemaVersion: 1,
    package: packageName,
    version,
    tag,
    commit,
    sha256: expectedDigest,
  };

  const qualification = verifyQualification(
    { root, evidenceCommit, commit, sha256: expectedDigest },
    identity,
    matrix,
  );

  return { ...identity, ...qualification };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const dryRun = process.argv.includes("--dry-run");

  const fields = dryRun
    ? ["version", "commit"]
    : ["version", "commit", "tag", "artifact", "expectedDigest", "evidenceCommit"];

  const options = Object.fromEntries(fields.map((field) => [field, { type: "string" }]));
  const { values } = parseArgs({ options: { ...options, "dry-run": { type: "boolean" } } });
  const request = { root: process.cwd(), ...values };

  if (dryRun) {
    process.stdout.write(planRuntimeRelease(request));
  } else {
    console.log(JSON.stringify(prepareRuntimeRelease(request), null, 2));
  }
}
