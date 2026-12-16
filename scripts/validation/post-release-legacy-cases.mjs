import { copyFixtureFiles } from "./lib/release-fixture-files.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { outputValue, repositoryRoot, run } from "./post-release-case-process.mjs";

const legacyFixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "post-release-legacy-"));

try {
  const scriptsRoot = path.join(legacyFixtureRoot, "scripts");
  const libRoot = path.join(legacyFixtureRoot, "lib");
  const runnerRoot = path.join(legacyFixtureRoot, "runner");
  fs.symlinkSync(
    path.join(repositoryRoot, "node_modules"),
    path.join(legacyFixtureRoot, "node_modules"),
    "junction",
  );
  fs.mkdirSync(runnerRoot, { recursive: true });
  copyFixtureFiles(path.join(repositoryRoot, "scripts/release"), scriptsRoot, [
    "prepare-release-subjects.mjs",
  ]);
  copyFixtureFiles(path.join(repositoryRoot, "scripts/lib"), libRoot, [
    "release-subject.mjs",
    "release-subject-files.mjs",
    "json-file.mjs",
    "plugin-source-reader.mjs",
    "plugin-source-path.mjs",
    "release-subject-preparation.mjs",
    "release-validation-runs.mjs",
    "release-assets.mjs",
    "cli-arguments.mjs",
    "cli-output.mjs",
  ]);

  fs.writeFileSync(
    path.join(scriptsRoot, "verify-release-reproducibility.mjs"),
    `import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const evidence = args[args.indexOf("--evidence") + 1];
const releaseTag = process.env.LEGACY_EVIDENCE_RELEASE_TAG;
const releaseVersion = process.env.LEGACY_EVIDENCE_RELEASE_VERSION;
fs.mkdirSync(path.dirname(evidence), { recursive: true });
fs.writeFileSync(evidence, JSON.stringify({
  ...(releaseTag ? { releaseTag } : {}),
  ...(releaseVersion ? { releaseVersion } : {}),
  package: { version: "1.0.0" },
  archives: {
    "openai.zip": { sha256: "${"a".repeat(64)}", bytes: 10 },
    "portable.zip": { sha256: "${"b".repeat(64)}", bytes: 20 }
  },
  reproducibility: {
    byteIdentical: process.env.LEGACY_BYTE_IDENTICAL !== "false",
    archiveProfile: "zip-store-v1"
  }
}));
if (process.env.LEGACY_BYTE_IDENTICAL === "false") process.exitCode = 1;
`,
  );
  const outputPath = path.join(legacyFixtureRoot, "github-output");
  const reportPath = path.join(legacyFixtureRoot, "report.json");
  const subjectsPath = path.join(legacyFixtureRoot, "subjects");

  const prepareArgs = [
    path.join(scriptsRoot, "prepare-release-subjects.mjs"),
    "--evidence",
    path.join(legacyFixtureRoot, "legacy-evidence.json"),
    "--subjects-dir",
    subjectsPath,
    "--github-output",
    outputPath,
    "--report-file",
    reportPath,
  ];

  const resetLegacyOutput = () => {
    fs.rmSync(outputPath, { force: true });
    fs.rmSync(reportPath, { force: true });
    fs.rmSync(subjectsPath, { recursive: true, force: true });
  };

  const prepareLegacy = (extraEnvironment = {}) =>
    run(process.execPath, prepareArgs, {
      cwd: legacyFixtureRoot,
      env: {
        ...process.env,
        RUNNER_TEMP: runnerRoot,
        RELEASE_SHA: "e".repeat(40),
        RELEASE_TAG: "v0.19.1",
        ...extraEnvironment,
      },
    });

  fs.writeFileSync(
    path.join(legacyFixtureRoot, "package.json"),
    `${JSON.stringify({ version: "0.19.1" })}\n`,
  );
  prepareLegacy();
  assert.equal(outputValue(outputPath, "status"), "not_applicable");
  const legacySubject = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
  assert.equal(legacySubject.schemaVersion, 1);
  assert.equal(legacySubject.sourceRevision.commit, "e".repeat(40));
  assert.equal(legacySubject.releaseVersion, "0.19.1");
  assert.equal(legacySubject.pluginVersion, "1.0.0");
  assert.equal(
    JSON.parse(
      fs.readFileSync(path.join(legacyFixtureRoot, "subjects/release-subject.json"), "utf-8"),
    ).status,
    "not_applicable",
  );

  resetLegacyOutput();
  fs.rmSync(path.join(legacyFixtureRoot, "package.json"));
  prepareLegacy();
  assert.equal(JSON.parse(fs.readFileSync(reportPath, "utf-8")).releaseVersion, "0.19.1");

  resetLegacyOutput();
  fs.writeFileSync(
    path.join(legacyFixtureRoot, "package.json"),
    `${JSON.stringify({ version: "0.20.0" })}\n`,
  );
  assert.throws(() => prepareLegacy());

  resetLegacyOutput();
  fs.writeFileSync(
    path.join(legacyFixtureRoot, "package.json"),
    `${JSON.stringify({ version: "0.19.1" })}\n`,
  );
  assert.throws(() => prepareLegacy({ LEGACY_EVIDENCE_RELEASE_VERSION: "0.20.0" }));

  resetLegacyOutput();
  assert.throws(() => prepareLegacy({ LEGACY_EVIDENCE_RELEASE_TAG: "v0.20.0" }));

  resetLegacyOutput();
  assert.throws(() => prepareLegacy({ LEGACY_BYTE_IDENTICAL: "false" }));
  assert.equal(outputValue(outputPath, "status"), "blocked");
  assert.equal(fs.existsSync(reportPath), false);
  assert.equal(fs.existsSync(path.join(subjectsPath, "release-subject.json")), false);
  assert.deepEqual(fs.readdirSync(runnerRoot), []);
} finally {
  fs.rmSync(legacyFixtureRoot, { recursive: true, force: true });
}
