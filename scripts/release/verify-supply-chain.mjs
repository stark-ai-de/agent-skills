#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import Ajv2020 from "ajv/dist/2020.js";
import { load as parseYaml } from "js-yaml";

import { loadValidatedBundle } from "../lib/bundle-contract.mjs";
import { isGeneratedCachePath } from "../lib/projection-tree.mjs";
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { pluginIdentity } from "../lib/release-descriptor.mjs";
import { artifactEntry, validateRuntimeArtifact } from "../lib/ssh-runtime-artifact.mjs";

const DANGEROUS =
  /curl\s+[^\n]*\|\s*(?:ba)?sh|wget\s+[^\n]*\|\s*(?:ba)?sh|npm\s+install\s+|pnpm\s+add\s+|pip\s+install\s+|Invoke-WebRequest/u;

const validatePackageMap = new Ajv2020().compile({
  anyOf: [{ type: "object" }, { type: "array" }],
});

const parseArgs = function parseArgs(argv) {
  const rootIndex = argv.indexOf("--root");

  return { root: rootIndex === -1 ? process.cwd() : path.resolve(argv[rootIndex + 1]) };
};

const walkLockPackages = function walkLockPackages(lockfile) {
  const packages = validatePackageMap(lockfile.packages) ? lockfile.packages : {};

  return Object.keys(packages)
    .filter((key) => key && key !== ".")
    .toSorted()
    .map((key) => ({
      path: key,
      version: packages[key]?.version ?? null,
      license: packages[key]?.license ?? "NOASSERTION",
    }));
};

const collectReportDependencies = function collectReportDependencies(root, entry, errors) {
  const vendor = path.join(root, entry.source, "assets/vendor");
  const manifest = JSON.parse(fs.readFileSync(path.join(vendor, "manifest.json"), "utf-8"));
  const expected = ["NOTICE.txt", "generator.mjs", "icons.mjs"];

  if (JSON.stringify(Object.keys(manifest.files).toSorted()) !== JSON.stringify(expected)) {
    errors.push("[SEC-001] report artifact inventory mismatch");
  }

  for (const name of expected) {
    const digest = crypto
      .createHash("sha256")
      .update(fs.readFileSync(path.join(vendor, name)))
      .digest("hex");

    if (digest !== manifest.files[name]) {
      errors.push(`[SEC-001] report artifact digest mismatch: ${name}`);
    }
  }

  if (!manifest.dependencies?.length) {
    errors.push("[SEC-001] report dependency inventory missing");
  }

  return manifest.dependencies ?? [];
};

const collectSkillInventory = function collectSkillInventory(entry, { root, errors, inventory }) {
  for (const file of listTrackedSourceFiles(root, path.join(root, entry.source), entry.source)) {
    if (isGeneratedCachePath(file.relative)) {
      continue;
    }

    inventory.push({
      path: `${entry.source}/${file.relative}`,
      license:
        entry.name === "visual-reports" && file.relative.startsWith("assets/vendor/")
          ? "SEE assets/vendor/NOTICE.txt"
          : "Apache-2.0",
    });

    if (!/\.(?:mjs|js|sh|py)$/u.test(file.relative)) {
      continue;
    }

    const text = fs.readFileSync(file.absolute, "utf-8");

    if (DANGEROUS.test(text)) {
      errors.push(
        `[SEC-001] ${entry.source}/${file.relative} contains a forbidden install or download pattern`,
      );
    }
  }
};

try {
  const { root } = parseArgs(process.argv.slice(2));
  const errors = [];
  const bundle = loadValidatedBundle(root);
  const identity = pluginIdentity(root);
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));

  if (packageJson.license !== "Apache-2.0") {
    errors.push("[SEC-001] package.json license must remain Apache-2.0");
  }

  const licenseText = fs.readFileSync(path.join(root, "LICENSE"), "utf-8");

  if (!licenseText.includes("Apache License")) {
    errors.push("[SEC-001] repository LICENSE must remain Apache-2.0");
  }

  const inventory = [];
  const reportDependencies = [];

  for (const entry of bundle.skills) {
    if (entry.name === "visual-reports") {
      reportDependencies.push(...collectReportDependencies(root, entry, errors));
    }

    collectSkillInventory(entry, { root, errors, inventory });
  }

  const lockPath = path.join(root, "pnpm-lock.yaml");
  const runtimeDependencies = [...reportDependencies];

  if (bundle.mcp?.length) {
    const { entry, directory } = artifactEntry(root);
    const verified = validateRuntimeArtifact(directory, entry.artifact);

    for (const relative of verified.files.keys()) {
      inventory.push({ path: `${entry.source}/${relative}`, license: "SEE NOTICE.txt" });
    }

    const built = JSON.parse(verified.files.get("BUILD-MANIFEST.json"));
    runtimeDependencies.push(...built.dependencies);
  }

  if (!fs.existsSync(lockPath)) {
    errors.push("[SEC-001] pnpm-lock.yaml is missing");
  }

  const lockfile = fs.existsSync(lockPath)
    ? parseYaml(fs.readFileSync(lockPath, "utf-8"))
    : { packages: {} };

  for (const dependency of reportDependencies) {
    const pinned = lockfile.packages?.[`${dependency.name}@${dependency.version}`];

    if (
      !dependency.integrity ||
      pinned?.resolution?.integrity !== dependency.integrity ||
      !dependency.license
    ) {
      errors.push(`[SEC-001] report dependency pin/license mismatch: ${dependency.name}`);
    }
  }

  const sbom = {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    SPDXID: "SPDXRef-DOCUMENT",
    name: `${identity.name}-${identity.version}`,
    documentNamespace: `https://github.com/stark-ai-de/agent-skills/sbom/${identity.name}-${identity.version}`,
    packages: [
      {
        name: identity.name,
        versionInfo: identity.version,
        licenseConcluded: "Apache-2.0",
      },
      ...runtimeDependencies.map((pkg) => ({
        name: pkg.name,
        versionInfo: pkg.version,
        licenseConcluded: pkg.license,
      })),
      ...walkLockPackages(lockfile).map((pkg) => ({
        name: pkg.path,
        versionInfo: pkg.version,
        licenseConcluded: pkg.license,
      })),
    ],
  };

  const sbomBytes = Buffer.from(`${JSON.stringify(sbom, null, 2)}\n`);
  const sbomHash = crypto.createHash("sha256").update(sbomBytes).digest("hex");

  if (errors.length > 0) {
    console.error("Supply-chain validation errors:");

    for (const error of new Set(errors)) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
  } else {
    console.log(
      `Supply-chain inventory: ${inventory.length} bundled files; runtime dependency licenses are recorded separately.`,
    );
    console.log(`Generated SPDX package count: ${sbom.packages.length}`);
    console.log(`SBOM SHA-256: ${sbomHash}`);
    console.log("Signed release-tag provenance remains a publication gate.");
  }
} catch (error) {
  console.error(`Supply-chain validation failed: ${error.message}`);
  process.exitCode = 1;
}
