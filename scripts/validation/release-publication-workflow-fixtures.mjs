import assert from "node:assert/strict";
import fs from "node:fs";

const publishWorkflow = fs.readFileSync(
  new URL("../../.github/workflows/publish-release.yml", import.meta.url),
  "utf-8",
);

const [readiness, publication] = publishWorkflow.split("\n  publish:");

assert.doesNotMatch(readiness, /^\s+(?:contents|actions|attestations|id-token): write$/mu);

assert.doesNotMatch(readiness, /actions\/attest@|reconcile-github-release\.mjs apply/u);

const [publishJob, completionJob] = publication.split("\n  release-completion:");
const environmentCheckIndex = publishJob.indexOf("check-release-environment.mjs");

assert.ok(environmentCheckIndex !== -1, "publish must preflight the protected environment");

assert.ok(environmentCheckIndex < publishJob.indexOf("pnpm/setup@v3"));

assert.ok(environmentCheckIndex < publishJob.indexOf("pnpm install"));

assert.ok(environmentCheckIndex < publishJob.indexOf("actions/attest@v4"));

assert.ok(environmentCheckIndex < publishJob.indexOf("reconcile-github-release.mjs apply"));

assert.match(publishJob, /persist-credentials: false/u);

assert.match(publishJob, /--ignore-scripts/u);

assert.match(publishJob, /^\s+artifact-metadata: write$/mu);

assert.match(
  publishJob,
  /if: \$\{\{ needs\.release-readiness\.outputs\.subject_set == 'multi-profile' && steps\.reconciliation\.outputs\.attestation_verification_required == 'true' \}\}/u,
);

assert.match(
  publishJob,
  /subject_set == 'legacy' && steps\.reconciliation\.outputs\.attestation_verification_required == 'true'/u,
);

assert.match(publishJob, /autorelease: tagged/u);

assert.match(publishJob, /autorelease%3A%20pending/u);

assert.match(publishJob, /permission-issues: write/u);

assert.match(publishJob, /client-id: \$\{\{ vars\.RELEASE_PLEASE_APP_CLIENT_ID \}\}/u);

assert.doesNotMatch(publishJob, /^\s+app-id:/mu);

assert.match(publishJob, /reconcile-openai-plugin-issue\.mjs apply/u);

assert.match(publishJob, /--subject-file release-subjects\/release-subject\.json/u);

assert.match(
  publishJob,
  /success\(\) && needs\.release-readiness\.outputs\.subject_set == 'multi-profile' && steps\.reconciliation-apply\.outputs\.release_published == 'true'/u,
);

assert.ok(
  publishJob.indexOf("Complete the generated release-PR lifecycle") <
    publishJob.indexOf("Reconcile OpenAI Tools handoff"),
  "the public handoff issue must follow release-PR lifecycle labels",
);

assert.match(publishJob, /id: openai-handoff/u);

assert.match(publishJob, /id: skills-only-handoff/u);

assert.match(publishJob, /id: legacy-openai-handoff/u);

assert.match(publishJob, /--profile new-remote/u);

assert.match(publishJob, /--profile existing-skills-only/u);

assert.match(publishJob, /--github-output "\$GITHUB_OUTPUT"/u);

for (const output of [
  "status",
  "reason",
  "plugin_version_changed",
  "issue_url",
  "issue_state",
  "marker",
]) {
  assert.match(publishJob, new RegExp(`steps\\.openai-handoff\\.outputs\\.${output}`, "u"));
  assert.match(publishJob, new RegExp(`steps\\.skills-only-handoff\\.outputs\\.${output}`, "u"));
}

assert.match(completionJob, /needs: \[publication-trigger, release-readiness, publish\]/u);

assert.match(completionJob, /if: \$\{\{ needs\.publish\.result == 'success' \}\}/u);

for (const permission of ["actions", "contents", "issues", "pull-requests"]) {
  assert.match(completionJob, new RegExp(`^\\s+${permission}: read$`, "mu"));
}

assert.doesNotMatch(completionJob, /^\s+\S+: write$/mu);

assert.doesNotMatch(completionJob, /^\s+environment:/mu);

assert.match(completionJob, /^\s+timeout-minutes: 12$/mu);

const completionInstall = completionJob.indexOf(
  "pnpm install --frozen-lockfile --prefer-offline --ignore-scripts",
);

assert.ok(
  completionInstall !== -1 &&
    completionInstall < completionJob.indexOf("verify-release-completion.mjs"),
);

assert.match(completionJob, /--profile new-remote/u);

assert.match(completionJob, /--profile existing-skills-only/u);

assert.match(completionJob, /--max-wait-seconds 600/u);

assert.match(completionJob, /--poll-interval-seconds 15/u);
