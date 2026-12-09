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

const optionalReceiptInputs = (selected, step) => {
  const outputs = {};
  const optional = { FOCUS_SHA: "", ADS_SHA: "", PUBLISHED_FOCUS_SHA: "", PUBLISHED_ADS_SHA: "" };

  for (const key of selected) {
    const digest = (key === "focus" ? "2" : "3").repeat(64);
    optional[`${key.toUpperCase()}_SHA`] = digest;
    optional[`${key.toUpperCase()}_BYTES`] = "512";
    outputs[`published_${key}_sha`] = digest;
  }

  for (const key of ["PUBLISHED_FOCUS_SHA", "PUBLISHED_ADS_SHA"]) {
    const output = /steps\.assets\.outputs\.(?<output>[a-z_]+)/u.exec(step.env[key] ?? "")?.groups
      ?.output;

    optional[key] = outputs[output] ?? "";
  }

  return optional;
};

export const assertOptionalReceiptEnvironment = ({ workflow, environment, renderFixture }) => {
  const { jobs } = loadYaml(workflow);

  const step = Object.values(jobs)
    .flatMap(({ steps }) => steps)
    .find(({ id }) => id === "receipt");

  for (const selected of [["focus"], ["ads"], ["focus", "ads"]]) {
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
      ...optionalReceiptInputs(selected, step),
    });

    for (const key of selected) {
      const artifact = receipt.artifacts.find(({ name }) => name === `${key}-plugin.zip`);
      assert.equal(artifact.publishedSha256, artifact.sha256);
    }
  }
};
