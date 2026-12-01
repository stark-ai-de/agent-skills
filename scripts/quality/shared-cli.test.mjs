import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { fileURLToPath } from "node:url";

import provider from "@servrox/code-quality/package.json" with { type: "json" };

const providerManifest = import.meta.resolve("@servrox/code-quality/package.json");

const providerCli = provider.bin["code-quality"]
  ? fileURLToPath(new URL(provider.bin["code-quality"], providerManifest))
  : undefined;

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
