import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { load as loadYaml } from "js-yaml";

const buildWorkflowEnvironment = ({ skills, tools, portable }, jobEnv, stepEnv) => {
  const workflowExpressions = {
    "inputs.tag": "v0.32.0",
    "github.event_name": "workflow_dispatch",
    "github.repository": "example/project",
    "steps.release.outputs.release_sha": "a".repeat(40),
    "steps.release.outputs.package_status": "pass",
    "steps.release.outputs.openai_sha": tools.sha256,
    "steps.release.outputs.skills_only_sha": skills.sha256,
    "steps.release.outputs.portable_sha": portable.sha256,
    "steps.release.outputs.openai_bytes": String(tools.bytes),
    "steps.release.outputs.skills_only_bytes": String(skills.bytes),
    "steps.release.outputs.portable_bytes": String(portable.bytes),
    "steps.assets.outputs.status": "pass",
    "steps.assets.outputs.published_openai_sha": tools.sha256,
    "steps.assets.outputs.published_skills_only_sha": skills.sha256,
    "steps.assets.outputs.published_portable_sha": portable.sha256,
    "steps.assets.outputs.optional_plugin_receipts": "[]",
    "steps.attestation.outputs.status": "verified",
    "steps.verifier.outputs.verifier_sha": "b".repeat(40),
    "steps.verifier.outputs.verifier_ref":
      "example/project/.github/workflows/post-release-evidence.yml@refs/heads/main",
    "steps.verifier.outputs.protected_default_branch": "true",
  };

  const fixtureEnvironment = { ...process.env, GITHUB_REPOSITORY: "example/project" };

  const expandWorkflowEnvironment = (values) => {
    for (const [name, template] of Object.entries(values ?? {})) {
      fixtureEnvironment[name] = template.replaceAll(
        /\$\{\{\s*(?<expression>[^}]+?)\s*\}\}/gu,
        (...match) => {
          const { expression } = match.at(-1);

          assert.ok(
            expression in workflowExpressions,
            `fixture value missing for workflow expression: ${expression}`,
          );

          return workflowExpressions[expression];
        },
      );
    }
  };

  expandWorkflowEnvironment(jobEnv);
  expandWorkflowEnvironment(stepEnv);

  return fixtureEnvironment;
};

const checkValidReceipt = (workflowReceipt, validateReceipt, { skills, tools, portable }) => {
  assert.equal(workflowReceipt.status, "pass");
  assert.deepEqual(
    workflowReceipt.artifacts.map(({ name, sha256, publishedSha256, bytes }) => ({
      name,
      sha256,
      publishedSha256,
      bytes,
    })),
    [
      {
        name: "openai-skills-only.zip",
        sha256: skills.sha256,
        publishedSha256: skills.sha256,
        bytes: skills.bytes,
      },
      {
        name: "openai-tools.zip",
        sha256: tools.sha256,
        publishedSha256: tools.sha256,
        bytes: tools.bytes,
      },
      {
        name: "portable.zip",
        sha256: portable.sha256,
        publishedSha256: portable.sha256,
        bytes: portable.bytes,
      },
    ],
  );
  assert.deepEqual(workflowReceipt.attestation.subjects, [
    { name: "openai-skills-only.zip", sha256: skills.sha256 },
    { name: "openai-tools.zip", sha256: tools.sha256 },
    { name: "portable.zip", sha256: portable.sha256 },
  ]);
  const validReceiptValidation = validateReceipt(workflowReceipt, "valid-three-zip");
  assert.equal(validReceiptValidation.status, 0, validReceiptValidation.stderr);
};

const checkInvalidReceipts = (workflowReceipt, validateReceipt) => {
  const invalidWorkflowReceipt = (mutate, label) => {
    const candidate = structuredClone(workflowReceipt);
    mutate(candidate);
    assert.notEqual(validateReceipt(candidate, label).status, 0, label);
  };

  invalidWorkflowReceipt((candidate) => {
    candidate.artifacts.pop();
  }, "missing-archive-artifact");
  invalidWorkflowReceipt((candidate) => {
    candidate.artifacts.push(structuredClone(candidate.artifacts[0]));
  }, "duplicate-archive-artifact");
  invalidWorkflowReceipt((candidate) => {
    [candidate.artifacts[0].name, candidate.artifacts[1].name] = [
      candidate.artifacts[1].name,
      candidate.artifacts[0].name,
    ];
  }, "swapped-archive-artifacts");
  invalidWorkflowReceipt((candidate) => {
    candidate.attestation.subjects.pop();
  }, "missing-attestation-subject");
  invalidWorkflowReceipt((candidate) => {
    candidate.attestation.subjects.push(structuredClone(candidate.attestation.subjects[0]));
  }, "duplicate-attestation-subject");
  invalidWorkflowReceipt((candidate) => {
    [candidate.attestation.subjects[0].name, candidate.attestation.subjects[1].name] = [
      candidate.attestation.subjects[1].name,
      candidate.attestation.subjects[0].name,
    ];
  }, "swapped-attestation-subjects");
  invalidWorkflowReceipt((candidate) => {
    candidate.attestation.subjects[0].sha256 = "f".repeat(64);
  }, "mismatched-attestation-digest");
};

const loadReceiptStep = (root) => {
  const workflow = loadYaml(
    fs.readFileSync(path.join(root, ".github/workflows/post-release-evidence.yml"), "utf-8"),
  );

  const receiptStep = workflow.jobs.verify.steps.find((step) =>
    step.name?.includes("Write sanitized post-release receipt"),
  );

  assert.ok(receiptStep?.run, "the workflow receipt step must exist");

  return { jobEnv: workflow.jobs.verify.env, receiptStep };
};

export const checkWorkflowReceipt = ({
  root,
  directory,
  skills,
  tools,
  portable,
  receiptSchemaPath,
}) => {
  const { jobEnv, receiptStep } = loadReceiptStep(root);

  const fixtureEnvironment = buildWorkflowEnvironment(
    { skills, tools, portable },
    jobEnv,
    receiptStep.env,
  );

  const workflowFixture = path.join(directory, "workflow-receipt");
  fs.mkdirSync(workflowFixture);
  fs.symlinkSync(path.join(root, "scripts"), path.join(workflowFixture, "scripts"), "dir");
  const workflowReceiptPath = path.join(workflowFixture, "post-release-receipt.json");
  fixtureEnvironment.GITHUB_OUTPUT = path.join(workflowFixture, "github-output");
  fs.writeFileSync(fixtureEnvironment.GITHUB_OUTPUT, "");
  assert.equal(fixtureEnvironment.SKILLS_ONLY_SHA, skills.sha256);
  assert.equal(fixtureEnvironment.SKILLS_ONLY_BYTES, String(skills.bytes));
  assert.equal(fixtureEnvironment.PUBLISHED_SKILLS_ONLY_SHA, skills.sha256);

  const workflowRun = spawnSync("bash", ["-euo", "pipefail", "-c", receiptStep.run], {
    cwd: workflowFixture,
    env: fixtureEnvironment,
    encoding: "utf-8",
  });

  assert.equal(workflowRun.status, 0, workflowRun.stderr || workflowRun.stdout);

  const validateReceipt = (receipt, name) => {
    const candidatePath = path.join(workflowFixture, `${name}.json`);
    fs.writeFileSync(candidatePath, JSON.stringify(receipt));

    return spawnSync(
      process.execPath,
      [
        path.join(root, "scripts/release/validate-post-release-receipt.mjs"),
        "--schema",
        receiptSchemaPath,
        "--file",
        candidatePath,
      ],
      { cwd: workflowFixture, env: fixtureEnvironment, encoding: "utf-8" },
    );
  };

  const workflowReceipt = JSON.parse(fs.readFileSync(workflowReceiptPath, "utf-8"));
  checkValidReceipt(workflowReceipt, validateReceipt, { skills, tools, portable });
  checkInvalidReceipts(workflowReceipt, validateReceipt);
};

export const checkRenderedReceipt = ({ root, directory, skills, tools, portable }) => {
  const receiptFile = path.join(directory, "receipt.json");

  const env = {
    ...process.env,
    RECEIPT_TAG: "v0.32.0",
    SOURCE_COMMIT: "a".repeat(40),
    REPOSITORY: "example/project",
    SIGNER_WORKFLOW: "example/project/.github/workflows/publish-release.yml",
    SIGNER_DIGEST: "a".repeat(40),
    SOURCE_REF: "refs/heads/main",
    OPENAI_SHA: tools.sha256,
    OPENAI_BYTES: String(tools.bytes),
    SKILLS_ONLY_SHA: skills.sha256,
    SKILLS_ONLY_BYTES: String(skills.bytes),
    PORTABLE_SHA: portable.sha256,
    PORTABLE_BYTES: String(portable.bytes),
  };

  execFileSync(
    process.execPath,
    [
      "scripts/release/render-post-release-receipt.mjs",
      "--render",
      "pre_release_archive",
      "--file",
      receiptFile,
    ],
    { cwd: root, env },
  );
  execFileSync(
    process.execPath,
    ["scripts/release/validate-post-release-receipt.mjs", "--file", receiptFile],
    { cwd: root, env },
  );
  const receipt = JSON.parse(fs.readFileSync(receiptFile, "utf-8"));
  receipt.artifacts = receipt.artifacts.filter((item) => item.name !== "openai-skills-only.zip");
  fs.writeFileSync(receiptFile, JSON.stringify(receipt));
  assert.notEqual(
    spawnSync(
      process.execPath,
      ["scripts/release/validate-post-release-receipt.mjs", "--file", receiptFile],
      { cwd: root, env },
    ).status,
    0,
    "an attested receipt cannot omit one profile",
  );
};

export const checkInvalidSubjects = ({ doc, errors, skillsOnlyProfile, openaiProfile }) => {
  const invalid = (mutate, description) => {
    const candidate = structuredClone(doc);
    mutate(candidate);
    assert.notEqual(errors(candidate).length, 0, description);
  };

  invalid((d) => {
    delete d.subjects.openaiSkillsOnly;
  }, "both profile subjects are required");
  invalid((d) => {
    d.subjects.openaiSkillsOnly.name = d.subjects.openai.name;
  }, "archive names cannot be swapped or duplicated");
  invalid((d) => {
    d.subjects.openai.sha256 = "b".repeat(64);
  }, "changed package bytes are rejected");
  invalid((d) => {
    d.openaiProfile.pluginId = skillsOnlyProfile.pluginId;
  }, "profile identities cannot be swapped");
  invalid((d) => {
    d.openaiSkillsOnlyProfile.transport = "http";
  }, "skills-only cannot silently become MCP");
  invalid((d) => {
    d.openaiSkillsOnlyProfile.version = "1.19.5";
  }, "skills-only version must match the bundled release version");
  invalid((d) => {
    d.openaiSkillsOnlyProfile.listingUrl = openaiProfile.listingUrl;
  }, "portal targets must remain distinct");
  const downgraded = structuredClone(doc);
  downgraded.schemaVersion = 1;
  delete downgraded.subjects.openaiSkillsOnly;
  delete downgraded.openaiSkillsOnlyProfile;
  downgraded.subjects.openai.name = "openai.zip";
  assert.notEqual(
    errors(downgraded).length,
    0,
    "a dual-profile release cannot use the legacy subject schema",
  );
};
