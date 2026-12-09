const COMMIT_SHA = /^[0-9a-f]{40}$/u;

const checkDistance = (comparison, commits, identical, errors) => {
  const { ahead_by: ahead, behind_by: behind, total_commits: total } = comparison;

  if (identical) {
    if (![ahead, behind, total, commits?.length].every((count) => count === 0)) {
      errors.push("comparison distance is inconsistent with identical revisions");
    }

    return;
  }

  if (!Number.isSafeInteger(ahead) || ahead < 1 || behind !== 0 || ahead !== total) {
    errors.push("comparison distance is inconsistent with an advanced main revision");
  }
};

const checkComparisonBase = (
  { base_commit: base, merge_base_commit: mergeBase },
  candidateSha,
  errors,
) => {
  if (base?.sha !== candidateSha) {
    errors.push("comparison base is not the release candidate");
  }

  if (mergeBase?.sha !== candidateSha) {
    errors.push("comparison merge base is not the release candidate");
  }
};

const checkRevisions = (protectedBranch, candidateSha, mainSha, errors) => {
  if (protectedBranch !== true) {
    errors.push("main is not protected");
  }

  if (!COMMIT_SHA.test(candidateSha)) {
    errors.push("release candidate SHA is invalid");
  }

  if (!COMMIT_SHA.test(mainSha)) {
    errors.push("main SHA is invalid");
  }
};

const checkComparisonHead = (details, { mainSha, identical }, errors) => {
  // GitHub omits head_commit; the last commit of an unpaginated comparison is its documented head.
  const commits = Array.isArray(details.commits) ? details.commits : null;

  if (!identical && (commits === null || commits.at(-1)?.sha !== mainSha)) {
    errors.push("comparison head is not the observed main revision");
  }

  checkDistance(details, commits, identical, errors);

  const expectedStatus = identical ? "identical" : "ahead";

  if (details.status !== expectedStatus) {
    errors.push("release candidate is not contained in protected main");
  }
};

export const mainCandidateContainmentErrors = function mainCandidateContainmentErrors({
  candidateSha,
  branch,
  comparison,
} = {}) {
  const errors = [];
  const mainSha = branch?.commit?.sha;
  const candidateIsObservedMain = COMMIT_SHA.test(candidateSha) && candidateSha === mainSha;

  checkRevisions(branch?.protected, candidateSha, mainSha, errors);

  const details = comparison ?? {};
  checkComparisonBase(details, candidateSha, errors);

  checkComparisonHead(details, { mainSha, identical: candidateIsObservedMain }, errors);

  return errors;
};

export const approvalRunErrors = function approvalRunErrors(run, containment) {
  const errors = [];

  const { path, event, head_branch: branch, head_sha: sha, status, conclusion } = run ?? {};

  if (path !== ".github/workflows/publish-release.yml") {
    errors.push("run is not Publish Release");
  }

  if (!new Set(["push", "workflow_dispatch"]).has(event)) {
    errors.push("run event is not an allowed publication event");
  }

  if (branch !== "main") {
    errors.push("run does not target main");
  }

  if (COMMIT_SHA.test(sha)) {
    errors.push(
      ...mainCandidateContainmentErrors({
        candidateSha: sha,
        ...containment,
      }),
    );
  } else {
    errors.push("run SHA is invalid");
  }

  if (status !== "waiting" || conclusion !== null) {
    errors.push("run is not waiting for environment approval");
  }

  return errors;
};

export const isRecoveryApproval = function isRecoveryApproval(candidate, recoverySha, run) {
  if (candidate.authorized === true) {
    if (recoverySha) {
      throw new Error(
        "Refusing deployment approval: --recovery-release-sha is not valid for an ordinary generated release candidate",
      );
    }

    return false;
  }

  if (!recoverySha || run?.event !== "workflow_dispatch") {
    throw new Error(
      "Refusing deployment approval: run SHA is neither an App-owned release candidate nor an explicitly identified recovery candidate",
    );
  }

  if (run?.display_title !== `Publish Release · recovery ${recoverySha}`) {
    throw new Error(
      "Refusing deployment approval: recovery SHA does not match the workflow run title",
    );
  }

  return true;
};
