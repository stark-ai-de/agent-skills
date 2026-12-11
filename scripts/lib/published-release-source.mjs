import { execFileSync, spawnSync } from "node:child_process";

import { resolveTagCommit } from "./github-release-reconciliation.mjs";
import { OPTIONAL_RELEASE_PIPELINE } from "./release-subject-attestation.mjs";

const commandOptions = {
  encoding: "utf-8",
  maxBuffer: 8 * 1024 * 1024,
  stdio: ["ignore", "pipe", "pipe"],
};

const githubJson = (endpoint) => JSON.parse(execFileSync("gh", ["api", endpoint], commandOptions));

const assertPipelineFile = (text) => {
  const file = JSON.parse(text);

  if (
    file?.type !== "file" ||
    file.path !== OPTIONAL_RELEASE_PIPELINE ||
    !/^[a-f0-9]{40}$/u.test(file.sha ?? "")
  ) {
    throw new Error("Unexpected optional release pipeline source identity");
  }
};

const hasOptionalPipeline = (repository, revision) => {
  const endpoint = `repos/${repository}/contents/${OPTIONAL_RELEASE_PIPELINE}?ref=${revision}`;
  const response = spawnSync("gh", ["api", endpoint], commandOptions);

  if (response.error) {
    throw response.error;
  }

  if (response.status !== 0) {
    if (response.status === 1 && /\bHTTP 404\b/u.test(response.stderr)) {
      return false;
    }

    throw new Error(`Could not inspect the published release source: ${response.stderr}`);
  }

  assertPipelineFile(response.stdout);

  return true;
};

export const publishedReleaseSource = (repository, tag) => {
  const { object } = githubJson(`repos/${repository}/git/ref/tags/${encodeURIComponent(tag)}`);

  const revision = resolveTagCommit(
    object,
    (tagObjectSha) => githubJson(`repos/${repository}/git/tags/${tagObjectSha}`).object,
  );

  const optional = hasOptionalPipeline(repository, revision);

  if (optional && object?.type !== "tag") {
    throw new Error("Published plugin release must have an annotated tag");
  }

  return { revision, optional };
};
