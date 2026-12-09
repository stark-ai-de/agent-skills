import assert from "node:assert/strict";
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
