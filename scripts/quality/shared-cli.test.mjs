import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { fileURLToPath } from "node:url";

import provider from "@servrox/code-quality/package.json" with { type: "json" };
import { load } from "js-yaml";

const providerManifest = import.meta.resolve("@servrox/code-quality/package.json");

const providerCli = provider.bin["code-quality"]
  ? fileURLToPath(new URL(provider.bin["code-quality"], providerManifest))
  : undefined;

const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf-8"));

const directoryFixture = (context) => {
  const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-shared-quality-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));

  mkdirSync(path.join(directory, "scripts"));

  for (const name of ["oxlint", "oxfmt"]) {
    const target = new URL(`../../${name}.config.mjs`, import.meta.url).href;

    writeFileSync(
      path.join(directory, `${name}.config.mjs`),
      `export { default } from ${JSON.stringify(target)};\n`,
    );
  }

  for (const name of ["knip.config.mjs", ".dependency-cruiser.mjs"]) {
    writeFileSync(path.join(directory, name), "export default {};\n");
  }

  const config = new URL("../../code-quality.config.mjs", import.meta.url).href;
  writeFileSync(
    path.join(directory, "code-quality.config.mjs"),
    `import config from ${JSON.stringify(config)};\nexport default {
      ...config,
      roots: ["scripts"],
      lint: { ...config.lint, baseline: undefined, typeAware: false },
    };\n`,
  );
  writeFileSync(path.join(directory, "package.json"), '{"private":true,"type":"module"}\n');
  writeFileSync(path.join(directory, ".oxfmtignore"), "");

  return directory;
};

const report = (directory, ...files) =>
  spawnSync(process.execPath, [providerCli, "report", "--json", "--", ...files], {
    cwd: directory,
    encoding: "utf-8",
    timeout: 30_000,
    maxBuffer: 4 * 1024 * 1024,
  });

test("the installed shared CLI owns this repository's selected-file report", (context) => {
  assert.ok(providerCli, "The installed package must supply the code-quality CLI");
  const directory = directoryFixture(context);
  const file = "scripts/candidate.mjs";
  const source = `export const candidate = 1;\n${"// fixture\n".repeat(310)}`;
  writeFileSync(path.join(directory, file), source);

  const result = report(directory, file);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const lint = JSON.parse(result.stdout).gates.find(({ name }) => name === "lint");
  const finding = lint.findings.find(({ rule }) => rule === "eslint(max-lines)");

  assert.equal(finding.file, file);
  assert.ok(finding.location.line > 0);
  assert.ok(finding.rawMessage.includes(String(finding.value)));
  assert.equal(readFileSync(path.join(directory, file), "utf-8"), source);
});

const addWorkspacePackages = (directory) => {
  const packageRoot = path.join(directory, "packages/bionic-reading");
  const consumerRoot = path.join(directory, "packages/focus-mcp");

  symlinkSync(
    fileURLToPath(new URL("../../node_modules", import.meta.url)),
    path.join(directory, "node_modules"),
    "junction",
  );

  for (const project of ["bionic-reading", "focus-mcp"]) {
    const target = path.join(directory, "packages", project);
    mkdirSync(path.join(target, "src"), { recursive: true });

    for (const name of ["package.json", "tsconfig.json"]) {
      copyFileSync(
        new URL(`../../packages/${project}/${name}`, import.meta.url),
        path.join(target, name),
      );
    }
  }

  symlinkSync(
    fileURLToPath(new URL("../../packages/bionic-reading/node_modules", import.meta.url)),
    path.join(packageRoot, "node_modules"),
    "junction",
  );
  mkdirSync(path.join(consumerRoot, "node_modules/@stark-ai-de"), { recursive: true });
  symlinkSync(
    packageRoot,
    path.join(consumerRoot, "node_modules/@stark-ai-de/bionic-reading"),
    "junction",
  );
  symlinkSync(
    fileURLToPath(new URL("../../packages/focus-mcp/node_modules/@types", import.meta.url)),
    path.join(consumerRoot, "node_modules/@types"),
    "junction",
  );
  writeFileSync(
    path.join(packageRoot, "src/index.ts"),
    "export const transformMarkdown = (input: string) => input;\n",
  );

  return packageRoot;
};

const workspaceFixture = (context) => {
  const directory = directoryFixture(context);
  const packageRoot = addWorkspacePackages(directory);

  const workspace = load(
    readFileSync(new URL("../../pnpm-workspace.yaml", import.meta.url), "utf-8"),
  );

  writeFileSync(
    path.join(directory, "package.json"),
    `${JSON.stringify({ ...manifest, name: "quality-workspace-fixture" })}\n`,
  );
  writeFileSync(
    path.join(directory, "pnpm-workspace.yaml"),
    `packages: [".", "packages/*"]\nenablePrePostScripts: ${workspace.enablePrePostScripts}\n`,
  );

  const config = new URL("../../code-quality.config.mjs", import.meta.url).href;
  writeFileSync(
    path.join(directory, "code-quality.config.mjs"),
    `import config from ${JSON.stringify(config)};\nexport default {
  ...config,
  roots: ["packages/focus-mcp/src"],
  lint: { ...config.lint, baseline: undefined },
  format: { ...config.format, roots: ["packages/focus-mcp/src"] },
  changedBase: "missing-fixture-base",
};\n`,
  );

  const file = "packages/focus-mcp/src/with space/consumer.ts";
  mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
  writeFileSync(
    path.join(directory, file),
    'import { transformMarkdown } from "@stark-ai-de/bionic-reading";\n\nexport const selected = transformMarkdown("original");\n',
  );

  return { directory, file, packageRoot };
};

const runScript = (directory, script, ...args) => {
  const inherited = process.env.npm_execpath;
  const runner = /pnpm\.[cm]?js$/u.test(inherited ?? "") ? inherited : undefined;

  return spawnSync(
    runner === undefined ? "pnpm" : process.execPath,
    [...(runner === undefined ? [] : [runner]), "--silent", "run", script, ...args],
    { cwd: directory, encoding: "utf-8", timeout: 30_000, maxBuffer: 4 * 1024 * 1024 },
  );
};

test("pnpm prepares clean workspace declarations for JSON reports and stops on build failure", (context) => {
  const { directory, file, packageRoot } = workspaceFixture(context);
  const declaration = path.join(packageRoot, "dist/index.d.ts");
  assert.equal(existsSync(declaration), false);

  const unprepared = report(directory, file);
  assert.equal(unprepared.status, 0, unprepared.stderr);
  const unpreparedLint = JSON.parse(unprepared.stdout).gates.find(({ name }) => name === "lint");
  assert.ok(unpreparedLint.findings.some(({ rule }) => rule.includes("no-unsafe-call")));

  const prepared = runScript(directory, "quality:report", "--json", "--", file);
  assert.equal(prepared.status, 0, `${prepared.stdout}\n${prepared.stderr}`);
  assert.equal(existsSync(declaration), true);
  assert.ok(
    JSON.parse(prepared.stdout).gates.every(({ status }) => status === "passed"),
    prepared.stdout,
  );

  writeFileSync(
    path.join(packageRoot, "src/index.ts"),
    "export const transformMarkdown: string = 1;\n",
  );
  const failed = runScript(directory, "quality:report", "--json", "--", file);
  assert.notEqual(failed.status, 0);
  assert.match(`${failed.stdout}\n${failed.stderr}`, /TS2322/u);
  assert.doesNotMatch(failed.stdout, /"gates"\s*:/u);
});

test("pnpm forwards changed-file bases and paths after building a clean workspace", (context) => {
  const { directory, file, packageRoot } = workspaceFixture(context);
  assert.equal(existsSync(path.join(packageRoot, "dist/index.d.ts")), false);

  const git = (args) => execFileSync("git", args, { cwd: directory, encoding: "utf-8" }).trim();
  git(["init", "--quiet"]);
  git(["add", "--", file]);
  git([
    "-c",
    "user.name=Quality fixture",
    "-c",
    "user.email=quality@example.invalid",
    "commit",
    "--quiet",
    "-m",
    "Initial consumer",
  ]);
  const base = git(["rev-parse", "HEAD"]);
  writeFileSync(
    path.join(directory, file),
    readFileSync(path.join(directory, file), "utf-8").replace("original", "updated"),
  );
  const changed = runScript(directory, "quality:check:changed", "--base", base, "--", file);
  assert.equal(changed.status, 0, `${changed.stdout}\n${changed.stderr}`);
  assert.match(changed.stdout, /lint: passed.*1 checked/u);
  assert.equal(existsSync(path.join(packageRoot, "dist/index.d.ts")), true);
});
