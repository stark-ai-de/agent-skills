import fs from "node:fs";
import path from "node:path";
import { argument } from "../lib/release-cli-arguments.mjs";
import { nextVersion } from "../lib/release-please-version.mjs";

export const showReleaseImpact = (argv, root) => {
  const kind = argument(argv, "--kind");

  if (!new Set(["patch", "minor", "breaking"]).has(kind)) {
    throw new Error("impact requires --kind patch|minor|breaking");
  }

  const skill = argument(argv, "--skill");

  if (!skill) {
    console.log(
      `Catalog impact: ${kind}. Use a Conventional Commit that reflects this impact; Release Please will compute the root version without changing it in the feature PR.`,
    );

    return;
  }

  const candidates = [
    ...fs.globSync(`skills/*/${skill}/SKILL.md`, { cwd: root }),
    ...fs.globSync(`incubator/skills/*/${skill}/SKILL.md`, { cwd: root }),
  ];

  if (candidates.length !== 1) {
    throw new Error(`--skill must identify exactly one skill: ${skill}`);
  }

  const text = fs.readFileSync(path.join(root, candidates[0]), "utf-8");

  const version = text.match(/^\s+version:\s*["']?(?<version>\d+\.\d+\.\d+)["']?$/mu)?.groups
    .version;

  if (!version) {
    throw new Error(`${candidates[0]} has no valid metadata.version`);
  }

  console.log(`${skill}: ${version} -> ${nextVersion(version, kind)} (${kind}); no files changed.`);
};
