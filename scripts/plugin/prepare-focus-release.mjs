import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

export const validateFocusReleaseInputs = ({
  root = process.cwd(),
  tag,
  evidence,
  expectedDigest,
  output,
}) => {
  const resolvedRoot = path.resolve(root);

  const resolveInside = (candidate, label) => {
    const target = path.resolve(resolvedRoot, candidate);
    const rel = path.relative(resolvedRoot, target);

    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      throw new Error(`${label} must stay inside repository`);
    }

    return target;
  };

  if (
    !/^stark-ai-focus-v\d+\.\d+\.\d+$/u.test(tag ?? "") ||
    !/^[a-f0-9]{64}$/u.test(expectedDigest ?? "")
  ) {
    throw new Error("Expected approved Focus tag and ZIP digest");
  }

  return {
    root: resolvedRoot,
    tag,
    evidence: resolveInside(evidence, "Evidence"),
    expectedDigest,
    output: resolveInside(output, "Output"),
  };
};

const hasNativeEvidence = (qualified, expectedDigest) =>
  ["Chat", "Work"].every((host) =>
    qualified.nativeObservations?.some(
      (observation) =>
        observation.host === host &&
        observation.reader === true &&
        observation.zipSha256 === expectedDigest,
    ),
  );

const packageRelease = async ({ root, evidence, output, expectedDigest, source, qualified }) => {
  const { packageFocus, validateQualificationRecord } = await import("./package-focus-plugin.mjs");
  validateQualificationRecord(qualified, source);

  return packageFocus({
    root,
    channel: "public",
    evidence,
    output,
    expectedDigest,
  });
};

const taggedCommit = (root, tag) => {
  const revision = (ref) =>
    execFileSync("git", ["rev-parse", ref], { cwd: root, encoding: "utf-8" }).trim();

  const commit = revision("HEAD");

  if (revision(`refs/tags/${tag}^{commit}`) !== commit) {
    throw new Error("Focus tag differs from checkout");
  }

  return commit;
};

export const prepareFocusRelease = async ({
  root = process.cwd(),
  tag,
  evidence,
  expectedDigest,
  output,
}) => {
  const validated = validateFocusReleaseInputs({
    root,
    tag,
    evidence,
    expectedDigest,
    output,
  });

  const releaseRoot = validated.root;
  const releaseTag = validated.tag;
  const releaseEvidence = validated.evidence;
  const releaseDigest = validated.expectedDigest;
  const releaseOutput = validated.output;

  const source = JSON.parse(
    fs.readFileSync(path.join(releaseRoot, "plugins/stark-ai-focus.source.json"), "utf-8"),
  );

  if (releaseTag !== `stark-ai-focus-v${source.version}`) {
    throw new Error("Focus tag differs from descriptor version");
  }

  const commit = taggedCommit(releaseRoot, releaseTag);

  const qualified = JSON.parse(fs.readFileSync(releaseEvidence, "utf-8"));

  if (!qualified.rollback?.verified) {
    throw new Error("Focus evidence lacks verified rollback");
  }

  if (!hasNativeEvidence(qualified, releaseDigest)) {
    throw new Error("Exact ZIP requires Chat and Work Reader evidence");
  }

  const result = await packageRelease({
    root: releaseRoot,
    evidence: releaseEvidence,
    output: releaseOutput,
    expectedDigest: releaseDigest,
    source,
    qualified,
  });

  return {
    ...result,
    commit,
    tag: releaseTag,
    serviceDigest: qualified.serviceDigest,
    resourceDigest: qualified.resourceDigest,
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: Object.fromEntries(
      ["tag", "evidence", "expectedDigest", "output"].map((key) => [key, { type: "string" }]),
    ),
  });

  console.log(JSON.stringify(await prepareFocusRelease(values), null, 2));
}
