import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { load as loadYaml } from "js-yaml";

export const workflowStepBlock = (workflow, stepName) => {
  const nameIndex = workflow.indexOf(stepName);
  assert.notEqual(nameIndex, -1, `workflow step is missing: ${stepName}`);
  const start = workflow.lastIndexOf("\n      - name:", nameIndex);
  assert.notEqual(start, -1, `workflow step boundary is missing: ${stepName}`);
  const next = workflow.indexOf("\n      - name:", nameIndex + stepName.length);

  return workflow.slice(start, next === -1 ? workflow.length : next);
};

export const assertOptionalReceiptEnvironment = ({ workflow, environment, renderFixture }) => {
  const { jobs } = loadYaml(workflow);

  const step = Object.values(jobs)
    .flatMap(({ steps }) => steps)
    .find(({ id }) => id === "receipt");

  assert.match(
    step.env.OPTIONAL_PLUGIN_RECEIPTS,
    /steps\.assets\.outputs\.optional_plugin_receipts/u,
  );

  for (const selected of [["focus"], ["ads"], ["focus", "ads", "fixture"]]) {
    const receipt = renderFixture("post_release_archive", {
      ...environment,
      RECEIPT_TAG: "v0.32.0",
      PACKAGE_STATUS: "pass",
      ASSET_STATUS: "pass",
      ATTESTATION_STATUS: "verified",
      SKILLS_ONLY_SHA: "4".repeat(64),
      SKILLS_ONLY_BYTES: "512",
      PUBLISHED_OPENAI_SHA: environment.OPENAI_SHA,
      PUBLISHED_PORTABLE_SHA: environment.PORTABLE_SHA,
      PUBLISHED_SKILLS_ONLY_SHA: "4".repeat(64),
      OPTIONAL_PLUGIN_RECEIPTS: JSON.stringify(
        selected.map((key) => ({
          name: `${key}-plugin.zip`,
          bytes: 512,
          sha256: "2".repeat(64),
          publishedSha256: "2".repeat(64),
        })),
      ),
    });

    for (const key of selected) {
      const artifact = receipt.artifacts.find(({ name }) => name === `${key}-plugin.zip`);
      assert.equal(artifact.publishedSha256, artifact.sha256);
    }
  }
};

export const assertSelectionDependencyInstall = (workflow) => {
  const { steps } = loadYaml(workflow).jobs["plugin-selection"];
  const selection = steps.findIndex(({ id }) => id === "select");
  assert.notEqual(selection, -1, "the main-only plugin selection step must exist");
  assert.ok(
    steps
      .slice(0, selection)
      .some(({ run }) => /(?:^|\n)\s*pnpm install --frozen-lockfile(?:\s|$)/u.test(run ?? "")),
    "plugin selection imports locked dependencies and must install them before running",
  );
};

const writeArchive = (directory, name) => {
  const bytes = Buffer.from(`fixture ${name}`);
  fs.writeFileSync(path.join(directory, "release-subjects", name), bytes);

  return { name, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
};

const runPreReleaseReceipt = ({ root, step, directory, environment, legacy, selected }) => {
  fs.mkdirSync(path.join(directory, "release-subjects"));
  fs.symlinkSync(path.join(root, "scripts"), path.join(directory, "scripts"), "dir");

  const names = legacy
    ? ["openai.zip", "portable.zip"]
    : ["openai-skills-only.zip", "openai-tools.zip", "portable.zip"];

  const required = names.map((name) => writeArchive(directory, name));
  const optional = selected.map((key) => [key, writeArchive(directory, `${key}-plugin.zip`)]);
  fs.writeFileSync(
    path.join(directory, "release-subjects/release-subject.json"),
    JSON.stringify({
      subjects: Object.fromEntries(optional),
      ...(selected.length && {
        optionalPlugins: Object.fromEntries(selected.map((key) => [key, {}])),
      }),
    }),
  );
  execFileSync(
    "bash",
    [
      "-euo",
      "pipefail",
      "-c",
      step.run.replaceAll(
        `\${{ needs.release-readiness.outputs.subject_set }}`,
        legacy ? "legacy" : "multi-profile",
      ),
    ],
    {
      cwd: directory,
      env: {
        ...process.env,
        ...environment,
        GITHUB_REPOSITORY: environment.REPOSITORY,
        RELEASE_SHA: environment.SOURCE_COMMIT,
        VERSION: legacy ? "0.31.0" : "0.32.0",
        OPTIONAL_PLUGIN_RECEIPTS: "",
      },
      stdio: "pipe",
    },
  );

  return [...required, ...optional.map(([, subject]) => subject)];
};

export const assertPreReleaseReceiptMembership = ({
  root,
  workflow,
  environment,
  validateFixture,
}) => {
  const step = Object.values(loadYaml(workflow).jobs)
    .flatMap(({ steps }) => steps)
    .find(({ name }) => name?.includes("Write pre-publication receipt"));

  assert.ok(step?.run, "the publisher must write its pre-publication receipt");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pre-release-membership-"));

  try {
    for (const [index, selected] of [[], [], ["focus"], ["ads"], ["ads", "focus"]].entries()) {
      const fixture = path.join(directory, String(index));
      fs.mkdirSync(fixture);

      const subjects = runPreReleaseReceipt({
        root,
        step,
        directory: fixture,
        environment,
        legacy: index === 0,
        selected,
      });

      const receipt = JSON.parse(
        fs.readFileSync(path.join(fixture, "pre-release-receipt.json"), "utf-8"),
      );

      assert.equal(
        validateFixture(receipt).ok,
        true,
        "the complete pre-release receipt must be valid",
      );
      assert.deepEqual(
        receipt.artifacts,
        subjects.map((subject) => ({ ...subject, role: "publication-subject" })),
      );
      assert.deepEqual(
        receipt.attestation.subjects,
        subjects.map(({ name, sha256 }) => ({ name, sha256 })),
      );
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
