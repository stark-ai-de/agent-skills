const statements = {
  available: "Last observed available on",
  unavailable: "Last observed unavailable on",
  inconclusive: "Availability could not be established on",
};

export const selectAvailability = (records, scope) => {
  const matches = records.filter(
    (record) =>
      record.distributionId === scope.distributionId &&
      record.profileId === scope.profileId &&
      record.kind === scope.kind &&
      record.host === scope.host &&
      record.accountScope === scope.accountScope &&
      (scope.observedVersion === undefined || record.observedVersion === scope.observedVersion),
  );

  const latest = matches
    .map(({ observedAt }) => observedAt)
    .toSorted()
    .at(-1);

  const current = matches.filter(({ observedAt }) => observedAt === latest);

  const comparable = new Set(
    current.map(({ outcome, observedVersion, serviceRevision }) =>
      JSON.stringify([outcome, observedVersion, serviceRevision]),
    ),
  );

  const evidenceRefs = [...new Set(current.map(({ evidenceRef }) => evidenceRef))];

  if (comparable.size !== 1) {
    return { outcome: "unknown", label: "Availability unknown.", evidenceRefs };
  }

  return { ...current[0], label: `${statements[current[0].outcome]} ${latest}`, evidenceRefs };
};
