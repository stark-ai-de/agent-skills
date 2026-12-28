#!/usr/bin/env node
import { pluginRegistryPath, pluginSourcePath } from "../lib/plugin-source-path.mjs";
import { argument } from "../lib/cli-arguments.mjs";
import { runCliWhenInvoked } from "../lib/cli-entry.mjs";
import fs from "node:fs";
import process from "node:process";

import { isMultiProfileReleaseTag } from "../lib/release-assets.mjs";
import {
  PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS,
  prePublicationRecoveryErrors,
} from "../lib/release-management.mjs";
import { successfulMainValidateRun } from "../lib/release-validation-runs.mjs";
import {
  commandJson,
  ghApiJson,
  ghApiPages,
  releasePleaseProvenance,
  repositoryFile,
} from "./prepublication-recovery-github.mjs";

import { verifiedMacosRecovery } from "./v0420-recovery-validation.mjs";

const readOptions = (argv) => {
  const options = {
    repository: argument(argv, "--repository"),
    releaseOriginSha: argument(argv, "--release-origin"),
    candidateSha: argument(argv, "--candidate"),
    expectedAppId: argument(argv, "--expected-app-id"),
    githubOutput: argv.includes("--github-output") ? process.env.GITHUB_OUTPUT : null,
    jsonOutput: argv.includes("--json"),
    allowContainedCandidate: argv.includes("--allow-contained-candidate"),
  };

  const patterns = {
    repository: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u,
    releaseOriginSha: /^[0-9a-f]{40}$/u,
    candidateSha: /^[0-9a-f]{40}$/u,
    expectedAppId: /^\d+$/u,
  };

  if (!Object.entries(patterns).every(([key, pattern]) => pattern.test(options[key] ?? ""))) {
    throw new Error(
      "Usage: verify-prepublication-release-recovery.mjs --repository <owner/repo> --release-origin <sha> --candidate <sha> --expected-app-id <id> [--allow-contained-candidate] [--github-output|--json]",
    );
  }

  return options;
};

const parseReleaseVersion = (packageText, manifestText) => {
  let version;
  let manifestDocument;

  try {
    ({ version } = JSON.parse(packageText) ?? {});
    manifestDocument = JSON.parse(manifestText) ?? {};
  } catch (error) {
    throw new Error(`candidate release metadata is invalid JSON: ${error.message}`, {
      cause: error,
    });
  }

  const exactVersion = [
    /^\d+\.\d+\.\d+$/u.test(version),
    Object.keys(manifestDocument).length === 1,
    manifestDocument["."] === version,
  ];

  if (!exactVersion.every(Boolean)) {
    throw new Error("candidate package and manifest do not identify one exact release version");
  }

  const [major, minor] = version.split(".").map(Number);

  if (major === 0 && minor < 21) {
    throw new Error("pre-publication recovery supports only v0.21.0 and newer releases");
  }

  return version;
};

export const recoverySubjectSetForVersion = (version) => {
  if (!/^\d+\.\d+\.\d+$/u.test(version ?? "")) {
    throw new Error("recovery release version is invalid");
  }

  return isMultiProfileReleaseTag(`v${version}`) ? "multi-profile" : "legacy";
};

const validateRuns = (repository, sha, filter) =>
  commandJson("gh", [
    "run",
    "list",
    "--repo",
    repository,
    "--workflow",
    "validate.yml",
    "--commit",
    sha,
    ...filter,
    "--limit",
    "50",
    "--json",
    "databaseId,status,conclusion,event,headBranch,headSha,createdAt",
  ]);

const candidateFiles = ({ repository, releaseOriginSha, candidateSha }) => {
  const registryAt = (ref) =>
    repositoryFile(repository, pluginRegistryPath, ref, { allowNotFound: true });

  const originRegistry = registryAt(releaseOriginSha);
  const candidateRegistry = registryAt(candidateSha);
  const originPath = pluginSourcePath(() => originRegistry?.text, "stark-ai-developer");
  const candidatePath = pluginSourcePath(() => candidateRegistry?.text, "stark-ai-developer");

  if (originPath !== candidatePath || originRegistry?.blobSha !== candidateRegistry?.blobSha) {
    throw new Error(
      "Plugin source registry or Developer descriptor pointer changed during recovery",
    );
  }

  const fixedPaths = PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS.filter(
    (file) => !file.endsWith("stark-ai-developer.source.json"),
  );

  const paths = [...fixedPaths, originPath];

  return paths.map((relativePath) => {
    const origin = repositoryFile(repository, relativePath, releaseOriginSha);
    const candidate = repositoryFile(repository, relativePath, candidateSha);

    return {
      path: relativePath,
      originBlobSha: origin.blobSha,
      candidateBlobSha: candidate.blobSha,
      candidateText: candidate.text,
    };
  });
};

const collectRecoveryEvidence = (options, provenance) => {
  const { repository, releaseOriginSha, candidateSha, allowContainedCandidate } = options;
  const branch = ghApiJson(`repos/${repository}/branches/main`);
  const releasePullRequest = ghApiJson(`repos/${repository}/pulls/${provenance.pullRequest}`);

  const releasePullRequestFiles = ghApiPages(
    `repos/${repository}/pulls/${provenance.pullRequest}/files?per_page=100`,
  );

  const releasePullRequestValidateRuns = validateRuns(repository, releasePullRequest?.head?.sha, [
    "--event",
    "pull_request",
  ]);

  const comparison = ghApiJson(
    `repos/${repository}/compare/${releaseOriginSha}...${candidateSha}?per_page=100`,
  );

  const candidateContainmentComparison = allowContainedCandidate
    ? ghApiJson(`repos/${repository}/compare/${candidateSha}...${branch?.commit?.sha}`)
    : null;

  const validateEvidence = validateRuns(repository, releaseOriginSha, ["--branch", "main"]);
  const immutableFiles = candidateFiles(options);
  const candidatePackage = immutableFiles.find((file) => file.path === "package.json");

  const candidateManifest = immutableFiles.find(
    (file) => file.path === ".release-please-manifest.json",
  );

  const version = parseReleaseVersion(
    candidatePackage?.candidateText,
    candidateManifest?.candidateText,
  );

  const tag = `v${version}`;

  const allowMissing = { allowNotFound: true };

  const release = ghApiJson(`repos/${repository}/releases/tags/${tag}`, allowMissing);

  const tagReference = ghApiJson(`repos/${repository}/git/ref/tags/${tag}`, allowMissing);

  return {
    version,
    tag,
    releaseOriginSha,
    candidateSha,
    branch,
    comparison,
    candidateContainmentComparison,
    allowContainedCandidate,
    validateRuns: validateEvidence,
    releasePullRequest,
    releasePullRequestFiles,
    releasePullRequestValidateRuns,
    immutableFiles,
    immutablePaths: immutableFiles.map(({ path: file }) => file),
    releaseExists: release !== null,
    tagExists: tagReference !== null,
  };
};

const originValidateRunId = (evidence, macosRecovery) => {
  const run = successfulMainValidateRun(evidence.validateRuns, evidence.releaseOriginSha);

  return run?.databaseId ?? run?.id ?? macosRecovery;
};

export const runCli = (argv = process.argv.slice(2)) => {
  const options = readOptions(argv);

  const { repository, releaseOriginSha, candidateSha, expectedAppId, githubOutput, jsonOutput } =
    options;

  const provenance = releasePleaseProvenance(repository, releaseOriginSha, expectedAppId);

  if (provenance.authorized !== true || !Number.isSafeInteger(provenance.pullRequest)) {
    throw new Error("release origin is not owned by one configured Release Please App PR");
  }

  const { version, tag, ...evidence } = collectRecoveryEvidence(options, provenance);
  const macosRecovery = verifiedMacosRecovery(repository, evidence);
  const errors = prePublicationRecoveryErrors({ ...evidence, macosRecovery });

  if (errors.length > 0) {
    throw new Error(`pre-publication recovery failed: ${errors.join("; ")}`);
  }

  const result = {
    authorized: true,
    pullRequest: provenance.pullRequest,
    releaseOriginSha,
    candidateSha,
    originValidateRunId: originValidateRunId(evidence, macosRecovery),
    version,
    tag,
    subjectSet: recoverySubjectSetForVersion(version),
  };

  if (githubOutput) {
    const values = {
      authorized: true,
      pull_request: result.pullRequest,
      release_origin_sha: result.releaseOriginSha,
      candidate_sha: result.candidateSha,
      origin_validate_run_id: result.originValidateRunId,
      version: result.version,
      tag: result.tag,
      subject_set: result.subjectSet,
    };

    fs.appendFileSync(
      githubOutput,
      `${Object.entries(values)
        .map(([name, value]) => `${name}=${value}`)
        .join("\n")}\n`,
    );
  }

  console.log(
    jsonOutput
      ? JSON.stringify(result)
      : `Pre-publication recovery authorized from PR #${result.pullRequest} at ${releaseOriginSha} to protected candidate ${candidateSha}; origin Validate run ${result.originValidateRunId}.`,
  );

  return result;
};

await runCliWhenInvoked(import.meta.url, runCli);
