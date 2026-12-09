import "./test-release-management-publication.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const read = function read(relative) {
  return fs.readFileSync(path.join(repositoryRoot, relative), "utf-8");
};

const occurrences = function occurrences(text, pattern) {
  return [...text.matchAll(pattern)].length;
};

const releasePleaseWorkflow = read(".github/workflows/release-please.yml");
const validateWorkflow = read(".github/workflows/validate.yml");
const publishWorkflow = read(".github/workflows/publish-release.yml");
const candidateVerifier = read("scripts/release/verify-main-release-candidate.mjs");
const releaseProvenanceVerifier = read("scripts/release/verify-release-please-merge.mjs");
const recoveryVerifier = read("scripts/release/verify-prepublication-release-recovery.mjs");
const recoverySubjectVerifier = read("scripts/release/verify-release-recovery-subjects.mjs");
const actionlintConfig = read(".github/actionlint.yaml");
const formatIgnore = read(".oxfmtignore");

assert.match(recoveryVerifier, /subject_set: result\.subjectSet/u);

assert.match(
  publishWorkflow,
  /recovery_subject_set: \$\{\{ steps\.release-recovery\.outputs\.subject_set \}\}/u,
);

assert.match(publishWorkflow, /name: openai\.zip[\s\S]*recovery_subject_set == 'legacy'/u);

assert.match(
  publishWorkflow,
  /name: openai-tools\.zip[\s\S]*recovery_subject_set == 'multi-profile'/u,
);

assert.match(recoverySubjectVerifier, /releaseAssetNamesForTag\(`v\$\{releaseVersion\}`\)/u);

assert.match(
  formatIgnore,
  /^CHANGELOG\.md$/mu,
  "the Release Please-owned root changelog must remain outside formatter ownership",
);

assert.match(releasePleaseWorkflow, /actions\/create-github-app-token@v3/u);

assert.match(releasePleaseWorkflow, /client-id: \$\{\{ vars\.RELEASE_PLEASE_APP_CLIENT_ID \}\}/u);

assert.doesNotMatch(releasePleaseWorkflow, /^\s+app-id:/mu);

assert.match(actionlintConfig, /actionlint 1\.7\.12 embeds the pre-client-id v3 metadata/u);

assert.equal(
  occurrences(actionlintConfig, /missing input "app-id" which is required/gu),
  2,
  "the temporary actionlint exception must stay scoped to the two token workflows",
);

assert.equal(
  occurrences(actionlintConfig, /input "client-id" is not defined/gu),
  2,
  "the temporary actionlint exception must stay scoped to the two token workflows",
);

for (const permission of ["contents", "pull-requests", "issues"]) {
  assert.match(releasePleaseWorkflow, new RegExp(`permission-${permission}: write`, "u"));
}

assert.match(releasePleaseWorkflow, /googleapis\/release-please-action@v5/u);

assert.match(releasePleaseWorkflow, /classify-release-please-trigger\.mjs --github-output/u);

assert.match(releasePleaseWorkflow, /id: release-config/u);

assert.match(
  releasePleaseWorkflow,
  /echo "config_file=release-please-config\.v0\.21\.0\.json" >> "\$GITHUB_OUTPUT"/u,
);

assert.match(
  releasePleaseWorkflow,
  /config-file: \$\{\{ steps\.release-config\.outputs\.config_file \}\}/u,
);

assert.doesNotMatch(releasePleaseWorkflow, /^\s+release-as:/mu);

assert.match(releasePleaseWorkflow, /fetch-depth: 0/u);

assert.match(releasePleaseWorkflow, /ref: \$\{\{ github\.sha \}\}/u);

assert.match(releasePleaseWorkflow, /git fetch --no-tags --depth=1 origin "\$\{BEFORE_SHA\}"/u);

assert.match(releasePleaseWorkflow, /Verify trusted protected-main source/u);

assert.match(releasePleaseWorkflow, /expected_workflow_ref=.*release-please\.yml/u);

assert.match(releasePleaseWorkflow, /branches\/main" --jq '\.protected'/u);

assert.ok(
  releasePleaseWorkflow.indexOf("Verify trusted protected-main source") <
    releasePleaseWorkflow.indexOf("actions/create-github-app-token@v3") &&
    releasePleaseWorkflow.indexOf("classify-release-please-trigger.mjs") <
      releasePleaseWorkflow.indexOf("actions/create-github-app-token@v3"),
  "trusted main and merged release PRs must be verified before creating a write token",
);

assert.equal(occurrences(validateWorkflow, /^\s+archive: false$/gmu), 4);

for (const asset of [
  "openai-skills-only.zip",
  "openai-tools.zip",
  "portable.zip",
  "release-subject.json",
]) {
  assert.match(validateWorkflow, new RegExp(`name: ${asset.replace(".", "\\.")}`, "u"));
}

assert.equal(occurrences(publishWorkflow, /actions\/download-artifact@v8/gu), 15);

assert.equal(occurrences(publishWorkflow, /^\s+skip-decompress: true$/gmu), 15);

assert.match(publishWorkflow, /^\s+environment: release$/mu);

assert.match(publishWorkflow, /^\s+RELEASE_ENVIRONMENT: release$/mu);

assert.doesNotMatch(publishWorkflow, /mark_latest|mark-latest/u);

assert.match(
  publishWorkflow,
  /release_candidate: \$\{\{ \(steps\.release-intent\.outputs\.contract_kind == 'release-pr' && steps\.release-provenance\.outputs\.authorized == 'true'\) \|\| steps\.release-recovery\.outputs\.authorized == 'true' \}\}/u,
);

assert.match(publishWorkflow, /candidate_sha: \$\{\{ github\.sha \}\}/u);

assert.match(
  publishWorkflow,
  /run-name: \$\{\{ inputs\.recovery_release_sha != '' && format\('Publish Release · recovery \{0\}', inputs\.recovery_release_sha\) \|\| 'Publish Release' \}\}/u,
);

assert.match(publishWorkflow, /^\s+recovery_release_sha:$/mu);

assert.match(publishWorkflow, /verify-prepublication-release-recovery\.mjs/u);

assert.match(publishWorkflow, /verify-release-recovery-subjects\.mjs/u);

assert.match(publishWorkflow, /origin_validate_run_id/u);

assert.match(publishWorkflow, /release-origin-subjects/u);

assert.match(publishWorkflow, /subject_set: \$\{\{ steps\.version\.outputs\.subject_set \}\}/u);

assert.match(
  publishWorkflow,
  /Attest legacy release subjects[\s\S]*release-subjects\/openai\.zip/u,
);

assert.match(
  publishWorkflow,
  /Verify legacy release attestations[\s\S]*release-subjects\/openai\.zip/u,
);

assert.match(publishWorkflow, /sha256sum release-subjects\/openai\.zip/u);

assert.match(publishWorkflow, /Reconcile historical OpenAI handoff[\s\S]*legacy-openai-handoff/u);

assert.match(
  publishWorkflow,
  /Verify complete historical OpenAI handoff[\s\S]*subject_set == 'legacy'/u,
);

assert.match(
  publishWorkflow,
  /ref: \$\{\{ needs\.publication-trigger\.outputs\.candidate_sha \}\}/u,
);

assert.equal(occurrences(publishWorkflow, /verify-main-release-candidate\.mjs/gu), 2);

assert.equal(
  occurrences(publishWorkflow, /bun exec "pnpm run release:notes > release-notes\.md"/gu),
  2,
);

assert.doesNotMatch(
  publishWorkflow,
  /node scripts\/release\/print-release-notes\.mjs > release-notes\.md/u,
);

assert.doesNotMatch(publishWorkflow, /main advanced after release readiness/u);

assert.match(candidateVerifier, /branches\/main/u);

assert.match(candidateVerifier, /compare\/\$\{candidateSha\}\.\.\.\$\{mainSha\}/u);

assert.match(candidateVerifier, /mainCandidateContainmentErrors/u);

assert.match(
  publishWorkflow,
  /pnpm run release:intent -- \\\n\s+--base-ref "\$\{base_sha\}" \\\n\s+--head-ref "\$\{GITHUB_SHA\}" \\\n\s+--github-output/u,
);

assert.match(
  publishWorkflow,
  /release-readiness:\n\s+needs: publication-trigger\n\s+if: \$\{\{ needs\.publication-trigger\.outputs\.readiness_required == 'true' \}\}/u,
);

assert.match(publishWorkflow, /verify-release-please-merge\.mjs/u);

assert.match(publishWorkflow, /--expected-app-id "\$EXPECTED_APP_ID"/u);

assert.match(recoveryVerifier, /PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS/u);

assert.match(recoveryVerifier, /releases\/tags\/\$\{tag\}/u);

assert.match(recoveryVerifier, /git\/ref\/tags\/\$\{tag\}/u);

assert.match(recoveryVerifier, /--workflow",\s+"validate\.yml"/u);

assert.doesNotMatch(
  recoveryVerifier,
  /compare\/\$\{candidateSha\}\.\.\.\$\{branch\?\.commit\?\.sha\}\?per_page=/u,
  "approval containment must use GitHub's unpaginated comparison head guarantee",
);

assert.doesNotMatch(recoveryVerifier, /reconcile-github-release|release create|git push/u);

assert.match(recoverySubjectVerifier, /readFileSync\(left\)\.equals\(fs\.readFileSync\(right\)\)/u);

assert.match(recoverySubjectVerifier, /validateReleaseSubjectFile/u);

assert.doesNotMatch(releaseProvenanceVerifier, /ghJson\(`apps\//u);

assert.doesNotMatch(publishWorkflow, /gh api "apps\/\$\{APP_SLUG\}"/u);

assert.match(publishWorkflow, /Publication mutation supports only v0\.21\.0 and newer releases/u);

assert.match(
  publishWorkflow,
  /always\(\) && steps\.reconciliation-apply\.outputs\.post_release_dispatch_required == 'true'/u,
);
