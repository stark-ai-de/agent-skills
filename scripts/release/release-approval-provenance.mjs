import path from "node:path";
import { isRecoveryApproval } from "../lib/release-approval.mjs";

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
