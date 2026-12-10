import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { load as loadYaml } from "js-yaml";

import { assertSourceCapability } from "./release-membership-source-fixtures.mjs";

const fixtureEnvironment = (root, directory, doc) => {
  const bin = path.join(directory, "bin");
  fs.mkdirSync(bin);
  fs.copyFileSync(
    path.join(root, "scripts/validation/release-membership-gh-fixture.mjs"),
    path.join(bin, "gh"),
  );
  fs.chmodSync(path.join(bin, "gh"), 0o755);
  fs.writeFileSync(path.join(directory, "package.json"), '{"version":"0.99.0"}');

  const fixture = {
    repository: "example/project",
    tag: `v${doc.releaseVersion}`,
    sourceRevision: doc.sourceRevision.commit,
    tagRevision: doc.sourceRevision.commit,
    signerWorkflow: "example/project/.github/workflows/publish-release.yml",
    proofAvailable: true,
    approved: JSON.stringify(doc),
    downloaded: JSON.stringify(doc),
    calls: path.join(directory, "gh-calls"),
  };

  const environment = {
    ...process.env,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    RELEASE_MEMBERSHIP_FIXTURE: path.join(directory, "fixture.json"),
    RELEASE_TAG: fixture.tag,
    RELEASE_SHA: fixture.sourceRevision,
    GITHUB_REPOSITORY: fixture.repository,
    RUNNER_TEMP: directory,
    SUBJECTS_DIR: "subjects",
  };

  return { fixture, environment };
};

const configure = (fixture, environment, updates = {}) => {
  fs.writeFileSync(fixture.calls, "");
  fs.writeFileSync(
    environment.RELEASE_MEMBERSHIP_FIXTURE,
    JSON.stringify({ ...fixture, ...updates }),
  );
};

const captureContract = (root, directory) => {
  execFileSync(
    process.execPath,
    [
      path.join(root, "scripts/release/post-release-contract.mjs"),
      "capture",
      "--destination",
      path.join(directory, "post-release-contract"),
    ],
    { stdio: "pipe" },
  );
};

const assertSelectedRebuilds = ({ invoke, fixture, environment, selectedFile, base }) => {
  configure(fixture, environment);
  const approved = invoke();
  assert.equal(approved.status, 0, approved.stderr);
  const calls = fs.readFileSync(selectedFile, "utf-8").trim().split("\n").map(JSON.parse);
  assert.deepEqual(
    calls.filter(([command]) => command === "build").map((args) => args[2]),
    ["ads", "focus"],
  );
  assert.deepEqual(JSON.parse(calls.at(-1).at(-1)), ["ads", "focus"]);
  fs.rmSync(selectedFile);
  configure(fixture, environment, {
    approved: JSON.stringify(base),
    downloaded: JSON.stringify(base),
  });
  assert.equal(invoke().status, 0, "an approved empty selection remains supported");
  assert.deepEqual(JSON.parse(fs.readFileSync(selectedFile, "utf-8")), [
    "merge",
    "--directory",
    "subjects",
    "--candidates",
    "[]",
  ]);
};

const assertRebuildBoundary = (root, directory, doc, base) => {
  const { fixture, environment } = fixtureEnvironment(root, directory, doc);

  const action = loadYaml(
    fs.readFileSync(path.join(root, ".github/actions/post-release-subjects/action.yml"), "utf-8"),
  );

  const step = action.runs.steps.find(
    ({ name }) => name === "Rebuild optional subjects recorded for the published tag",
  );

  captureContract(root, directory);

  const invoke = () =>
    spawnSync("bash", ["-euo", "pipefail", "-c", step.run], {
      cwd: directory,
      env: environment,
      encoding: "utf-8",
    });

  configure(fixture, environment);
  assert.equal(invoke().status, 0, "historical sources do not require new metadata proof");
  assert.equal(fs.readFileSync(fixture.calls, "utf-8"), "");
  const script = path.join(directory, "scripts/release/optional-plugin-subjects.mjs");
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(
    script,
    'import fs from "node:fs"; fs.appendFileSync("selected", JSON.stringify(process.argv.slice(2)) + "\\n");',
  );
  const selectedFile = path.join(directory, "selected");

  for (const updates of [
    { downloaded: JSON.stringify(base) },
    { proofAvailable: false },
    { signerWorkflow: "example/project/.github/workflows/attest-release.yml" },
    { sourceRevision: "b".repeat(40) },
  ]) {
    configure(fixture, environment, updates);
    assert.notEqual(invoke().status, 0, "unverified membership must stop before rebuilding");
    assert.equal(fs.existsSync(selectedFile), false);
  }

  assertSelectedRebuilds({ invoke, fixture, environment, selectedFile, base });
};

const assertEmptyAndHistoricalMembership = (invoke, fixture, environment, base) => {
  configure(fixture, environment, {
    approved: JSON.stringify(base),
    downloaded: JSON.stringify(base),
  });
  const empty = invoke();
  assert.equal(empty.status, 0, empty.stderr);
  assert.equal(
    Object.values(JSON.parse(empty.stdout)).every((value) => value === null),
    true,
  );
  const emptyCalls = fs.readFileSync(fixture.calls, "utf-8").trim().split("\n").map(JSON.parse);
  assert.ok(emptyCalls.some(([command]) => command === "attestation"));

  configure(fixture, environment, {
    optionalPipeline: false,
    tagType: "commit",
    downloaded: JSON.stringify(base),
    proofAvailable: false,
  });
  const historical = invoke();
  assert.equal(historical.status, 0, historical.stderr);
  assert.deepEqual(JSON.parse(historical.stdout), {});

  const historicalCalls = fs
    .readFileSync(fixture.calls, "utf-8")
    .trim()
    .split("\n")
    .map(JSON.parse);

  assert.equal(
    historicalCalls.some(([command]) => command === "attestation"),
    false,
  );
  assert.equal(
    historicalCalls.some((args) => args.at(-1).includes("/releases/assets/")),
    false,
    "an exact historical source without the optional pipeline requires no metadata proof",
  );
};

const assertPreviousMembership = (root, directory, doc, base) => {
  const { fixture, environment } = fixtureEnvironment(root, directory, doc);
  const loader = path.join(root, "scripts/release/previous-plugin-subjects.mjs");

  const invoke = () =>
    spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { previousSubjects } from ${JSON.stringify(loader)}; console.log(JSON.stringify(previousSubjects("example/project")));`,
      ],
      { cwd: directory, env: environment, encoding: "utf-8" },
    );

  for (const updates of [
    { downloaded: JSON.stringify(base) },
    { proofAvailable: false },
    { tagRevision: "b".repeat(40) },
    { removedAssets: ["focus-plugin.zip", "ads-plugin.zip"] },
    { removedAssets: ["focus-plugin.zip", "ads-plugin.zip", "release-subject.json"] },
    {
      removedAssets: ["focus-plugin.zip", "ads-plugin.zip"],
      downloaded: JSON.stringify(base),
    },
    { tagType: "commit" },
    { capabilityStatus: 403 },
    { capabilityStatus: 503 },
    { capabilityType: "dir" },
  ]) {
    configure(fixture, environment, updates);
    assert.notEqual(
      invoke().status,
      0,
      `previous membership requires exact-source proof and selected assets: ${JSON.stringify(updates)}`,
    );
  }

  configure(fixture, environment);
  const approved = invoke();
  assert.equal(approved.status, 0, approved.stderr);
  assert.deepEqual(
    JSON.parse(approved.stdout),
    Object.fromEntries(
      Object.entries(doc.optionalPlugins).map(([key, record]) => [
        key,
        { ...record, revision: doc.sourceRevision.commit },
      ]),
    ),
  );

  assertEmptyAndHistoricalMembership(invoke, fixture, environment, base);
};

export const assertAttestedOptionalMembership = ({ root, doc, base }) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "release-membership-"));

  try {
    for (const name of ["rebuild", "previous", "source"]) {
      fs.mkdirSync(path.join(directory, name));
    }

    assertRebuildBoundary(root, path.join(directory, "rebuild"), doc, base);
    assertPreviousMembership(root, path.join(directory, "previous"), doc, base);
    assertSourceCapability(path.join(directory, "source"));
    console.log(
      "Attested release membership, downgrade, exact-tag baseline and historical fixtures passed.",
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
