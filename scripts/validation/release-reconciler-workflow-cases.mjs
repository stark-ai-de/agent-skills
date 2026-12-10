import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const reconcilerSource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/release/reconcile-github-release.mjs"),
  "utf-8",
);

const remoteReadsSource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/release/github-release-remote-reads.mjs"),
  "utf-8",
);

const observationSource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/release/github-release-observation.mjs"),
  "utf-8",
);

const operationsSource = fs.readFileSync(
  path.join(repositoryRoot, "scripts/release/github-release-operations.mjs"),
  "utf-8",
);

const publishWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/publish-release.yml"),
  "utf-8",
);

const postReleaseWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/post-release-evidence.yml"),
  "utf-8",
);

const attestWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/attest-release.yml"),
  "utf-8",
);

assert.doesNotMatch(reconcilerSource + operationsSource, /--clobber/u);

assert.doesNotMatch(reconcilerSource + operationsSource, /--mark-latest/u);

assert.doesNotMatch(reconcilerSource + operationsSource, /git", \["push"/u);

assert.match(operationsSource, /repos\/\$\{options\.repository\}\/git\/tags/u);

assert.match(operationsSource, /repos\/\$\{options\.repository\}\/git\/refs/u);

assert.match(operationsSource, /tagger\[name\]=github-actions\[bot\]/u);

assert.match(operationsSource, /"make_latest=true"/u);

assert.match(remoteReadsSource, /releases\/latest/u);

assert.match(reconcilerSource, /eventName === "workflow_dispatch"/u);

assert.match(reconcilerSource, /eventName === "push"/u);

assert.match(reconcilerSource, /RELEASE_ENVIRONMENT !== "release"/u);

assert.match(operationsSource, /case "update_draft_metadata"/u);

assert.match(observationSource, /bodySha256/u);

assert.match(
  reconcilerSource,
  /if \(options\.mode === "plan"\) \{[\s\S]*?const result = plan\(options, observe\(options, localSubjects\), localSubjects\);[\s\S]*?return result;[\s\S]*?\}(?:\n){1,2} {2}try \{\n {4}const result = apply/u,
  "plan mode must return before the apply executor is reachable",
);

assert.match(reconcilerSource, /execute: \(operation, observation\) =>/u);

assert.match(
  publishWorkflow,
  /Attest release subjects[\s\S]*release_published != 'true'/u,
  "Publish Release must never create a new attestation for an already-published release",
);

assert.match(publishWorkflow, /actions: write/u);

assert.match(publishWorkflow, /artifact-metadata: write/u);

assert.match(
  reconcilerSource,
  /catch \(error\) \{[\s\S]*?appendGithubOutput\(options\.githubOutput,[\s\S]*?postReleaseDispatchRequired: error\.postReleaseDispatchRequired === true/u,
  "apply failures must persist the evidence-dispatch marker to GitHub outputs",
);

assert.match(
  publishWorkflow,
  /always\(\) && steps\.reconciliation-apply\.outputs\.post_release_dispatch_required == 'true'[\s\S]*gh workflow run post-release-evidence\.yml[\s\S]*--ref main[\s\S]*-f "tag=/u,
  "Publish Release must explicitly dispatch protected-main post-release evidence",
);

assert.doesNotMatch(postReleaseWorkflow, /\n {2}release:\n/u);

assert.doesNotMatch(attestWorkflow, /\n {2}release:\n/u);

assert.equal(
  publishWorkflow.match(/reconcile-github-release\.mjs plan/gu)?.length,
  2,
  "dry-run/readiness and apply jobs must independently plan current remote state",
);

assert.equal(publishWorkflow.match(/reconcile-github-release\.mjs apply/gu)?.length, 1);
