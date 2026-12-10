import path from "node:path";
import { approvalRunErrors, isRecoveryApproval } from "../lib/release-approval.mjs";

export const resolveApprovalProvenance = (
  { repository, run, recoverySha },
  { ghJson, commandResult, root },
) => {
  const variable = ghJson(["api", `repos/${repository}/actions/variables/RELEASE_PLEASE_APP_ID`]);

  const appId = String(variable.value ?? "");

  const provenance = commandResult(process.execPath, [
    path.join(root, "scripts/release/verify-release-please-merge.mjs"),
    "--repository",
    repository,
    "--commit",
    run.head_sha,
    "--expected-app-id",
    appId,
    "--allow-unmatched",
    "--json",
  ]);

  let candidate;

  try {
    candidate = JSON.parse(provenance.stdout);
  } catch {
    throw new Error("Refusing deployment approval: release candidate provenance is invalid");
  }

  const recovery = isRecoveryApproval(candidate, recoverySha, run);

  if (recovery) {
    const recoveryProof = commandResult(process.execPath, [
      path.join(root, "scripts/release/verify-prepublication-release-recovery.mjs"),
      "--repository",
      repository,
      "--release-origin",
      recoverySha,
      "--candidate",
      run.head_sha,
      "--expected-app-id",
      appId,
      "--allow-contained-candidate",
      "--json",
    ]);

    try {
      candidate = JSON.parse(recoveryProof.stdout);
    } catch {
      throw new Error("Refusing deployment approval: recovery candidate provenance is invalid");
    }
  }

  if (candidate.authorized !== true || !/^\d+$/u.test(String(candidate.pullRequest ?? ""))) {
    throw new Error("Refusing deployment approval: release candidate provenance is invalid");
  }

  return { candidate, recovery };
};

export const readApprovalRun = (repository, runId, ghJson) => {
  const run = ghJson(["api", `repos/${repository}/actions/runs/${runId}`]);

  if (!/^[0-9a-f]{40}$/u.test(run?.head_sha)) {
    throw new Error("Refusing deployment approval: run SHA is invalid");
  }

  const main = ghJson(["api", `repos/${repository}/branches/main`]);
  const mainSha = main?.commit?.sha;

  if (!/^[0-9a-f]{40}$/u.test(mainSha)) {
    throw new Error("Refusing deployment approval: main SHA is invalid");
  }

  const comparison = ghJson(["api", `repos/${repository}/compare/${run.head_sha}...${mainSha}`]);
  const containment = { branch: main, comparison };
  const runErrors = approvalRunErrors(run, containment);

  if (runErrors.length > 0) {
    throw new Error(`Refusing deployment approval: ${runErrors.join("; ")}`);
  }

  return run;
};
