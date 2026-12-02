import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

const validArtifact = (file, digest) =>
  fs.statSync(file).isFile() && /^[a-f0-9]{64}$/u.test(digest);

const eligible = (pkg, version, tag) =>
  Boolean(version) &&
  version !== "0.0.0" &&
  pkg.name === "@stark-ai/bionic-reading" &&
  pkg.version === version &&
  !pkg.private &&
  tag === `bionic-reading-v${version}`;

export const prepareRuntimeRelease = ({
  root: directory,
  version,
  tag,
  artifact: archive,
  expectedDigest,
  commit,
}) => {
  const root = path.resolve(directory);
  const artifact = path.resolve(archive);

  if (!validArtifact(artifact, expectedDigest)) {
    throw new Error("Runtime artifact and approved SHA-256 are required");
  }

  const pkg = JSON.parse(
    fs.readFileSync(path.join(root, "packages/bionic-reading/package.json"), "utf-8"),
  );

  if (!eligible(pkg, version, tag)) {
    throw new Error("Runtime must be admitted and match its independent version and tag");
  }

  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf-8" }).trim();

  if (
    !/^[a-f0-9]{40}$/u.test(commit) ||
    git("rev-parse", "HEAD") !== commit ||
    git("rev-parse", `refs/tags/${tag}^{commit}`) !== commit
  ) {
    throw new Error("Runtime tag and checked-out commit must match");
  }

  const digest = crypto.createHash("sha256").update(fs.readFileSync(artifact)).digest("hex");

  if (digest !== expectedDigest) {
    throw new Error("Packed runtime digest differs from approved artifact");
  }

  return { package: pkg.name, version, tag, commit, sha256: digest };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: Object.fromEntries(
      ["version", "tag", "artifact", "expectedDigest", "commit"].map((key) => [
        key,
        { type: "string" },
      ]),
    ),
  });

  console.log(JSON.stringify(prepareRuntimeRelease({ root: process.cwd(), ...values }), null, 2));
}
