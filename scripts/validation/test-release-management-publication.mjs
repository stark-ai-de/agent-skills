import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const read = function read(relative) {
  return fs.readFileSync(path.join(repositoryRoot, relative), "utf-8");
};

const validateWorkflow = read(".github/workflows/validate.yml");
const publishWorkflow = read(".github/workflows/publish-release.yml");
const evidenceWorkflow = read(".github/workflows/post-release-evidence.yml");

const [readiness, publishAndCompletion] = publishWorkflow.split("\n  publish:");

assert.doesNotMatch(readiness, /^\s+(?:contents|actions|attestations|id-token): write$/mu);

assert.doesNotMatch(readiness, /actions\/attest@|reconcile-github-release\.mjs apply/u);

const [publishJob] = publishAndCompletion.split("\n  release-completion:");
const [, completionJob] = publishWorkflow.split("\n  release-completion:");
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

assert.match(completionJob, /verify-release-completion\.mjs/u);

assert.match(completionJob, /--profile new-remote/u);

assert.match(completionJob, /--profile existing-skills-only/u);

assert.match(completionJob, /--max-wait-seconds 600/u);

assert.match(completionJob, /--poll-interval-seconds 15/u);

assert.match(validateWorkflow, /Verify generated release-PR provenance/u);

assert.match(validateWorkflow, /verify-release-please-merge\.mjs/u);

assert.doesNotMatch(validateWorkflow.split("\nconcurrency:")[0], /issues: read/u);

assert.match(evidenceWorkflow, /^on:\n {2}workflow_dispatch:/mu);

assert.match(evidenceWorkflow, /^run-name: Post-release Evidence · \$\{\{ inputs\.tag \}\}$/mu);

assert.doesNotMatch(evidenceWorkflow, /release:\n\s+types:|release\.published/u);

assert.doesNotMatch(
  evidenceWorkflow,
  /gh api \\\n\s+--paginate \\\n\s+--slurp \\\n[\s\S]{0,240}--jq/u,
  "GitHub CLI rejects --slurp when the same api call also formats through --jq",
);

assert.match(
  evidenceWorkflow,
  /gh api \\\n\s+--paginate \\\n[\s\S]{0,240}\| \\\n\s+jq -s 'add \| map\(\.name\) \| sort'/u,
  "all GitHub API pages must become one sorted JSON asset-name array",
);

const managerScript = read("scripts/release/manage-release.mjs");
const completionTransport = read("scripts/release/release-completion-github.mjs");

assert.match(read("scripts/release/release-status.mjs"), /tagName,isLatest,isDraft,publishedAt/u);

assert.doesNotMatch(
  read("scripts/release/release-status.mjs"),
  /tagName,isLatest,isDraft,publishedAt,url/u,
);

assert.match(managerScript, /repos\/\$\{repository\}\/releases\/latest/u);

assert.doesNotMatch(managerScript, /"assets,isLatest,isDraft,url"/u);

assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /displayTitle,status,conclusion,headBranch,event,createdAt,url/u,
);

assert.match(managerScript, /postReleaseEvidenceTitle\(tag\)/u);

assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /evidenceRunCoversRelease\(evidence, stateChangedAt/u,
);

assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /selectPostReleaseEvidenceRun\(evidenceRuns, tag, \{ requireSuccess: true \}\)/u,
);

assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /JSON\.stringify\(assetNames\) !== JSON\.stringify\(required\)/u,
);

assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /tagIdentity\.annotated === true/u,
);

assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /commit === tagIdentity\.commit/u,
);

assert.match(
  read("scripts/release/release-setup-check.mjs"),
  /\.github\/workflows\/publish-release\.yml/u,
);

assert.match(managerScript, /pending_deployments/u);

assert.match(
  read("scripts/release/release-setup-check.mjs"),
  /repos\/\$\{repository\}\/labels\?per_page=100/u,
);

assert.match(
  read("scripts/release/release-setup-check.mjs"),
  /Release Please lifecycle labels are missing/u,
);

assert.match(
  read("scripts/release/release-setup-check.mjs"),
  /RELEASE_PLEASE_APP_CLIENT_ID", "token creation"/u,
);

assert.match(
  read("scripts/release/release-setup-check.mjs"),
  /RELEASE_PLEASE_APP_ID", "release provenance"/u,
);

assert.match(completionTransport, /"--method", "GET"/u);

assert.doesNotMatch(completionTransport, /"--method", "(?:POST|PATCH|PUT|DELETE)"/u);

assert.match(managerScript, /--recovery-release-sha/u);

assert.match(read("scripts/lib/release-approval.mjs"), /Publish Release · recovery/u);

assert.match(
  read("scripts/release/release-approval-provenance.mjs"),
  /verify-prepublication-release-recovery\.mjs/u,
);

for (const command of [
  "status",
  "setup-check",
  "impact",
  "release-pr",
  "publish-plan",
  "publish",
  "approve",
  "post-release",
  "openai-handoff",
]) {
  assert.match(managerScript, new RegExp(`(?:case |")${command}`, "u"));
}

assert.doesNotMatch(managerScript, /commandResult\("git"|\["release", "create"\]/u);
