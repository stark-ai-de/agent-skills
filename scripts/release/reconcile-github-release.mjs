#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import {
  applyReleaseReconciliation,
  planReleaseReconciliation,
  releaseMutationAllowed,
} from "../lib/github-release-reconciliation.mjs";
import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import {
  evidenceRunCoversRelease,
  POST_RELEASE_EVIDENCE_WORKFLOW,
  selectPostReleaseEvidenceRun,
} from "../lib/post-release-evidence.mjs";
import {
  commandResult,
  ghJson,
  readLatestRelease,
  readMatchingRelease,
  readTagIdentity,
} from "./github-release-remote-reads.mjs";
import { verifyPublishAttestations } from "./github-release-attestations.mjs";
import { executeOperation } from "./github-release-operations.mjs";
import { normalizeObservedRelease } from "./github-release-observation.mjs";
import { parseArgs } from "./github-release-arguments.mjs";
import { inspectAssets } from "./github-release-remote-assets.mjs";
import { readLocalSubjects } from "./github-release-local-subjects.mjs";

const observationRetryWait = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));

const waitForReleaseObservation = function waitForReleaseObservation(observationRetry) {
  const delayMilliseconds = Math.min(1000 * 2 ** (observationRetry - 1), 8000);
  Atomics.wait(observationRetryWait, 0, 0, delayMilliseconds);
};

const readPostReleaseEvidence = function readPostReleaseEvidence(
  repository,
  tag,
  releaseUpdatedAt,
) {
  const runs = ghJson([
    "run",
    "list",
    "--repo",
    repository,
    "--workflow",
    POST_RELEASE_EVIDENCE_WORKFLOW,
    "--event",
    "workflow_dispatch",
    "--limit",
    "100",
    "--json",
    "displayTitle,status,conclusion,headBranch,event,createdAt,databaseId,url",
  ]);

  return evidenceRunCoversRelease(selectPostReleaseEvidenceRun(runs, tag), releaseUpdatedAt);
};

const observe = function observe(options, localSubjects) {
  const requiredAssetNames = releaseAssetNamesForTag(options.tag);
  const tagIdentity = readTagIdentity(options);
  const releaseResult = readMatchingRelease(options);
  let release = null;

  if (releaseResult.release) {
    const remote = releaseResult.release;

    const inspectedAssets = inspectAssets(
      {
        repository: options.repository,
        releaseId: remote.id,
        expectedSubjects: localSubjects.expectedSubjects,
        requiredAssetNames,
      },
      { ghJson, commandResult },
    );

    release = normalizeObservedRelease(remote, inspectedAssets, requiredAssetNames);
  }

  return {
    tagCommit: tagIdentity?.commit ?? null,
    tagAnnotated: tagIdentity?.annotated ?? null,
    release,
    ambiguousRelease: releaseResult.ambiguous,
    latestRelease: readLatestRelease(options.repository),
    requiredAssetNames,
    postReleaseEvidenceDispatched:
      release && !release.draft
        ? readPostReleaseEvidence(options.repository, options.tag, release.stateChangedAt)
        : false,
    attestationStatus: verifyPublishAttestations({
      repository: options.repository,
      releaseSha: options.releaseSha,
      subjectPaths: localSubjects.subjectPaths,
    }),
  };
};

const plan = function plan(options, observation, localSubjects) {
  return planReleaseReconciliation({
    tag: options.tag,
    releaseSha: options.releaseSha,
    expectedRelease: localSubjects.expectedRelease,
    ...observation,
  });
};

const apply = function apply(options, localSubjects) {
  const eventName = process.env.GITHUB_EVENT_NAME;
  const manualApply = eventName === "workflow_dispatch" && process.env.RELEASE_DRY_RUN === "false";
  const automaticApply = eventName === "push";

  if ((!manualApply && !automaticApply) || process.env.RELEASE_ENVIRONMENT !== "release") {
    throw new Error(
      "Apply mode requires a release-environment push or workflow_dispatch with dry_run=false",
    );
  }

  if (!releaseMutationAllowed(options.tag)) {
    throw new Error("Apply mode supports only v0.21.0 and newer release tags");
  }

  return applyReleaseReconciliation({
    tag: options.tag,
    releaseSha: options.releaseSha,
    expectedRelease: localSubjects.expectedRelease,
    observe: () => observe(options, localSubjects),
    execute: (operation, observation) =>
      executeOperation(operation, observation, options, localSubjects),
    waitBeforeObserve: waitForReleaseObservation,
  });
};

const appendGithubOutput = function appendGithubOutput(filePath, result) {
  if (!filePath) {
    return;
  }

  const fields = result ?? {};
  const operations = fields.operations?.map((operation) => operation.type).join(",") ?? "";
  const reason = String(fields.reason ?? "").replaceAll(/[\r\n]+/gu, " ");
  fs.appendFileSync(
    path.resolve(filePath),
    `${[
      `status=${fields.status ?? "blocked"}`,
      `reason=${reason}`,
      `requires_attestation=${fields.requiresAttestation === true}`,
      `attestation_verification_required=${fields.attestationVerificationRequired === true}`,
      `release_published=${fields.releasePublished === true}`,
      `post_release_dispatch_required=${fields.postReleaseDispatchRequired === true}`,
      `operations=${operations}`,
    ].join("\n")}\n`,
  );
};

export const runCli = function runCli(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const localSubjects = readLocalSubjects(options);

  if (options.mode === "plan") {
    const result = plan(options, observe(options, localSubjects), localSubjects);
    appendGithubOutput(options.githubOutput, result);
    console.log(JSON.stringify(result, null, 2));

    if (result.status === "blocked") {
      process.exitCode = 1;
    }

    return result;
  }

  try {
    const result = apply(options, localSubjects);
    appendGithubOutput(options.githubOutput, result);
    console.log(JSON.stringify(result, null, 2));

    return result;
  } catch (error) {
    appendGithubOutput(options.githubOutput, {
      status: "blocked",
      reason: error.message,
      postReleaseDispatchRequired: error.postReleaseDispatchRequired === true,
    });
    throw error;
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    runCli();
  } catch (error) {
    console.error(`GitHub release reconciliation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
