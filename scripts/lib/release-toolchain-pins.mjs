import fs from "node:fs";
import path from "node:path";
import { loadReleaseDescriptorFile } from "./release-descriptor.mjs";
import { engineRangeAdmits, readRepoPackage } from "./release-package-metadata.mjs";

const moduleRoot = path.resolve(import.meta.dirname, "../..");

const checkRuntimePin = (root, { runtime, range, version }, errors) => {
  if (!engineRangeAdmits(range, version)) {
    errors.push(`[REL-001] package.json#engines.${runtime} must admit ${version}`);
  }

  const versionPath = path.join(root, `.${runtime}-version`);
  const pinned = fs.existsSync(versionPath) ? fs.readFileSync(versionPath, "utf-8").trim() : "";

  if (pinned !== version) {
    errors.push(`[REL-001] .${runtime}-version must equal ${version}`);
  }
};

export const validateToolchainPins = (root = moduleRoot) => {
  const resolvedRoot = path.resolve(root);
  const { release, errors: descriptorErrors } = loadReleaseDescriptorFile(resolvedRoot);
  const errors = [...descriptorErrors];

  if (!release) {
    return errors;
  }

  const { packageManager, engines } = readRepoPackage(resolvedRoot);
  const { pnpmVersion, nodeVersion, bunVersion } = release.build;

  if (packageManager !== `pnpm@${pnpmVersion}`) {
    errors.push(`[REL-001] package.json#packageManager must equal pnpm@${pnpmVersion}`);
  }

  checkRuntimePin(
    resolvedRoot,
    { runtime: "node", range: engines?.node, version: nodeVersion },
    errors,
  );
  checkRuntimePin(
    resolvedRoot,
    { runtime: "bun", range: engines?.bun, version: bunVersion },
    errors,
  );

  return errors;
};
