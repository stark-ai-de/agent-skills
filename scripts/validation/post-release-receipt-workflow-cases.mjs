import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const workflowStepBlock = function workflowStepBlock(workflow, stepName) {
  const nameIndex = workflow.indexOf(stepName);
  assert.notEqual(nameIndex, -1, `workflow step is missing: ${stepName}`);
  const start = workflow.lastIndexOf("\n      - name:", nameIndex);
  assert.notEqual(start, -1, `workflow step boundary is missing: ${stepName}`);
  const next = workflow.indexOf("\n      - name:", nameIndex + stepName.length);

  return workflow.slice(start, next === -1 ? workflow.length : next);
};

const publishWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/publish-release.yml"),
  "utf-8",
);

const postReleaseWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/post-release-evidence.yml"),
  "utf-8",
);

const postReleaseAction = fs.readFileSync(
  path.join(repositoryRoot, ".github/actions/post-release-subjects/action.yml"),
  "utf-8",
);

const attestWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/attest-release.yml"),
  "utf-8",
);

const rendererImplementationSource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/lib/post-release-receipt-renderer.mjs"),
  "utf-8",
);

assert.ok(
  publishWorkflow.indexOf("Recheck GitHub Release reconciliation") <
    publishWorkflow.indexOf("Attest release subjects"),
  "read-only reconciliation must precede any new attestation",
);

assert.doesNotMatch(publishWorkflow, /Verify tag and release do not exist/u);

assert.ok(
  !publishWorkflow.includes("node scripts/release/prepare-release-subjects.mjs"),
  "publication proof must not package release subjects twice",
);

assert.doesNotMatch(publishWorkflow, /npm run validate:release-proof/u);

assert.doesNotMatch(publishWorkflow, /verify-release-reproducibility/u);

assert.match(publishWorkflow, /test -z "\$\(git status --porcelain --untracked-files=all\)"/u);

assert.match(publishWorkflow, /test "\$\{GITHUB_SHA\}" = "\$\{RELEASE_SHA\}"/u);

assert.match(publishWorkflow, /test "\$\{GITHUB_REF\}" = "\$\{expected_ref\}"/u);

assert.match(publishWorkflow, /test "\$\{WORKFLOW_REF\}" = "\$\{expected_workflow_ref\}"/u);

assert.match(publishWorkflow, /test "\$\{WORKFLOW_SHA\}" = "\$\{RELEASE_SHA\}"/u);

assert.equal(
  publishWorkflow.match(/verify-main-release-candidate\.mjs/gu)?.length,
  2,
  "readiness and publication must independently verify protected-main containment",
);

assert.equal(
  publishWorkflow.match(/--source-state clean/gu)?.length,
  2,
  "both publication subject validations must require clean source state",
);

for (const constraint of [
  /--signer-workflow "\$GITHUB_REPOSITORY\/\.github\/workflows\/publish-release\.yml"/u,
  /--signer-digest "\$RELEASE_SHA"/u,
  /--source-digest "\$RELEASE_SHA"/u,
  /--source-ref refs\/heads\/main/u,
  /--repo "\$GITHUB_REPOSITORY"/u,
]) {
  assert.match(publishWorkflow, constraint);
  assert.match(postReleaseWorkflow, constraint);
}

assert.doesNotMatch(publishWorkflow, /gh release upload[\s\S]*--clobber/u);

for (const [workflow, pathName] of [
  [postReleaseWorkflow, "post-release-evidence.yml"],
  [attestWorkflow, "attest-release.yml"],
]) {
  const verifierBlock = workflowStepBlock(workflow, "Resolve trusted verifier source");
  assert.match(verifierBlock, /github\.workflow_ref/u);
  assert.match(verifierBlock, /github\.workflow_sha/u);
  assert.match(verifierBlock, /\.default_branch/u);
  assert.match(verifierBlock, /branches\/\$\{default_branch\}/u);
  assert.match(verifierBlock, /\$\{protected\}" != "true"/u);
  assert.match(verifierBlock, new RegExp(`${pathName.replaceAll(".", "\\.")}@refs/heads/`, "u"));
  assert.doesNotMatch(workflow, /ref: \$\{\{ github\.sha \}\}/u);
  assert.match(workflow, /ref: \$\{\{ steps\.verifier\.outputs\.verifier_sha \}\}/u);
  assert.match(workflow, /verifier-sha: \$\{\{ steps\.verifier\.outputs\.verifier_sha \}\}/u);
  assert.match(workflow, /verifier-ref: \$\{\{ steps\.verifier\.outputs\.verifier_ref \}\}/u);
}

assert.doesNotMatch(
  postReleaseWorkflow,
  /RUNNER_TEMP\/write-run-summary\/action\.yml/u,
  "post-release caller must not duplicate summary-helper preservation",
);

assert.doesNotMatch(
  attestWorkflow,
  /RUNNER_TEMP\/write-run-summary\/action\.yml/u,
  "attestation caller must not duplicate summary-helper preservation",
);

assert.match(postReleaseWorkflow, /uses: \.\/\.github\/actions\/post-release-subjects/u);

assert.match(attestWorkflow, /uses: \.\/\.github\/actions\/post-release-subjects/u);

assert.match(postReleaseWorkflow, /--release-sha "\$\{RELEASE_SHA\}"/u);

const publishedSubjectComparison = workflowStepBlock(
  postReleaseWorkflow,
  "Compare published release subjects",
);

assert.match(
  publishedSubjectComparison,
  /jq -e 'index\("release-subject\.json"\) != null'[\s\S]*"\$\{asset_names_file\}"/u,
  "the workflow must select the metadata download from the observed release assets",
);

assert.doesNotMatch(
  publishedSubjectComparison,
  /RELEASE_TAG\}" != "v0\.20\.1/u,
  "the workflow must leave version-specific asset policy to the release-subject comparator",
);

assert.match(
  postReleaseWorkflow,
  /Prepare tag-bound release subjects[\s\S]*?continue-on-error: true[\s\S]*?uses: \.\/\.github\/actions\/post-release-subjects/u,
  "only the evidence-preserving post-release caller may continue after preparation failure",
);

for (const stepName of [
  "Compare published release subjects",
  "Verify tag-bound attestations",
  "Write sanitized post-release receipt",
  "Validate the sanitized receipt",
  "Upload post-release evidence",
]) {
  assert.match(
    workflowStepBlock(postReleaseWorkflow, stepName),
    /\n {8}if: \$\{\{ always\(\) \}\}/u,
    `${stepName} must run under always()`,
  );
}

assert.ok(
  postReleaseWorkflow.indexOf("Upload post-release evidence") <
    postReleaseWorkflow.indexOf("Require valid post-release evidence"),
  "blocked receipt upload must precede the terminal failure gate",
);

assert.match(
  postReleaseWorkflow,
  /Require valid post-release evidence[\s\S]*steps\.release\.outcome != 'success'[\s\S]*steps\.receipt\.outcome != 'success'[\s\S]*steps\.receipt-validation\.outcome != 'success'[\s\S]*steps\.receipt\.outputs\.status != 'pass'[\s\S]*steps\.receipt\.outputs\.status != 'retrospective'/u,
  "terminal gate must reject preparation, rendering, validation, and receipt-status failures",
);

assert.match(postReleaseAction, /RELEASE_TAG: \$\{\{ inputs\.tag \}\}/u);

assert.match(postReleaseAction, /--tag "\$RELEASE_TAG"/u);

assert.match(postReleaseAction, /verifier-sha:[\s\S]*required: true/u);

assert.match(postReleaseAction, /verifier-ref:[\s\S]*required: true/u);

assert.match(postReleaseAction, /WORKFLOW_SHA: \$\{\{ github\.workflow_sha \}\}/u);

assert.match(postReleaseAction, /WORKFLOW_REF: \$\{\{ github\.workflow_ref \}\}/u);

assert.match(postReleaseAction, /checkout_sha=\$\(git rev-parse HEAD\)/u);

assert.doesNotMatch(
  postReleaseAction,
  /--tag "\$\{\{ inputs\.tag \}\}"/u,
  "release tags must reach the resolver through a quoted environment variable",
);

assert.match(postReleaseAction, /set -euo pipefail/u);

assert.doesNotMatch(
  postReleaseAction,
  /set \+e/u,
  "release-subject preparation failures must fail the composite action",
);

assert.doesNotMatch(
  postReleaseAction,
  /continue-on-error/u,
  "the fail-fast composite action must not suppress preparation failures",
);

assert.ok(
  postReleaseAction.indexOf("Capture the current receipt contract") <
    postReleaseAction.indexOf("Resolve and check out the exact release tag"),
);

assert.ok(
  postReleaseAction.indexOf("Install dependencies") <
    postReleaseAction.indexOf("Prepare tag-bound release subjects"),
);

assert.ok(
  postReleaseAction.indexOf("Prepare tag-bound release subjects") <
    postReleaseAction.indexOf("Restore the current receipt contract"),
  "current helpers must be restored only after the clean exact-tag preparation",
);

assert.match(
  postReleaseAction,
  /node "\$RUNNER_TEMP\/post-release-contract\/scripts\/release\/prepare-release-subjects\.mjs"/u,
);

assert.doesNotMatch(postReleaseAction, /mkdir -p -- "\$\{subjects_path\}"/u);

assert.doesNotMatch(
  attestWorkflow,
  /continue-on-error/u,
  "the attestation caller must remain fail-fast",
);

assert.match(attestWorkflow, /PREPARATION_OUTCOME: \$\{\{ steps\.release\.outcome \}\}/u);

assert.match(
  attestWorkflow,
  /PACKAGE_STATUS: \$\{\{ steps\.release\.outputs\.package_status \}\}/u,
);

assert.match(attestWorkflow, /RELEASE_SHA: \$\{\{ steps\.release\.outputs\.release_sha \}\}/u);

assert.match(attestWorkflow, /WORKFLOW_SHA: \$\{\{ steps\.verifier\.outputs\.verifier_sha \}\}/u);

assert.match(
  attestWorkflow,
  /WORKFLOW_SHA\}" != "\$\{RELEASE_SHA\}/u,
  "current release attestations must bind the workflow source to the resolved tag source",
);

assert.match(
  attestWorkflow,
  /RELEASE_TAG\}" = "v0\.19\.1"[\s\S]*PACKAGE_STATUS\}" != "not_applicable"[\s\S]*PACKAGE_STATUS\}" != "pass"/u,
  "attestation must enforce v0.19.1/not_applicable and current/pass pairings",
);

assert.doesNotMatch(publishWorkflow, /SHA256SUMS|IDENTITY/u);

assert.match(
  postReleaseWorkflow,
  /VERIFIER_SHA: \$\{\{ steps\.verifier\.outputs\.verifier_sha \}\}/u,
);

assert.match(postReleaseWorkflow, /PROTECTED_DEFAULT_BRANCH:/u);

assert.match(postReleaseWorkflow, /SIGNER_WORKFLOW:/u);

assert.match(postReleaseWorkflow, /SIGNER_DIGEST:/u);

assert.match(postReleaseWorkflow, /SOURCE_REF: refs\/heads\/main/u);

assert.ok(
  postReleaseWorkflow.includes("uses: ./.github/actions/write-run-summary"),
  "post-release summary must resolve from the restored helper",
);

assert.ok(
  attestWorkflow.includes("uses: ./.github/actions/write-run-summary"),
  "attestation summary must resolve from the restored helper",
);

assert.match(rendererImplementationSource, /not_a_client_lifecycle_receipt/u);

assert.doesNotMatch(rendererImplementationSource, /manual_web_desktop_evidence_required/u);
