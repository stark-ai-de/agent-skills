import {
  evidenceRunCoversRelease,
  postReleaseEvidenceTitle,
  selectPostReleaseEvidenceRun,
} from "./post-release-evidence.mjs";

const ACTIVE_EVIDENCE_STATUSES = new Set([
  "queued",
  "waiting",
  "requested",
  "pending",
  "in_progress",
]);

const aliasValue = (first, second) => first ?? second ?? null;

const evidenceAliases = (run) => ({
  id: aliasValue(run.id, run.databaseId),
  displayTitle: aliasValue(run.displayTitle, run.display_title),
  headBranch: aliasValue(run.headBranch, run.head_branch),
  createdAt: aliasValue(run.createdAt, run.created_at),
  url: aliasValue(run.html_url, run.url),
});

const normalizedEvidenceRun = function normalizedEvidenceRun(run) {
  if (!run) {
    return null;
  }

  const aliases = evidenceAliases(run);

  return {
    id: aliases.id,
    displayTitle: aliases.displayTitle,
    event: run.event ?? null,
    headBranch: aliases.headBranch,
    status: run.status ?? null,
    conclusion: run.conclusion ?? null,
    createdAt: aliases.createdAt,
    url: aliases.url,
  };
};

export const validateEvidence = function validateEvidence(
  observation,
  expected,
  stateChangedAt,
  { pending, failure },
) {
  const runs = (Array.isArray(observation?.evidenceRuns) ? observation.evidenceRuns : [])
    .map(normalizedEvidenceRun)
    .filter(Boolean);

  const evidence = selectPostReleaseEvidenceRun(runs, expected.tag);

  if (!evidence) {
    return pending(
      "post_release_evidence_not_visible",
      `${postReleaseEvidenceTitle(expected.tag)} is not visible yet`,
    );
  }

  if (!evidenceRunCoversRelease(evidence, stateChangedAt)) {
    return pending(
      "post_release_evidence_stale",
      `${postReleaseEvidenceTitle(expected.tag)} predates the latest release mutation`,
      { evidence },
    );
  }

  if (ACTIVE_EVIDENCE_STATUSES.has(evidence.status)) {
    return pending(
      "post_release_evidence_running",
      `${postReleaseEvidenceTitle(expected.tag)} is ${evidence.status}`,
      { evidence },
    );
  }

  if (evidence.status !== "completed" || evidence.conclusion !== "success") {
    return failure(
      "post_release_evidence_failed",
      `${postReleaseEvidenceTitle(expected.tag)} completed without success`,
      { evidence },
    );
  }

  return { status: "success", evidence };
};
