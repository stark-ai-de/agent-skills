const statements = {
  available: "Last observed available on",
  unavailable: "Last observed unavailable on",
  inconclusive: "Availability could not be established on",
};

const observationTime = (observedAt) => {
  const time = Date.parse(observedAt);

  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== observedAt.slice(0, 10)
  ) {
    throw new Error(`Invalid observation time: ${observedAt}`);
  }

  return time;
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

  const latest = Math.max(...matches.map(({ observedAt }) => observationTime(observedAt)));

  const current = matches.filter(({ observedAt }) => observationTime(observedAt) === latest);

  const comparable = new Set(
    current.map(({ outcome, observedVersion, serviceRevision }) =>
      JSON.stringify([outcome, observedVersion, serviceRevision]),
    ),
  );

  const evidenceRefs = [...new Set(current.map(({ evidenceRef }) => evidenceRef))];

  if (comparable.size !== 1) {
    return { outcome: "unknown", label: "Availability unknown.", evidenceRefs };
  }

  const [selected] = current;

  return {
    ...selected,
    label: `${statements[selected.outcome]} ${selected.observedAt}`,
    evidenceRefs,
  };
};
