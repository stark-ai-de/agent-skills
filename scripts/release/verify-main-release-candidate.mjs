#!/usr/bin/env node
import { githubApiJson } from "../lib/github-cli.mjs";
import { argument } from "../lib/cli-arguments.mjs";

import process from "node:process";

import { mainCandidateContainmentErrors } from "../lib/release-approval.mjs";

const ghJson = function ghJson(endpoint) {
  return githubApiJson(endpoint, {
    failurePrefix: `gh api ${endpoint} failed`,
    invalidJsonPrefix: `GitHub returned invalid JSON for ${endpoint}`,
  });
};

const main = function main() {
  const repository = argument(process.argv.slice(2), "--repository");
  const candidateSha = argument(process.argv.slice(2), "--candidate");

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository)) {
    throw new Error("--repository must use owner/name");
  }

  if (!/^[0-9a-f]{40}$/u.test(candidateSha)) {
    throw new Error("--candidate must be a full lowercase commit SHA");
  }

  const branch = ghJson(`repos/${repository}/branches/main`);
  const mainSha = branch?.commit?.sha;

  if (!/^[0-9a-f]{40}$/u.test(mainSha)) {
    throw new Error("GitHub did not return a valid main SHA");
  }

  const comparison = ghJson(`repos/${repository}/compare/${candidateSha}...${mainSha}`);
  const errors = mainCandidateContainmentErrors({ candidateSha, branch, comparison });

  if (errors.length > 0) {
    throw new Error(`Release candidate containment failed: ${errors.join("; ")}`);
  }

  console.log(
    JSON.stringify({
      candidateSha,
      mainSha,
      status: comparison.status,
      protected: true,
    }),
  );
};

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
