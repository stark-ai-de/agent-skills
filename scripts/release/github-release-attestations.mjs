import { commandResult } from "./github-release-remote-reads.mjs";

export const attestationFailureKind = function attestationFailureKind(result) {
  const detail = `${result.stderr ?? ""}\n${result.stdout ?? ""}`;
  // An unattested subject returns 404 before Publish Release can create its attestations.

  if (/(?:HTTP\s+404\b|status\s+code\s+404\b|no attestations found)/iu.test(detail)) {
    return "missing";
  }

  if (
    /(?:timed?\s*out|connection|network|rate.?limit|authentication|unauthorized|forbidden|HTTP\s+(?:4(?!04)\d{2}|5\d{2})|API request failed)/iu.test(
      detail,
    )
  ) {
    return "error";
  }

  return "missing";
};

export const verifyPublishAttestations = function verifyPublishAttestations({
  repository,
  releaseSha,
  subjectPaths,
}) {
  let status = "valid";

  for (const subjectPath of Object.entries(subjectPaths)
    .filter(([name]) => name.endsWith(".zip"))
    .map(([, archive]) => archive)) {
    const result = commandResult(
      "gh",
      [
        "attestation",
        "verify",
        subjectPath,
        "--signer-workflow",
        `${repository}/.github/workflows/publish-release.yml`,
        "--signer-digest",
        releaseSha,
        "--source-digest",
        releaseSha,
        "--source-ref",
        "refs/heads/main",
        "--repo",
        repository,
        "--format",
        "json",
      ],
      { allowFailure: true },
    );

    if (result.status !== 0) {
      const failure = attestationFailureKind(result);

      if (failure === "error") {
        return "error";
      }

      status = "missing";
    }
  }

  return status;
};
