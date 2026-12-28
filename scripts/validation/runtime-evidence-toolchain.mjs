import fs from "node:fs";
import path from "node:path";
import { read } from "./runtime-evidence-sources.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export const checkReleaseToolchain = ({ packageJson, matrix, pluginSource }, requireCondition) => {
  requireCondition(
    packageJson.packageManager === `pnpm@${matrix.toolchain.pnpm}`,
    "packageManager must match matrix.toolchain.pnpm",
  );

  requireCondition(
    packageJson.engines?.node === `>=${matrix.toolchain.node}`,
    "engines.node must match matrix.toolchain.node",
  );

  requireCondition(
    packageJson.engines?.bun === `>=${matrix.toolchain.bun}`,
    "engines.bun must match matrix.toolchain.bun",
  );

  requireCondition(read(".node-version").trim() === matrix.toolchain.node, ".node-version drifted");

  requireCondition(read(".bun-version").trim() === matrix.toolchain.bun, ".bun-version drifted");

  requireCondition(
    pluginSource.build.nodeVersion === matrix.toolchain.node &&
      pluginSource.build.bunVersion === matrix.toolchain.bun &&
      pluginSource.build.pnpmVersion === matrix.toolchain.pnpm,
    "release descriptor toolchain must match the matrix",
  );

  const bunfig = read("bunfig.toml");

  requireCondition(/^env = false$/mu.test(bunfig), "bunfig.toml must disable environment loading");

  requireCondition(
    /^\[install\]\nauto = "disable"$/mu.test(bunfig),
    "bunfig.toml must disable automatic installation",
  );

  for (const forbiddenLock of [
    "package-lock.json",
    "npm-shrinkwrap.json",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
  ]) {
    requireCondition(
      !fs.existsSync(path.join(repositoryRoot, forbiddenLock)),
      `${forbiddenLock} is forbidden`,
    );
  }

  requireCondition(
    fs.existsSync(path.join(repositoryRoot, "pnpm-lock.yaml")),
    "pnpm-lock.yaml is required",
  );

  requireCondition(
    packageJson.scripts.validate.includes("pnpm run validate:runtime-matrix"),
    "validate aggregate must own validate:runtime-matrix",
  );
};

export const checkInstallToolchain = ({ sitePackageJson }, requireCondition) => {
  const expectedSiteScripts = {
    build:
      'bun exec "bun --bun scripts/test-site-build.mjs && bun --bun test ./scripts/test-catalog-explorer.mjs ./scripts/test-catalog-webmcp.mjs ./scripts/helmet.test.mjs ./scripts/helmet-player.test.mjs && bun --bun test ./scripts/test-pi-installations.mjs && bun --bun scripts/test-command-copy.mjs && bun --bun scripts/test-jev-benchmarks.mjs && bun --bun astro build && bun --bun scripts/validate-seo.mjs"',
    dev: "bun --bun astro dev",
    preview: "bun --bun astro preview",
    "validate:seo": "bun --bun scripts/validate-seo.mjs",
  };

  requireCondition(
    JSON.stringify(sitePackageJson.scripts) === JSON.stringify(expectedSiteScripts),
    "site package scripts must match the Bun-selected Astro boundary",
  );

  requireCondition(
    sitePackageJson.dependencies?.astro === "^7.4.7",
    "site Astro floor must equal ^7.4.7",
  );

  const lockfile = read("pnpm-lock.yaml");

  requireCondition(lockfile.includes("astro@7.4.7"), "pnpm lockfile must resolve Astro 7.4.7");

  requireCondition(lockfile.includes("vite@8.3.6"), "pnpm lockfile must resolve Vite 8.3.6");

  const smokeInstall = read("scripts/repo/smoke-install.mjs");

  requireCondition(
    smokeInstall.includes('"dlx", "skills@1.5.23"'),
    "smoke install must use pnpm dlx skills@1.5.23",
  );

  requireCondition(
    read(".github/workflows/validate.yml").includes("pnpm dlx skills@1.5.23 add ./skills --list"),
    "hosted public-skill listing must use the pinned pnpm transient boundary",
  );
};
