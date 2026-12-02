import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

export function validateFocusReleaseInputs({
  root = process.cwd(),
  tag,
  evidence,
  expectedDigest,
  output,
}) {
  const resolvedRoot = path.resolve(root);
  const resolveInside = (candidate, label) => {
    const target = path.resolve(resolvedRoot, candidate);
    const rel = path.relative(resolvedRoot, target);
    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel))
      throw new Error(`${label} must stay inside repository`);
    return target;
  };
  if (
    !/^stark-ai-focus-v\d+\.\d+\.\d+$/.test(tag ?? "") ||
    !/^[a-f0-9]{64}$/.test(expectedDigest ?? "")
  )
    throw new Error("Expected approved Focus tag and ZIP digest");
  return {
    root: resolvedRoot,
    tag,
    evidence: resolveInside(evidence, "Evidence"),
    expectedDigest,
    output: resolveInside(output, "Output"),
  };
}

export async function prepareFocusRelease({
  root = process.cwd(),
  tag,
  evidence,
  expectedDigest,
  output,
}) {
  ({ root, tag, evidence, expectedDigest, output } = validateFocusReleaseInputs({
    root,
    tag,
    evidence,
    expectedDigest,
    output,
  }));
  const source = JSON.parse(
    fs.readFileSync(path.join(root, "plugins/stark-ai-focus.source.json"), "utf8"),
  );
  if (tag !== "stark-ai-focus-v" + source.version)
    throw new Error("Focus tag differs from descriptor version");
  const revision = (ref) =>
    execFileSync("git", ["rev-parse", ref], { cwd: root, encoding: "utf8" }).trim();
  const commit = revision("HEAD");
  if (revision("refs/tags/" + tag + "^{commit}") !== commit)
    throw new Error("Focus tag differs from checkout");
  const qualified = JSON.parse(fs.readFileSync(evidence, "utf8"));
  if (
    !/^sha256:[a-f0-9]{64}$/.test(qualified.serviceDigest ?? "") ||
    !/^sha256:[a-f0-9]{64}$/.test(qualified.resourceDigest ?? "") ||
    !qualified.rollback?.verified
  )
    throw new Error("Focus evidence lacks exact service/resource digests or verified rollback");
  if (
    !["Chat", "Work"].every((host) =>
      qualified.nativeObservations?.some(
        (observation) =>
          observation.host === host &&
          observation.reader === true &&
          observation.zipSha256 === expectedDigest,
      ),
    )
  )
    throw new Error("Exact ZIP requires Chat and Work Reader evidence");
  const { packageFocus } = await import("./package-focus-plugin.mjs");
  const result = await packageFocus({ root, channel: "public", evidence, output, expectedDigest });
  return {
    ...result,
    commit,
    tag,
    serviceDigest: qualified.serviceDigest,
    resourceDigest: qualified.resourceDigest,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: Object.fromEntries(
      ["tag", "evidence", "expectedDigest", "output"].map((key) => [key, { type: "string" }]),
    ),
  });
  console.log(JSON.stringify(await prepareFocusRelease(values), null, 2));
}
