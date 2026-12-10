const archiveStatus = (historical, requested) =>
  historical && requested !== "not_applicable" ? "blocked" : requested;

export const statusesForRelease = (historical, readStatus) => {
  const packageStatus = archiveStatus(historical, readStatus("PACKAGE_STATUS", "blocked"));
  const assetStatus = archiveStatus(historical, readStatus("ASSET_STATUS", "blocked"));
  const reportedAttestation = readStatus("ATTESTATION_STATUS", "blocked");

  const attestationStatus =
    reportedAttestation === "verified" && assetStatus !== "pass" ? "blocked" : reportedAttestation;

  return { packageStatus, assetStatus, attestationStatus };
};

const historicalOutcome = (packageStatus, assetStatus, attestationStatus) => {
  const retrospective =
    packageStatus === "not_applicable" &&
    assetStatus === "not_applicable" &&
    attestationStatus === "not-pre-publication-attested";

  return {
    status: retrospective ? "retrospective" : "blocked",
    reason: "historical_unsigned_release_retrospective",
  };
};

export const releaseOutcome = (historical, packageStatus, assetStatus, attestationStatus) => {
  if (historical) {
    return historicalOutcome(packageStatus, assetStatus, attestationStatus);
  }

  const verified =
    packageStatus === "pass" && assetStatus === "pass" && attestationStatus === "verified";

  return {
    status: verified ? "pass" : "blocked",
    reason: verified
      ? "tag_bound_archives_and_attestations_verified"
      : "post_publication_verification_failed",
  };
};

export const releaseCheckCounts = (statuses) => {
  const passed = statuses.filter((status) => status === "pass" || status === "verified").length;

  const notApplicable = statuses.filter(
    (status) => status === "not_applicable" || status === "not-pre-publication-attested",
  ).length;

  return {
    total: statuses.length,
    passed,
    blocked: statuses.length - passed - notApplicable,
    notRun: 0,
    notApplicable,
  };
};
