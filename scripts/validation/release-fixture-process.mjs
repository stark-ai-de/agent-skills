import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const releaseImpactScript = path.resolve(
  import.meta.dirname,
  "../release/check-release-intent.mjs",
);

const releaseValidationScript = path.resolve(
  import.meta.dirname,
  "../release/validate-release.mjs",
);

const execute = (script, args, cwd, env) => {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf-8", env });

  if (result.error) {
    throw result.error;
  }

  return result;
};

const readGithubOutput = (outputPath) => {
  if (!fs.existsSync(outputPath)) {
    return {};
  }

  const lines = fs.readFileSync(outputPath, "utf-8").trim().split("\n");
  const entries = [];

  for (const line of lines) {
    if (line) {
      const separator = line.indexOf("=");

      entries.push([line.slice(0, separator), line.slice(separator + 1)]);
    }
  }

  return Object.fromEntries(entries);
};

export const runImpact = (root, base) => {
  const outputPath = path.join(root, "release-impact-output");

  fs.rmSync(outputPath, { force: true });

  const args = ["--base-ref", base, "--github-output"];

  const result = execute(releaseImpactScript, args, root, {
    ...process.env,
    GITHUB_OUTPUT: outputPath,
  });

  return { ...result, githubOutput: readGithubOutput(outputPath) };
};

export const runReleaseValidation = (root, base, version) =>
  execute(releaseValidationScript, ["--base-ref", base, "--version", version], root);
